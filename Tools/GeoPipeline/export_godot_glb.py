#!/usr/bin/env python3
"""Export one projected Damascus DEM + local-metre OSM tile to a Godot-ready GLB.

The GLB contains three named scene nodes: Ground, Roads, and Buildings.
Horizontal coordinates are metres. glTF uses Y-up, so projected northing is
mapped to negative Z (Godot's usual ground-plane convention).
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any, Iterable

import numpy as np
import rasterio
import trimesh
from rasterio.transform import Affine
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Polygon, shape
from shapely.ops import triangulate


def _ring_faces(poly: Polygon, z0: float, z1: float, vertices: list[list[float]], faces: list[list[int]]) -> None:
    """Append vertical wall quads for exterior and interior rings."""
    for ring in [poly.exterior, *poly.interiors]:
        coords = list(ring.coords)
        for a, b in zip(coords, coords[1:]):
            base = len(vertices)
            vertices.extend([
                [a[0], z0, -a[1]], [b[0], z0, -b[1]],
                [b[0], z1, -b[1]], [a[0], z1, -a[1]],
            ])
            faces.extend([[base, base + 1, base + 2], [base, base + 2, base + 3]])


def _polygon_top(poly: Polygon) -> tuple[list[list[float]], list[list[int]]]:
    """Triangulate a polygon while respecting courtyard holes."""
    vertices: list[list[float]] = []
    faces: list[list[int]] = []
    for tri in triangulate(poly):
        if not poly.covers(tri.representative_point()):
            continue
        coords = list(tri.exterior.coords)[:3]
        base = len(vertices)
        vertices.extend([[x, 0.0, -y] for x, y in coords])
        faces.append([base, base + 1, base + 2])
    return vertices, faces


def _mesh_from_polygons(polygons: Iterable[Polygon], *, base_z: float, height: float = 0.0) -> trimesh.Trimesh | None:
    vertices: list[list[float]] = []
    faces: list[list[int]] = []
    for poly in polygons:
        if poly.is_empty or poly.area <= 0:
            continue
        if height > 0:
            top_vertices, top_faces = _polygon_top(poly)
            offset = len(vertices)
            vertices.extend([[x, base_z + height, z] for x, _y, z in top_vertices])
            faces.extend([[offset + i for i in face] for face in top_faces])
            # Bottom triangles use the same triangulation, with reversed winding.
            bottom_offset = len(vertices)
            vertices.extend([[x, base_z, z] for x, _y, z in top_vertices])
            faces.extend([[bottom_offset + face[2], bottom_offset + face[1], bottom_offset + face[0]] for face in top_faces])
            _ring_faces(poly, base_z, base_z + height, vertices, faces)
        else:
            top_vertices, top_faces = _polygon_top(poly)
            offset = len(vertices)
            vertices.extend([[x, base_z, z] for x, _y, z in top_vertices])
            faces.extend([[offset + i for i in face] for face in top_faces])
    if not faces:
        return None
    mesh = trimesh.Trimesh(vertices=np.asarray(vertices), faces=np.asarray(faces), process=False)
    mesh.remove_unreferenced_vertices()
    return mesh


def _polygons(geometry: Any) -> list[Polygon]:
    if isinstance(geometry, Polygon):
        return [geometry]
    if isinstance(geometry, MultiPolygon):
        return list(geometry.geoms)
    if hasattr(geometry, "geoms"):
        return [part for item in geometry.geoms for part in _polygons(item)]
    return []


def _lines(geometry: Any) -> list[LineString]:
    if isinstance(geometry, LineString):
        return [geometry]
    if isinstance(geometry, MultiLineString):
        return list(geometry.geoms)
    if hasattr(geometry, "geoms"):
        return [line for item in geometry.geoms for line in _lines(item)]
    return []


def _building_height(tags: dict[str, Any], default: float) -> float:
    raw = tags.get("height")
    if raw is not None:
        try:
            value = float(str(raw).lower().replace("m", "").strip())
            if math.isfinite(value) and value > 0:
                return min(value, 300.0)
        except ValueError:
            pass
    try:
        levels = float(tags.get("building:levels", tags.get("levels", 0)))
        if levels > 0:
            return min(levels * 3.0, 300.0)
    except (TypeError, ValueError):
        pass
    return default


def _road_width(tags: dict[str, Any]) -> float:
    if tags.get("width"):
        try:
            value = float(str(tags["width"]).lower().replace("m", "").strip())
            if math.isfinite(value) and value > 0:
                return min(value, 60.0)
        except ValueError:
            pass
    highway = str(tags.get("highway", "road"))
    return {
        "motorway": 14.0, "trunk": 12.0, "primary": 10.0,
        "secondary": 8.0, "tertiary": 7.0, "residential": 6.0,
        "unclassified": 5.0, "service": 4.0, "living_street": 4.5,
        "pedestrian": 3.5, "footway": 1.8, "path": 1.5,
        "cycleway": 2.0, "track": 3.0,
    }.get(highway, 4.0)


def _load_osm(path: Path) -> list[dict[str, Any]]:
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("type") == "FeatureCollection":
        return data.get("features", [])
    if data.get("type") == "Feature":
        return [data]
    raise ValueError("OSM input must be a GeoJSON Feature or FeatureCollection")


def export_glb(
    dem_path: Path,
    osm_path: Path,
    output_path: Path,
    *,
    default_building_height: float = 9.0,
    road_surface_offset: float = 0.08,
    building_base_offset: float = 0.0,
    vertical_scale: float = 1.0,
    osm_local: bool = True,
) -> dict[str, Any]:
    """Build the GLB. DEM and OSM coordinates must share the same metre CRS."""
    if default_building_height <= 0 or vertical_scale <= 0:
        raise ValueError("building height and vertical scale must be positive")

    with rasterio.open(dem_path) as dem:
        if dem.crs is None or not dem.crs.is_projected:
            raise ValueError("DEM must use a projected CRS in metres")
        if not math.isclose(dem.transform.b, 0) or not math.isclose(dem.transform.d, 0):
            raise ValueError("Rotated DEM grids are not supported")
        if not math.isclose(dem.crs.linear_units_factor[1], 1.0, abs_tol=1e-9):
            raise ValueError("DEM horizontal CRS units must be metres")
        elevation = dem.read(1, masked=True).astype(np.float32)
        rows, cols = elevation.shape
        transform: Affine = dem.transform
        left = transform.c
        top = transform.f
        resolution_x = transform.a
        resolution_y = abs(transform.e)
        if resolution_x <= 0 or resolution_y <= 0:
            raise ValueError("DEM must have north-up positive pixel width")
        # Use the lower-left tile corner as the shared local origin.
        origin_x = left
        origin_y = top - rows * resolution_y
        values = np.asarray(elevation.filled(np.nan), dtype=np.float32) * vertical_scale
        x_coords = np.arange(cols, dtype=np.float32) * resolution_x
        y_coords = (rows - 1 - np.arange(rows, dtype=np.float32)) * resolution_y
        xx, yy = np.meshgrid(x_coords, y_coords)
        ground_vertices = np.column_stack((xx.ravel(), values[::-1, :].ravel(), -yy.ravel()))
        ground_faces: list[list[int]] = []
        valid = np.isfinite(values[::-1, :])
        for row in range(rows - 1):
            for col in range(cols - 1):
                a = row * cols + col
                b, c, d = a + 1, a + cols, a + cols + 1
                if valid[row, col] and valid[row, col + 1] and valid[row + 1, col]:
                    ground_faces.append([a, b, c])
                if valid[row + 1, col] and valid[row, col + 1] and valid[row + 1, col + 1]:
                    ground_faces.append([c, b, d])
        if not ground_faces:
            raise ValueError("DEM contains no complete valid terrain cells")
        ground_mesh = trimesh.Trimesh(vertices=ground_vertices, faces=np.asarray(ground_faces), process=False)
        ground_mesh.remove_unreferenced_vertices()

        def terrain_height(x: float, y: float) -> float:
            col, row = (~transform) * (x, y)
            ci = min(cols - 1, max(0, int(math.floor(col))))
            ri = min(rows - 1, max(0, int(math.floor(row))))
            sample = values[ri, ci]
            return float(sample) if math.isfinite(float(sample)) else 0.0

        features = _load_osm(osm_path)
        road_meshes: list[trimesh.Trimesh] = []
        building_meshes: list[trimesh.Trimesh] = []
        for feature in features:
            geometry_data = feature.get("geometry")
            if not geometry_data:
                continue
            geometry = shape(geometry_data)
            tags = feature.get("properties") or {}
            # By default OSM vectors are already tile-local metres. With --osm-absolute,
            # they are projected easting/northing values and need the DEM origin removed.
            if not osm_local:
                from shapely.affinity import translate
                geometry = translate(geometry, xoff=-origin_x, yoff=-origin_y)

            if tags.get("building") or tags.get("building:part"):
                height = _building_height(tags, default_building_height) * vertical_scale
                min_height = 0.0
                try:
                    min_height = max(0.0, float(str(tags.get("min_height", 0)).lower().replace("m", "").strip())) * vertical_scale
                except (TypeError, ValueError):
                    pass
                for poly in _polygons(geometry):
                    point = poly.representative_point()
                    base = terrain_height(point.x + (origin_x if osm_local else 0.0), point.y + (origin_y if osm_local else 0.0))
                    mesh = _mesh_from_polygons([poly], base_z=(base + min_height + building_base_offset) * vertical_scale, height=(height - min_height) * vertical_scale)
                    if mesh is not None:
                        building_meshes.append(mesh)
            elif tags.get("highway"):
                width = _road_width(tags)
                for line in _lines(geometry):
                    if line.length > 0:
                        for road_poly in _polygons(line.buffer(width / 2.0, cap_style="flat", join_style="mitre")):
                            point = road_poly.representative_point()
                            base = terrain_height(point.x + (origin_x if osm_local else 0.0), point.y + (origin_y if osm_local else 0.0))
                            road_mesh = _mesh_from_polygons([road_poly], base_z=(base + road_surface_offset) * vertical_scale)
                            if road_mesh is not None:
                                road_meshes.append(road_mesh)

        roads_mesh = trimesh.util.concatenate(road_meshes) if road_meshes else None
        buildings_mesh = trimesh.util.concatenate(building_meshes) if building_meshes else None

        scene = trimesh.Scene()
        scene.add_geometry(ground_mesh, geom_name="GroundMesh", node_name="Ground")
        if roads_mesh is not None:
            scene.add_geometry(roads_mesh, geom_name="RoadsMesh", node_name="Roads")
        else:
            scene.add_geometry(trimesh.Trimesh(), geom_name="RoadsMesh", node_name="Roads")
        if buildings_mesh is not None:
            scene.add_geometry(buildings_mesh, geom_name="BuildingsMesh", node_name="Buildings")
        else:
            scene.add_geometry(trimesh.Trimesh(), geom_name="BuildingsMesh", node_name="Buildings")

        output_path.parent.mkdir(parents=True, exist_ok=True)
        scene.export(output_path, file_type="glb")

    return {
        "output": str(output_path),
        "crs": dem.crs.to_string(),
        "tile_size_m": [cols * resolution_x, rows * resolution_y],
        "ground_vertices": len(ground_mesh.vertices),
        "ground_faces": len(ground_mesh.faces),
        "road_faces": 0 if roads_mesh is None else len(roads_mesh.faces),
        "building_count": len(building_meshes),
        "building_faces": 0 if buildings_mesh is None else len(buildings_mesh.faces),
        "nodes": ["Ground", "Roads", "Buildings"],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dem", required=True, type=Path, help="Projected metric elevation GeoTIFF")
    parser.add_argument("--osm", required=True, type=Path, help="Local-metre OSM GeoJSON FeatureCollection")
    parser.add_argument("--output", type=Path, default=Path("damascus_tile.glb"))
    parser.add_argument("--default-building-height", type=float, default=9.0)
    parser.add_argument("--road-surface-offset", type=float, default=0.08)
    parser.add_argument("--building-base-offset", type=float, default=0.0)
    parser.add_argument("--vertical-scale", type=float, default=1.0)
    parser.add_argument("--osm-absolute", action="store_true", help="OSM coordinates are projected easting/northing, not tile-local metres")
    args = parser.parse_args()
    result = export_glb(
        args.dem, args.osm, args.output,
        default_building_height=args.default_building_height,
        road_surface_offset=args.road_surface_offset,
        building_base_offset=args.building_base_offset,
        vertical_scale=args.vertical_scale,
        osm_local=not args.osm_absolute,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()

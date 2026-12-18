#!/usr/bin/env python3
"""Build Unreal-importable OBJ meshes from a Project Syria local-metre tile package.

Usage: python build_unreal_meshes.py <package-dir> [--output <dir>]
OBJ coordinates are centimetres; X=east, Y=north, Z is relative to the
Landscape actor's declared Z location. Import meshes at scale 1.0.
"""
from __future__ import annotations
import argparse
import json
import math
import struct
from pathlib import Path
from typing import Iterable

from shapely.geometry import shape, LineString, MultiLineString, Polygon, MultiPolygon, GeometryCollection
from shapely.ops import triangulate

HIGHWAY_WIDTH_M = {
    "motorway": 12.0, "trunk": 10.0, "primary": 9.0, "secondary": 7.0,
    "tertiary": 6.0, "residential": 5.0, "unclassified": 4.5,
    "living_street": 4.0, "service": 3.5, "track": 3.0,
    "footway": 1.8, "path": 1.5, "pedestrian": 3.0, "steps": 1.5,
}

class ObjWriter:
    def __init__(self, path: Path, material: str):
        self.path, self.material = path, material
        self.lines = ["# Project Syria generated mesh\n", f"o {path.stem}\n", f"usemtl {material}\n"]
        self.vertex_count = self.face_count = 0

    def vertex(self, x: float, y: float, z: float) -> int:
        self.lines.append(f"v {x*100:.4f} {y*100:.4f} {z*100:.4f}\n")
        self.vertex_count += 1
        return self.vertex_count

    def face(self, ids: Iterable[int]):
        ids = list(ids)
        if len(ids) >= 3:
            self.lines.append("f " + " ".join(map(str, ids)) + "\n")
            self.face_count += 1

    def save(self):
        self.path.write_text("".join(self.lines), encoding="utf-8")
        return {"file": self.path.name, "vertices": self.vertex_count, "faces": self.face_count}


def iter_lines(geometry):
    if isinstance(geometry, LineString):
        yield geometry
    elif isinstance(geometry, (MultiLineString, GeometryCollection)):
        for part in geometry.geoms:
            yield from iter_lines(part)


def iter_polygons(geometry):
    if isinstance(geometry, Polygon):
        yield geometry
    elif isinstance(geometry, (MultiPolygon, GeometryCollection)):
        for part in geometry.geoms:
            yield from iter_polygons(part)


def build_meshes(package: Path, output: Path) -> dict:
    package, output = package.resolve(), output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((package / "package-manifest.json").read_text(encoding="utf-8"))
    heightmap_meta = json.loads((package / manifest["terrain"]["metadata"]).read_text(encoding="utf-8"))
    raw_bytes = (package / manifest["terrain"]["file"]).read_bytes()
    width, height = heightmap_meta["width"], heightmap_meta["height"]
    expected = width * height * 2
    if len(raw_bytes) != expected:
        raise ValueError(f"R16 byte count mismatch: expected {expected}, got {len(raw_bytes)}")
    raw = struct.unpack("<" + "H" * (width * height), raw_bytes)
    spacing_x, spacing_y = heightmap_meta["sample_spacing_m"]
    z_scale_cm = heightmap_meta["unreal_landscape_scale_cm"][2]
    actor_z_cm = heightmap_meta["unreal_actor_location_cm"][2]

    def ground_z(x: float, y: float) -> float:
        gx = min(max(x / spacing_x, 0.0), width - 1.0)
        gy = min(max(y / spacing_y, 0.0), height - 1.0)
        x0, y0 = int(math.floor(gx)), int(math.floor(gy))
        x1, y1 = min(x0 + 1, width - 1), min(y0 + 1, height - 1)
        tx, ty = gx - x0, gy - y0
        def at(ix, iy): return raw[iy * width + ix]
        low = at(x0, y0) * (1 - tx) + at(x1, y0) * tx
        high = at(x0, y1) * (1 - tx) + at(x1, y1) * tx
        sample = low * (1 - ty) + high * ty
        return ((sample - 32768.0) * z_scale_cm / 128.0) / 100.0

    roads_data = json.loads((package / manifest["vectors"]["roads"]).read_text(encoding="utf-8"))
    buildings_data = json.loads((package / manifest["vectors"]["buildings"]).read_text(encoding="utf-8"))
    roads = ObjWriter(output / "roads.obj", "M_Road")
    buildings = ObjWriter(output / "buildings.obj", "M_Building")
    road_features = road_triangles = building_features = building_roof_triangles = skipped = 0

    for feature in roads_data.get("features", []):
        if not feature.get("geometry"):
            continue
        geometry = shape(feature["geometry"])
        properties = feature.get("properties") or {}
        highway = str(properties.get("highway", "residential")).split(";")[0]
        road_width = HIGHWAY_WIDTH_M.get(highway, 4.0)
        if properties.get("width"):
            try:
                road_width = min(max(float(str(properties["width"]).replace("m", "")), 1.0), 30.0)
            except (TypeError, ValueError):
                pass
        buffers = [line.buffer(road_width / 2, cap_style="flat", join_style="mitre")
                   for line in iter_lines(geometry) if line.length > 0.5]
        if not buffers:
            continue
        road_features += 1
        for polygon in buffers:
            for triangle in triangulate(polygon):
                if not polygon.covers(triangle):
                    continue
                ids = [roads.vertex(x, y, ground_z(x, y) + 0.12)
                       for x, y in list(triangle.exterior.coords)[:3]]
                roads.face(ids)
                road_triangles += 1

    for feature in buildings_data.get("features", []):
        if not feature.get("geometry"):
            continue
        polygons = list(iter_polygons(shape(feature["geometry"])))
        if not polygons:
            skipped += 1
            continue
        building_features += 1
        properties = feature.get("properties") or {}
        raw_height = properties.get("height")
        levels = properties.get("building:levels") or properties.get("levels")
        try:
            building_height = (float(str(raw_height).replace("m", "")) if raw_height
                               else float(levels) * 3.0 if levels else 9.0)
        except (TypeError, ValueError):
            building_height = 9.0
        building_height = min(max(building_height, 2.5), 80.0)

        for polygon in polygons:
            if polygon.area < 2.0 or not polygon.is_valid:
                continue
            for triangle in triangulate(polygon):
                if not polygon.covers(triangle):
                    continue
                ids = [buildings.vertex(x, y, ground_z(x, y) + 0.18 + building_height)
                       for x, y in list(triangle.exterior.coords)[:3]]
                buildings.face(ids)
                building_roof_triangles += 1
            for ring in [polygon.exterior, *polygon.interiors]:
                points = list(ring.coords)
                for (x1, y1), (x2, y2) in zip(points, points[1:]):
                    if math.hypot(x2 - x1, y2 - y1) < 0.05:
                        continue
                    z1, z2 = ground_z(x1, y1) + 0.18, ground_z(x2, y2) + 0.18
                    a = buildings.vertex(x1, y1, z1)
                    b = buildings.vertex(x2, y2, z2)
                    c = buildings.vertex(x2, y2, z2 + building_height)
                    d = buildings.vertex(x1, y1, z1 + building_height)
                    buildings.face((a, b, c, d))

    road_asset, building_asset = roads.save(), buildings.save()
    report = {
        "format": "Wavefront OBJ",
        "units": "centimetres",
        "axis": {"X": "east", "Y": "north", "Z": "up"},
        "tile_id": manifest["tile_id"],
        "landscape_actor_z_cm": actor_z_cm,
        "mesh_actor_location_cm": [0, 0, actor_z_cm],
        "mesh_z_convention": "Z vertices are offsets relative to Landscape actor Z",
        "terrain_sampling": f"bilinear from {width}x{height} R16 Landscape samples",
        "road_features_meshed": road_features,
        "road_triangles": road_triangles,
        "building_polygon_features_meshed": building_features,
        "building_roof_triangles": building_roof_triangles,
        "non_polygon_building_features_skipped": skipped,
        "assets": [road_asset, building_asset],
        "limitations": [
            "OSM building heights are used when present; otherwise a 9 m default is applied.",
            "Road widths use OSM width where available, otherwise estimated widths by road class.",
            "The 33x33 elevation grid is coarse; meshes follow its bilinear interpolation.",
            "Import OBJ assets as static meshes at scale 1.0 and place them at the Landscape actor location.",
            "Assign project materials and validate axis orientation and terrain alignment in Unreal Editor.",
        ],
    }
    (output / "mesh-manifest.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path, help="unpacked Project Syria tile package")
    parser.add_argument("--output", type=Path, help="mesh output directory (default: PACKAGE/Meshes)")
    args = parser.parse_args()
    report = build_meshes(args.package, args.output or args.package / "Meshes")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()

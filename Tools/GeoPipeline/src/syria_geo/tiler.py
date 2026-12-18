"""Split a GeoJSON FeatureCollection into deterministic metric grid tiles.

Input GeoJSON is assumed to use WGS84 longitude/latitude unless --source-crs
is supplied. Tile clipping happens in a projected metric CRS. Output tile
GeoJSON is transformed back to WGS84 to remain interoperable; projected tile
bounds and CRS metadata are stored in manifest.json.
"""

from __future__ import annotations

import hashlib
import json
import math
from collections import defaultdict
from pathlib import Path
from typing import Any

from pyproj import CRS, Transformer
from shapely import get_dimensions
from shapely.geometry import GeometryCollection, box, mapping, shape
from shapely.ops import transform as transform_geometry


def _stable_feature_id(feature: dict[str, Any], index: int) -> str:
    """Return a stable source ID, falling back to a content-derived hash."""
    for candidate in (
        feature.get("id"),
        (feature.get("properties") or {}).get("osm_id"),
        (feature.get("properties") or {}).get("@id"),
        (feature.get("properties") or {}).get("id"),
    ):
        if candidate is not None:
            return str(candidate)

    payload = json.dumps(
        {
            "geometry": feature.get("geometry"),
            "properties": feature.get("properties", {}),
        },
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
    )
    digest = hashlib.sha256(payload.encode("utf-8")).hexdigest()[:20]
    return f"derived-{digest}"


def _tile_name(x: int, y: int) -> str:
    return f"x{x:+06d}_y{y:+06d}"


def _max_tile_index(value: float, minimum: float, origin: float, tile_size: float) -> int:
    """Return the last tile with positive-area/length overlap on an axis.

    Max bounds on a grid line belong to the preceding tile when the geometry
    has non-zero extent on that axis. A tiny tolerance absorbs projection
    round-trip noise around exact grid coordinates.
    """
    quotient = (value - origin) / tile_size
    if math.isclose(value, minimum, rel_tol=0, abs_tol=1e-7):
        return math.floor(quotient)
    nearest = round(quotient)
    if math.isclose(quotient, nearest, rel_tol=0, abs_tol=1e-9):
        return nearest - 1
    return math.floor(quotient)


def _keep_source_dimension(geometry: Any, dimension: int) -> Any:
    """Remove lower-dimensional boundary contacts created by polygon clipping.

    A road that only touches a neighbouring tile at one corner must not become
    a point feature in that tile. Keep only fragments with the source geometry's
    topological dimension.
    """
    if geometry.is_empty:
        return GeometryCollection()

    if geometry.geom_type == "GeometryCollection":
        parts = [
            part
            for child in geometry.geoms
            if (part := _keep_source_dimension(child, dimension)) is not None
            and not part.is_empty
        ]
        if not parts:
            return GeometryCollection()
        if len(parts) == 1:
            return parts[0]
        return GeometryCollection(parts)

    if geometry.geom_type.startswith("Multi"):
        parts = [
            part
            for child in geometry.geoms
            if (part := _keep_source_dimension(child, dimension)) is not None
            and not part.is_empty
        ]
        if not parts:
            return GeometryCollection()
        if len(parts) == 1:
            return parts[0]
        return GeometryCollection(parts)

    return geometry if get_dimensions(geometry) == dimension else GeometryCollection()


def split_geojson(
    input_path: Path,
    output_dir: Path,
    *,
    source_crs: str = "EPSG:4326",
    target_crs: str,
    tile_size_m: float = 1000.0,
    origin_x: float = 0.0,
    origin_y: float = 0.0,
) -> dict[str, Any]:
    """Project, clip and write a GeoJSON collection as metric grid tiles."""
    if tile_size_m <= 0 or not math.isfinite(tile_size_m):
        raise ValueError("tile_size_m must be a positive finite number")

    source = CRS.from_user_input(source_crs)
    target = CRS.from_user_input(target_crs)
    if not target.is_projected:
        raise ValueError("target_crs must be a projected CRS with metre units")
    if not target.axis_info or any(
        axis.unit_conversion_factor is None
        or not math.isclose(axis.unit_conversion_factor, 1.0, rel_tol=0, abs_tol=1e-12)
        for axis in target.axis_info[:2]
    ):
        raise ValueError("target_crs must use metres on both horizontal axes")

    wgs84 = CRS.from_epsg(4326)
    to_target = Transformer.from_crs(source, target, always_xy=True)
    to_wgs84 = Transformer.from_crs(target, wgs84, always_xy=True)

    collection = json.loads(input_path.read_text(encoding="utf-8"))
    if collection.get("type") != "FeatureCollection":
        raise ValueError("Input must be a GeoJSON FeatureCollection")

    tile_features: dict[tuple[int, int], list[dict[str, Any]]] = defaultdict(list)
    source_feature_count = 0

    for index, feature in enumerate(collection.get("features", [])):
        geometry_data = feature.get("geometry")
        if not geometry_data:
            continue

        source_feature_count += 1
        source_geometry = shape(geometry_data)
        projected = transform_geometry(to_target.transform, source_geometry)
        if projected.is_empty:
            continue

        source_dimension = get_dimensions(projected)
        min_x, min_y, max_x, max_y = projected.bounds
        min_tile_x = math.floor((min_x - origin_x) / tile_size_m)
        max_tile_x = _max_tile_index(max_x, min_x, origin_x, tile_size_m)
        min_tile_y = math.floor((min_y - origin_y) / tile_size_m)
        max_tile_y = _max_tile_index(max_y, min_y, origin_y, tile_size_m)

        source_id = _stable_feature_id(feature, index)
        properties = dict(feature.get("properties") or {})
        properties["source_feature_id"] = source_id

        for tile_x in range(min_tile_x, max_tile_x + 1):
            left = origin_x + tile_x * tile_size_m
            right = left + tile_size_m
            for tile_y in range(min_tile_y, max_tile_y + 1):
                bottom = origin_y + tile_y * tile_size_m
                top = bottom + tile_size_m
                clipped = projected.intersection(box(left, bottom, right, top))
                clipped = _keep_source_dimension(clipped, source_dimension)
                if clipped.is_empty:
                    continue

                # Point features on a grid edge belong to exactly one tile:
                # the cell selected by floor-based indexing (right/top side).
                if source_dimension == 0:
                    points = list(clipped.geoms) if hasattr(clipped, "geoms") else [clipped]
                    owned_points = [
                        point
                        for point in points
                        if (
                            math.floor((point.x - origin_x) / tile_size_m),
                            math.floor((point.y - origin_y) / tile_size_m),
                        ) == (tile_x, tile_y)
                    ]
                    if not owned_points:
                        continue
                    clipped = (
                        owned_points[0]
                        if len(owned_points) == 1
                        else GeometryCollection(owned_points)
                    )

                geographic = transform_geometry(to_wgs84.transform, clipped)
                tile_features[(tile_x, tile_y)].append(
                    {
                        "type": "Feature",
                        "id": source_id,
                        "properties": properties,
                        "geometry": mapping(geographic),
                    }
                )

    output_dir.mkdir(parents=True, exist_ok=True)
    tiles_manifest: list[dict[str, Any]] = []

    for (tile_x, tile_y), features in sorted(tile_features.items()):
        name = _tile_name(tile_x, tile_y)
        tile_dir = output_dir / name
        tile_dir.mkdir(parents=True, exist_ok=True)
        tile_path = tile_dir / "tile.geojson"
        features.sort(key=lambda item: (str(item["id"]), json.dumps(item["geometry"], sort_keys=True)))

        tile_collection = {
            "type": "FeatureCollection",
            "name": name,
            "project_syria": {
                "tile_x": tile_x,
                "tile_y": tile_y,
                "tile_size_m": tile_size_m,
                "target_crs": target.to_string(),
                "geometry_coordinates": "WGS84 longitude/latitude",
            },
            "features": features,
        }
        tile_path.write_text(
            json.dumps(tile_collection, ensure_ascii=False, separators=(",", ":")) + "\n",
            encoding="utf-8",
        )

        left = origin_x + tile_x * tile_size_m
        bottom = origin_y + tile_y * tile_size_m
        tiles_manifest.append(
            {
                "tile_id": name,
                "tile_x": tile_x,
                "tile_y": tile_y,
                "projected_bounds": [
                    left,
                    bottom,
                    left + tile_size_m,
                    bottom + tile_size_m,
                ],
                "feature_count": len(features),
                "file": f"{name}/tile.geojson",
            }
        )

    manifest = {
        "format_version": 1,
        "generator": "project-syria-geo",
        "source_file": input_path.name,
        "source_crs": source.to_string(),
        "target_crs": target.to_string(),
        "tile_size_m": tile_size_m,
        "tile_origin_m": [origin_x, origin_y],
        "output_geometry_coordinates": "WGS84 longitude/latitude",
        "source_feature_count": source_feature_count,
        "tile_count": len(tiles_manifest),
        "tiles": tiles_manifest,
        "note": (
            "Tile clipping uses projected metric coordinates. GeoJSON geometry "
            "is written in WGS84; projected bounds are recorded above."
        ),
    }
    (output_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return manifest

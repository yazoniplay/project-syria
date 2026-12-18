"""Reproject elevation rasters into the same deterministic metric tile grid."""

from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path
from typing import Any

from pyproj import CRS
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject, transform_bounds


def _tile_name(x: int, y: int) -> str:
    return f"x{x:+06d}_y{y:+06d}"


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def tile_elevation_raster(
    input_path: Path,
    output_dir: Path,
    *,
    target_crs: str,
    tile_size_m: float = 1000.0,
    resolution_m: float = 30.0,
    origin_x: float = 0.0,
    origin_y: float = 0.0,
    resampling: str = "bilinear",
    clip_bbox_wgs84: tuple[float, float, float, float] | None = None,
) -> dict[str, Any]:
    """Warp band 1 of a georeferenced DEM into metric GeoTIFF tiles.

    Each output tile has exact tile_size_m bounds. Pixel dimensions are rounded
    up so the actual pixel size may be slightly finer than resolution_m.
    """
    try:
        import numpy as np
        import rasterio
    except ImportError as error:
        raise RuntimeError(
            "DEM tiling requires the optional rasterio dependency; install with "
            "python -m pip install -e '.[dem]'"
        ) from error

    if not math.isfinite(tile_size_m) or tile_size_m <= 0:
        raise ValueError("tile_size_m must be a positive finite number")
    if not math.isfinite(resolution_m) or resolution_m <= 0:
        raise ValueError("resolution_m must be a positive finite number")
    if resampling not in {"nearest", "bilinear", "cubic"}:
        raise ValueError("resampling must be nearest, bilinear, or cubic")

    target = CRS.from_user_input(target_crs)
    if not target.is_projected or not target.axis_info or any(
        axis.unit_conversion_factor is None
        or not math.isclose(axis.unit_conversion_factor, 1.0, rel_tol=0, abs_tol=1e-12)
        for axis in target.axis_info[:2]
    ):
        raise ValueError("target_crs must be projected and use metres on both horizontal axes")

    resampling_method = {
        "nearest": Resampling.nearest,
        "bilinear": Resampling.bilinear,
        "cubic": Resampling.cubic,
    }[resampling]

    output_dir.mkdir(parents=True, exist_ok=True)
    tiles: list[dict[str, Any]] = []
    with rasterio.open(input_path) as source:
        if source.crs is None:
            raise ValueError("Input DEM must have a defined CRS")
        if source.count < 1:
            raise ValueError("Input DEM must contain at least one raster band")
        source_crs_text = source.crs.to_string()

        bounds = transform_bounds(
            source.crs, target.to_wkt(), *source.bounds, densify_pts=41
        )
        min_x, min_y, max_x, max_y = bounds
        if clip_bbox_wgs84 is not None:
            south, west, north, east = clip_bbox_wgs84
            if not (-90 <= south < north <= 90 and -180 <= west < east <= 180):
                raise ValueError("clip_bbox_wgs84 must be valid south,west,north,east bounds")
            clip_bounds = transform_bounds(
                "EPSG:4326", target.to_wkt(), west, south, east, north, densify_pts=21
            )
            min_x, min_y = max(min_x, clip_bounds[0]), max(min_y, clip_bounds[1])
            max_x, max_y = min(max_x, clip_bounds[2]), min(max_y, clip_bounds[3])
            if min_x >= max_x or min_y >= max_y:
                raise ValueError("clip_bbox_wgs84 does not overlap the source DEM")
        min_tile_x = math.floor((min_x - origin_x) / tile_size_m)
        max_tile_x = math.ceil((max_x - origin_x) / tile_size_m) - 1
        min_tile_y = math.floor((min_y - origin_y) / tile_size_m)
        max_tile_y = math.ceil((max_y - origin_y) / tile_size_m) - 1
        pixels = max(1, math.ceil(tile_size_m / resolution_m))
        actual_resolution = tile_size_m / pixels
        nodata = source.nodata if source.nodata is not None else -9999.0

        for tile_x in range(min_tile_x, max_tile_x + 1):
            left = origin_x + tile_x * tile_size_m
            right = left + tile_size_m
            for tile_y in range(min_tile_y, max_tile_y + 1):
                bottom = origin_y + tile_y * tile_size_m
                top = bottom + tile_size_m
                if right <= min_x or left >= max_x or top <= min_y or bottom >= max_y:
                    continue

                destination = np.full((pixels, pixels), nodata, dtype=np.float32)
                destination_transform = from_origin(
                    left, top, actual_resolution, actual_resolution
                )
                reproject(
                    source=rasterio.band(source, 1),
                    destination=destination,
                    src_transform=source.transform,
                    src_crs=source.crs,
                    src_nodata=source.nodata,
                    dst_transform=destination_transform,
                    dst_crs=target.to_wkt(),
                    dst_nodata=nodata,
                    resampling=resampling_method,
                    init_dest_nodata=True,
                )

                # Do not emit empty tiles outside the actual source-data footprint.
                if np.all(destination == nodata):
                    continue

                name = _tile_name(tile_x, tile_y)
                tile_dir = output_dir / name
                tile_dir.mkdir(parents=True, exist_ok=True)
                output_file = tile_dir / "elevation.tif"
                profile = {
                    "driver": "GTiff",
                    "height": pixels,
                    "width": pixels,
                    "count": 1,
                    "dtype": "float32",
                    "crs": target.to_wkt(),
                    "transform": destination_transform,
                    "nodata": nodata,
                    "compress": "deflate",
                    "predictor": 3,
                    "tiled": True,
                }
                with rasterio.open(output_file, "w", **profile) as output:
                    output.write(destination, 1)

                tiles.append({
                    "tile_id": name,
                    "tile_x": tile_x,
                    "tile_y": tile_y,
                    "projected_bounds": [left, bottom, right, top],
                    "file": f"{name}/elevation.tif",
                    "width": pixels,
                    "height": pixels,
                    "pixel_size_m": actual_resolution,
                })

    manifest = {
        "format_version": 1,
        "generator": "project-syria-geo",
        "data_type": "elevation",
        "source_file": input_path.name,
        "source_sha256": _sha256(input_path),
        "source_crs": source_crs_text,
        "target_crs": target.to_string(),
        "tile_size_m": tile_size_m,
        "tile_origin_m": [origin_x, origin_y],
        "requested_resolution_m": resolution_m,
        "resampling": resampling,
        "clip_bbox_wgs84": list(clip_bbox_wgs84) if clip_bbox_wgs84 else None,
        "nodata": nodata,
        "tile_count": len(tiles),
        "tiles": tiles,
        "vertical_datum": "Inherited from source DEM; not converted.",
    }
    (output_dir / "elevation-manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return manifest

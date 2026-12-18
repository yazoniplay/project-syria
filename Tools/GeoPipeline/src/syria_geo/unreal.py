"""Export projected DEM tiles as Unreal Landscape-compatible R16 heightmaps."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from pyproj import CRS
from affine import Affine
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject


def export_unreal_heightmap(
    input_path: Path,
    output_path: Path,
    *,
    min_elevation_m: float,
    max_elevation_m: float,
    size: int = 33,
) -> dict[str, Any]:
    """Resample one projected DEM tile to a 2^n+1 grid and write little-endian R16."""
    try:
        import numpy as np
        import rasterio
    except ImportError as error:
        raise RuntimeError(
            "Unreal heightmap export requires rasterio and numpy; install with "
            "python -m pip install -e '.[dem]'"
        ) from error

    if size < 3 or (size - 1) & (size - 2):
        raise ValueError("size must be 2^n + 1 (for example 33, 65, or 129)")
    if not math.isfinite(min_elevation_m) or not math.isfinite(max_elevation_m):
        raise ValueError("elevation limits must be finite")
    if min_elevation_m >= max_elevation_m:
        raise ValueError("min_elevation_m must be lower than max_elevation_m")

    with rasterio.open(input_path) as source:
        if source.count < 1 or source.crs is None:
            raise ValueError("Input must contain a georeferenced elevation band")
        crs = CRS.from_user_input(source.crs)
        if not crs.is_projected or not crs.axis_info or any(
            axis.unit_conversion_factor is None
            or not math.isclose(axis.unit_conversion_factor, 1.0, rel_tol=0, abs_tol=1e-12)
            for axis in crs.axis_info[:2]
        ):
            raise ValueError("Input DEM must use a projected CRS with metre units")

        bounds = tuple(source.bounds)
        # Pad by one edge sample so interpolation at the exact tile boundary
        # can use the nearest edge value instead of falling outside the raster.
        source_data = source.read(1)
        padded_source = np.pad(source_data, 1, mode="edge")
        padded_transform = source.transform * Affine.translation(-1, -1)
        destination = np.full((size, size), np.nan, dtype=np.float32)
        spacing_x = (bounds[2] - bounds[0]) / (size - 1)
        spacing_y = (bounds[3] - bounds[1]) / (size - 1)
        # Raster pixels are sampled at cell centres. Expand the raster bounds
        # by half a sample so the first and last sample centres land exactly
        # on the projected tile edges, matching Unreal Landscape vertices.
        destination_transform = from_origin(
            bounds[0] - spacing_x / 2,
            bounds[3] + spacing_y / 2,
            spacing_x,
            spacing_y,
        )
        reproject(
            source=padded_source,
            destination=destination,
            src_transform=padded_transform,
            src_crs=source.crs,
            src_nodata=source.nodata,
            dst_transform=destination_transform,
            dst_crs=source.crs,
            dst_nodata=np.nan,
            resampling=Resampling.bilinear,
            init_dest_nodata=True,
        )

        if not np.isfinite(destination).all():
            raise ValueError(
                "DEM tile contains nodata after resampling; fill or replace gaps "
                "before Unreal export rather than silently inventing elevations"
            )
        observed_min = float(destination.min())
        observed_max = float(destination.max())
        if observed_min < min_elevation_m or observed_max > max_elevation_m:
            raise ValueError(
                f"Tile elevations ({observed_min:.3f} to {observed_max:.3f} m) "
                f"fall outside the shared export range ({min_elevation_m:.3f} "
                f"to {max_elevation_m:.3f} m)"
            )

        normalized = (destination - min_elevation_m) / (
            max_elevation_m - min_elevation_m
        )
        encoded = np.rint(normalized * 65535.0).astype("<u2")
        output_path.parent.mkdir(parents=True, exist_ok=True)
        encoded.tofile(output_path)

        metadata = {
            "format_version": 1,
            "format": "R16",
            "byte_order": "little-endian",
            "engine_target": "Unreal Engine Landscape heightmap import",
            "source_file": input_path.name,
            "crs": crs.to_string(),
            "projected_bounds_m": list(bounds),
            "width": size,
            "height": size,
            "heightmap_samples": size * size,
            "elevation_range_m": [min_elevation_m, max_elevation_m],
            "observed_elevation_range_m": [observed_min, observed_max],
            "sample_spacing_m": [
                spacing_x,
                spacing_y,
            ],
            "unreal_landscape_z_scale": (
                (max_elevation_m - min_elevation_m) * 100.0 / 512.0
            ),
            "unreal_actor_location_z_m": (
                min_elevation_m + max_elevation_m
            ) / 2.0,
            "resampling": "bilinear",
            "nodata_policy": "reject; no elevation values are fabricated",
        }

    sidecar = output_path.with_suffix(output_path.suffix + ".json")
    sidecar.write_text(
        json.dumps(metadata, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    return metadata

"""Measure local map-projection scale distortion over a GeoJSON boundary."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from pyproj import CRS, Geod, Transformer
from shapely.geometry import Point, shape
from shapely.ops import unary_union

DEFAULT_CANDIDATES = {
    "transverse_mercator": (
        "+proj=tmerc +lat_0=35 +lon_0=39 +k=1 +x_0=0 +y_0=0 "
        "+ellps=WGS84 +units=m +no_defs"
    ),
    "lambert_azimuthal_equal_area": (
        "+proj=laea +lat_0=35 +lon_0=39 +ellps=WGS84 +units=m +no_defs"
    ),
    "lambert_conformal_conic": (
        "+proj=lcc +lat_0=35 +lon_0=39 +lat_1=32 +lat_2=38 "
        "+ellps=WGS84 +units=m +no_defs"
    ),
}


def _percentile(values: list[float], percentile: float) -> float:
    ordered = sorted(values)
    index = (len(ordered) - 1) * percentile
    lower = math.floor(index)
    upper = math.ceil(index)
    if lower == upper:
        return ordered[lower]
    return ordered[lower] * (upper - index) + ordered[upper] * (index - lower)


def _sample_points(geometry: Any, step_degrees: float) -> list[Point]:
    min_x, min_y, max_x, max_y = geometry.bounds
    points = [geometry.representative_point()]
    latitude = min_y
    while latitude <= max_y:
        longitude = min_x
        while longitude <= max_x:
            candidate = Point(longitude, latitude)
            if geometry.covers(candidate):
                points.append(candidate)
            longitude += step_degrees
        latitude += step_degrees
    return points


def evaluate_projection(
    boundary_path: Path,
    *,
    candidates: dict[str, str] | None = None,
    grid_step_degrees: float = 0.25,
    test_distance_m: float = 1000.0,
) -> dict[str, Any]:
    """Compare projected 1 km offsets with WGS84 geodesic 1 km offsets."""
    if not math.isfinite(grid_step_degrees) or grid_step_degrees <= 0:
        raise ValueError("grid_step_degrees must be a positive finite number")
    if not math.isfinite(test_distance_m) or test_distance_m <= 0:
        raise ValueError("test_distance_m must be a positive finite number")

    data = json.loads(boundary_path.read_text(encoding="utf-8"))
    if data.get("type") == "FeatureCollection":
        geometries = [
            shape(feature["geometry"])
            for feature in data.get("features", [])
            if feature.get("geometry")
        ]
    elif data.get("type") == "Feature":
        geometries = [shape(data["geometry"])]
    else:
        geometries = [shape(data)]

    if not geometries:
        raise ValueError("Boundary input contains no geometries")
    boundary = unary_union(geometries)
    if boundary.is_empty or not boundary.is_valid:
        raise ValueError("Boundary geometry must be non-empty and valid")

    samples = _sample_points(boundary, grid_step_degrees)
    geod = Geod(ellps="WGS84")
    results = []

    for name, crs_definition in (candidates or DEFAULT_CANDIDATES).items():
        target = CRS.from_user_input(crs_definition)
        if not target.is_projected:
            raise ValueError(f"Candidate {name!r} must use a projected CRS")
        if not target.axis_info or any(
            axis.unit_conversion_factor is None
            or not math.isclose(axis.unit_conversion_factor, 1.0, rel_tol=0, abs_tol=1e-12)
            for axis in target.axis_info[:2]
        ):
            raise ValueError(f"Candidate {name!r} must use metres on both horizontal axes")

        transformer = Transformer.from_crs("EPSG:4326", target, always_xy=True)
        scale_factors: list[float] = []
        for point in samples:
            x0, y0 = transformer.transform(point.x, point.y)
            for azimuth in (0, 90, 180, 270):
                lon1, lat1, _ = geod.fwd(
                    point.x, point.y, azimuth, test_distance_m
                )
                x1, y1 = transformer.transform(lon1, lat1)
                projected_distance = math.hypot(x1 - x0, y1 - y0)
                scale_factors.append(projected_distance / test_distance_m)

        errors_percent = [abs(scale - 1.0) * 100 for scale in scale_factors]
        results.append(
            {
                "name": name,
                "crs": target.to_string(),
                "sample_locations": len(samples),
                "tested_offsets": len(scale_factors),
                "mean_scale_factor": sum(scale_factors) / len(scale_factors),
                "minimum_scale_factor": min(scale_factors),
                "maximum_scale_factor": max(scale_factors),
                "p95_absolute_scale_error_percent": _percentile(errors_percent, 0.95),
                "maximum_absolute_scale_error_percent": max(errors_percent),
            }
        )

    results.sort(key=lambda result: result["p95_absolute_scale_error_percent"])
    return {
        "format_version": 1,
        "boundary_file": boundary_path.name,
        "boundary_crs_assumed": "EPSG:4326",
        "grid_step_degrees": grid_step_degrees,
        "test_distance_m": test_distance_m,
        "method": (
            "At each sample location, compare projected cardinal offsets with "
            "WGS84 geodesic offsets of equal ground distance."
        ),
        "results": results,
        "warning": (
            "This is a screening benchmark, not a final CRS approval. Use an "
            "authoritative boundary, denser samples and independent distance "
            "checks before pinning the project coordinate system."
        ),
    }

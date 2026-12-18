"""Download bounded Copernicus DEM COG tiles from the public AWS mirror.

Only small prototype areas are supported. Downloaded rasters stay outside the
repository; each acquisition receives a checksum and source/licensing manifest.
"""
from __future__ import annotations

import hashlib
import json
import math
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

_BUCKETS = {30: ("copernicus-dem-30m", "10"), 90: ("copernicus-dem-90m", "30")}
_LICENSE = "Copernicus DEM free license; see https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM"
_ATTRIBUTION = ("© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved")


def _coord_token(value: int, positive: str, negative: str, width: int) -> str:
    return f"{positive if value >= 0 else negative}{abs(value):0{width}d}_00"


def copernicus_tile_name(latitude: int, longitude: int, resolution_m: int = 90) -> str:
    """Return the canonical 1-degree Copernicus COG tile name for its SW corner."""
    if resolution_m not in _BUCKETS:
        raise ValueError("resolution_m must be 30 or 90")
    if not -90 <= latitude < 90 or not -180 <= longitude < 180:
        raise ValueError("tile southwest corner is outside valid geographic bounds")
    _, token = _BUCKETS[resolution_m]
    return (f"Copernicus_DSM_COG_{token}_"
            f"{_coord_token(latitude, 'N', 'S', 2)}_"
            f"{_coord_token(longitude, 'E', 'W', 3)}_DEM")


def _tiles_for_bbox(bbox: tuple[float, float, float, float], max_tiles: int) -> list[tuple[int, int]]:
    south, west, north, east = bbox
    if not (-90 <= south < north <= 90 and -180 <= west < east <= 180):
        raise ValueError("bbox must be valid non-wrapping south,west,north,east bounds")
    if max_tiles < 1:
        raise ValueError("max_tiles must be positive")
    south_index = math.floor(south)
    north_index = math.floor(math.nextafter(north, -math.inf))
    west_index = math.floor(west)
    east_index = math.floor(math.nextafter(east, -math.inf))
    tiles = [(lat, lon) for lat in range(south_index, north_index + 1)
             for lon in range(west_index, east_index + 1)]
    if len(tiles) > max_tiles:
        raise ValueError(f"bbox intersects {len(tiles)} one-degree DEM tiles; limit is {max_tiles}")
    return tiles


def fetch_copernicus_dem(bbox: tuple[float, float, float, float], output_dir: Path, *,
                         resolution_m: int = 90, max_tiles: int = 4,
                         timeout_seconds: int = 120, retries: int = 2) -> dict[str, Any]:
    """Download 1-degree COG tiles intersecting a small WGS84 bbox from public AWS."""
    if resolution_m not in _BUCKETS:
        raise ValueError("resolution_m must be 30 or 90")
    if timeout_seconds <= 0 or retries < 0:
        raise ValueError("timeout_seconds must be positive and retries cannot be negative")
    tiles = _tiles_for_bbox(bbox, max_tiles)
    bucket, _ = _BUCKETS[resolution_m]
    base_url = f"https://{bucket}.s3.eu-central-1.amazonaws.com"
    output_dir.mkdir(parents=True, exist_ok=True)
    records: list[dict[str, Any]] = []
    for latitude, longitude in tiles:
        name = copernicus_tile_name(latitude, longitude, resolution_m)
        relative_key = f"{name}/{name}.tif"
        url = f"{base_url}/{relative_key}"
        target_dir = output_dir / name
        target_dir.mkdir(parents=True, exist_ok=True)
        target = target_dir / f"{name}.tif"
        if target.exists() and target.stat().st_size > 0:
            digest = hashlib.sha256(target.read_bytes()).hexdigest()
            status = "already_present"
        else:
            payload = None
            error: Exception | None = None
            request = urllib.request.Request(url, headers={"User-Agent": "ProjectSyriaGeoPipeline/0.1"})
            for attempt in range(retries + 1):
                try:
                    with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
                        payload = response.read()
                    if not payload:
                        raise RuntimeError("Copernicus DEM returned an empty file")
                    break
                except (urllib.error.URLError, TimeoutError, RuntimeError) as exc:
                    error = exc
                    if attempt < retries:
                        time.sleep(2 ** attempt)
            if payload is None:
                raise RuntimeError(f"Could not download {relative_key} after {retries + 1} attempts: {error}")
            temporary = target.with_suffix(".tif.part")
            temporary.write_bytes(payload)
            temporary.replace(target)
            digest = hashlib.sha256(payload).hexdigest()
            status = "downloaded"
        records.append({"tile_name": name, "southwest_corner_lat_lon": [latitude, longitude],
                        "object_key": relative_key, "url": url,
                        "file": str(target.relative_to(output_dir)),
                        "size_bytes": target.stat().st_size, "sha256": digest, "status": status})
    manifest = {
        "format_version": 1, "source": "Copernicus DEM via public AWS Open Data mirror",
        "dataset": f"GLO-{resolution_m}", "product_type": "Digital Surface Model (DSM)",
        "native_resolution_m_approx": resolution_m, "horizontal_crs": "EPSG:4326",
        "vertical_datum": "EGM2008", "bbox_south_west_north_east": list(bbox),
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "license": _LICENSE, "attribution": _ATTRIBUTION,
        "citation": "Copernicus Digital Elevation Model (DEM), accessed from https://registry.opendata.aws/copernicus-dem/",
        "tiles": records,
    }
    manifest_path = output_dir / "copernicus-dem-manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    manifest["manifest_file"] = str(manifest_path)
    return manifest

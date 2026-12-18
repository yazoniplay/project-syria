"""Download the public Geofabrik Syria OpenStreetMap PBF extract."""
from __future__ import annotations
import hashlib
import json
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

GEOFABRIK_SYRIA_URL = "https://download.geofabrik.de/asia/syria-latest.osm.pbf"
OSM_LICENSE = "Open Database License (ODbL) 1.0"
OSM_ATTRIBUTION = "© OpenStreetMap contributors"

def fetch_geofabrik_syria(output_path: Path, *, timeout_seconds: int = 180, retries: int = 2) -> dict[str, Any]:
    """Stream the current public Syria PBF extract to disk with provenance."""
    if timeout_seconds <= 0 or retries < 0:
        raise ValueError("timeout_seconds must be positive and retries cannot be negative")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    temporary = output_path.with_suffix(output_path.suffix + ".part")
    last_error: Exception | None = None
    digest = hashlib.sha256()
    byte_count = 0
    headers: dict[str, str] = {}
    for attempt in range(retries + 1):
        digest = hashlib.sha256()
        byte_count = 0
        try:
            request = urllib.request.Request(
                GEOFABRIK_SYRIA_URL,
                headers={"User-Agent": "ProjectSyriaGeoPipeline/0.1 (OSM data preparation)"},
            )
            with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
                headers = {
                    "last_modified": response.headers.get("Last-Modified", ""),
                    "etag": response.headers.get("ETag", ""),
                    "content_length": response.headers.get("Content-Length", ""),
                }
                with temporary.open("wb") as target:
                    while True:
                        chunk = response.read(1024 * 1024)
                        if not chunk:
                            break
                        target.write(chunk)
                        digest.update(chunk)
                        byte_count += len(chunk)
            if byte_count == 0:
                raise RuntimeError("Geofabrik returned an empty PBF file")
            temporary.replace(output_path)
            break
        except (urllib.error.URLError, TimeoutError, OSError, RuntimeError) as exc:
            last_error = exc
            temporary.unlink(missing_ok=True)
            if attempt < retries:
                time.sleep(2 ** attempt)
    else:
        raise RuntimeError(f"Geofabrik Syria download failed after {retries + 1} attempts: {last_error}")

    manifest = {
        "format_version": 1,
        "source": "Geofabrik public OpenStreetMap extract",
        "region": "Syria",
        "url": GEOFABRIK_SYRIA_URL,
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "http": headers,
        "file": output_path.name,
        "size_bytes": byte_count,
        "sha256": digest.hexdigest(),
        "license": OSM_LICENSE,
        "attribution": OSM_ATTRIBUTION,
        "notes": "Public extract excludes contributor usernames, user IDs and changeset IDs.",
    }
    output_path.with_suffix(output_path.suffix + ".metadata.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    return manifest

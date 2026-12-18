"""Fetch a bounded OpenStreetMap test extract through Overpass.

This is for reproducible test areas, not bulk country-scale scraping.
OSM tags and stable element IDs are retained; attribution and retrieval
metadata are written beside the GeoJSON.
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from shapely.geometry import LineString, MultiPolygon, Polygon, mapping
from shapely.ops import polygonize, unary_union

OVERPASS_DEFAULT = "https://overpass-api.de/api/interpreter"
OSM_ATTRIBUTION = "© OpenStreetMap contributors"
OSM_LICENSE = "Open Database License (ODbL) 1.0"


def _is_area_way(tags: dict[str, Any], points: list[list[float]]) -> bool:
    """Apply conservative OSM area rules to closed ways."""
    if len(points) < 4 or points[0] != points[-1]:
        return False
    if tags.get("area") == "no" or tags.get("natural") == "coastline":
        return False
    if tags.get("area") == "yes":
        return True
    area_keys = (
        "building", "building:part", "landuse", "leisure", "amenity",
        "shop", "tourism", "historic", "place", "water", "wetland",
        "military", "office", "craft", "public_transport",
    )
    return any(key in tags for key in area_keys)


def _relation_multipolygon(element: dict[str, Any]) -> dict[str, Any] | None:
    """Assemble relation member ways into polygon rings, preserving inner holes.

    Overpass `out geom` supplies member-way coordinates. Incomplete or
    malformed rings are ignored rather than exported as misleading areas.
    """
    lines_by_role: dict[str, list[LineString]] = {"outer": [], "inner": []}
    for member in element.get("members", []):
        if member.get("type") != "way":
            continue
        role = member.get("role") or "outer"
        if role not in lines_by_role:
            continue
        points = [
            (point["lon"], point["lat"])
            for point in member.get("geometry", [])
            if "lon" in point and "lat" in point
        ]
        if len(points) >= 2:
            lines_by_role[role].append(LineString(points))

    def build_rings(lines: list[LineString]) -> list[Polygon]:
        if not lines:
            return []
        merged = unary_union(lines)
        return list(polygonize(merged))

    outers = build_rings(lines_by_role["outer"])
    inners = build_rings(lines_by_role["inner"])
    if not outers:
        return None

    holes_by_outer: list[list[list[tuple[float, float]]]] = [[] for _ in outers]
    for inner in inners:
        point = inner.representative_point()
        candidates = [
            (outer.area, index)
            for index, outer in enumerate(outers)
            if outer.covers(point)
        ]
        if candidates:
            _, owner = min(candidates)
            holes_by_outer[owner].append(list(inner.exterior.coords))

    polygons = [
        Polygon(outer.exterior.coords, holes_by_outer[index])
        for index, outer in enumerate(outers)
    ]
    polygons = [polygon for polygon in polygons if polygon.is_valid and not polygon.is_empty]
    if not polygons:
        return None
    result = polygons[0] if len(polygons) == 1 else MultiPolygon(polygons)
    return mapping(result)


def _feature(element: dict[str, Any]) -> dict[str, Any] | None:
    kind = element.get("type")
    tags = element.get("tags") or {}
    if kind == "node" and "lat" in element and "lon" in element:
        geometry = {"type": "Point", "coordinates": [element["lon"], element["lat"]]}
    elif kind == "way":
        points = [[p["lon"], p["lat"]] for p in element.get("geometry", [])
                  if "lon" in p and "lat" in p]
        if len(points) < 2:
            return None
        geometry = ({"type": "Polygon", "coordinates": [points]}
                    if _is_area_way(tags, points)
                    else {"type": "LineString", "coordinates": points})
    elif kind == "relation" and tags.get("type") == "multipolygon":
        geometry = _relation_multipolygon(element)
        if geometry is None:
            return None
    else:
        return None
    return {
        "type": "Feature",
        "id": f"{kind}/{element['id']}",
        "properties": {"osm_type": kind, "osm_id": element["id"], **tags},
        "geometry": geometry,
    }


def fetch_osm_geojson(
    bbox: tuple[float, float, float, float],
    output_path: Path,
    *,
    endpoint: str = OVERPASS_DEFAULT,
    timeout_seconds: int = 90,
    retries: int = 2,
    fallback_endpoints: tuple[str, ...] = ("https://overpass.private.coffee/api/interpreter",),
) -> dict[str, Any]:
    """Fetch nodes and ways using (south, west, north, east) bounds."""
    south, west, north, east = bbox
    if not (-90 <= south < north <= 90 and -180 <= west < east <= 180):
        raise ValueError("bbox must be valid non-wrapping south,west,north,east bounds")
    if north - south > 0.15 or east - west > 0.15:
        raise ValueError("test-area bbox is limited to 0.15 degrees per side")
    if timeout_seconds <= 0 or retries < 0:
        raise ValueError("timeout_seconds must be positive and retries cannot be negative")

    node_tags = "amenity|shop|tourism|historic|leisure|natural|public_transport|railway|highway|place"
    way_tags = "building|highway|landuse|leisure|natural|amenity|shop|tourism|historic|waterway|railway|barrier|power|man_made|place"
    relation_tags = "building|landuse|leisure|natural|amenity|shop|tourism|historic|water|wetland|military|office|public_transport"
    query = ("[out:json][timeout:60];("
             f'node({south},{west},{north},{east})[~"^({node_tags})$"~"."];'
             f'way({south},{west},{north},{east})[~"^({way_tags})$"~"."];'
             f'relation({south},{west},{north},{east})["type"="multipolygon"][~"^({relation_tags})$"~"."];'
             ");out body geom;")
    request = urllib.request.Request(
        endpoint,
        data=urllib.parse.urlencode({"data": query}).encode(),
        headers={"User-Agent": "ProjectSyriaGeoPipeline/0.1 (research prototype)",
                 "Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    payload = None
    error: Exception | None = None
    successful_endpoint = None
    endpoints_attempted: list[str] = []
    endpoints = tuple(dict.fromkeys((endpoint, *fallback_endpoints)))
    for candidate_endpoint in endpoints:
        endpoints_attempted.append(candidate_endpoint)
        candidate_request = urllib.request.Request(
            candidate_endpoint,
            data=urllib.parse.urlencode({"data": query}).encode(),
            headers={"User-Agent": "ProjectSyriaGeoPipeline/0.1 (research prototype)",
                     "Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        for attempt in range(retries + 1):
            try:
                with urllib.request.urlopen(candidate_request, timeout=timeout_seconds) as response:
                    payload = json.loads(response.read().decode("utf-8"))
                successful_endpoint = candidate_endpoint
                break
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
                error = exc
                if attempt < retries:
                    time.sleep(2 ** attempt)
        if payload is not None:
            break
    if payload is None:
        raise RuntimeError(
            f"Overpass request failed across {len(endpoints_attempted)} endpoints "
            f"and {retries + 1} attempts each: {error}"
        )

    elements = payload.get("elements", [])
    features = [f for item in elements if (f := _feature(item)) is not None]
    output_path.parent.mkdir(parents=True, exist_ok=True)
    collection = {"type": "FeatureCollection", "name": "OpenStreetMap test-area extract",
                  "features": features}
    output_path.write_text(json.dumps(collection, ensure_ascii=False, separators=(",", ":")) + "\n",
                           encoding="utf-8")
    metadata = {
        "format_version": 1,
        "source": "OpenStreetMap via Overpass API",
        "endpoint": successful_endpoint,
        "endpoints_attempted": endpoints_attempted,
        "query_bbox_south_west_north_east": list(bbox),
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(),
        "osm_base_timestamp": payload.get("osm3s", {}).get("timestamp_osm_base"),
        "license": OSM_LICENSE,
        "attribution": OSM_ATTRIBUTION,
        "output_file": output_path.name,
        "element_count": len(elements),
        "feature_count": len(features),
        "relation_count": sum(1 for item in elements if item.get("type") == "relation"),
        "excluded": "Non-multipolygon relations and malformed/incomplete multipolygon rings are excluded.",
    }
    output_path.with_suffix(".metadata.json").write_text(
        json.dumps(metadata, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return metadata

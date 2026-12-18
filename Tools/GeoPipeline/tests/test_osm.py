from pathlib import Path
from urllib.parse import parse_qs

import pytest

from syria_geo.osm import _feature, fetch_osm_geojson


def test_closed_building_way_becomes_polygon():
    feature = _feature({
        "type": "way",
        "id": 42,
        "geometry": [
            {"lon": 36.3, "lat": 33.5},
            {"lon": 36.31, "lat": 33.5},
            {"lon": 36.31, "lat": 33.51},
            {"lon": 36.3, "lat": 33.5},
        ],
        "tags": {"building": "yes", "name": "Test building"},
    })
    assert feature is not None
    assert feature["id"] == "way/42"
    assert feature["geometry"]["type"] == "Polygon"
    assert feature["properties"]["building"] == "yes"


def test_open_road_way_becomes_linestring():
    feature = _feature({
        "type": "way",
        "id": 7,
        "geometry": [{"lon": 36.3, "lat": 33.5}, {"lon": 36.31, "lat": 33.51}],
        "tags": {"highway": "residential"},
    })
    assert feature is not None
    assert feature["geometry"]["type"] == "LineString"


def test_multipolygon_relation_assembles_split_outer_members():
    relation = {
        "type": "relation", "id": 90,
        "tags": {"type": "multipolygon", "building": "yes", "name": "Courtyard"},
        "members": [
            {"type": "way", "role": "outer", "geometry": [
                {"lon": 36.30, "lat": 33.50}, {"lon": 36.32, "lat": 33.50},
                {"lon": 36.32, "lat": 33.52},
            ]},
            {"type": "way", "role": "outer", "geometry": [
                {"lon": 36.32, "lat": 33.52}, {"lon": 36.30, "lat": 33.52},
                {"lon": 36.30, "lat": 33.50},
            ]},
        ],
    }
    feature = _feature(relation)
    assert feature is not None
    assert feature["id"] == "relation/90"
    assert feature["geometry"]["type"] == "Polygon"
    assert feature["properties"]["building"] == "yes"


def test_multipolygon_relation_preserves_inner_hole():
    relation = {
        "type": "relation", "id": 91,
        "tags": {"type": "multipolygon", "landuse": "residential"},
        "members": [
            {"type": "way", "role": "outer", "geometry": [
                {"lon": 36.30, "lat": 33.50}, {"lon": 36.34, "lat": 33.50},
                {"lon": 36.34, "lat": 33.54}, {"lon": 36.30, "lat": 33.54},
                {"lon": 36.30, "lat": 33.50},
            ]},
            {"type": "way", "role": "inner", "geometry": [
                {"lon": 36.31, "lat": 33.51}, {"lon": 36.33, "lat": 33.51},
                {"lon": 36.33, "lat": 33.53}, {"lon": 36.31, "lat": 33.53},
                {"lon": 36.31, "lat": 33.51},
            ]},
        ],
    }
    feature = _feature(relation)
    assert feature is not None
    assert feature["geometry"]["type"] == "Polygon"
    assert len(feature["geometry"]["coordinates"]) == 2


def test_non_multipolygon_relation_is_skipped():
    assert _feature({"type": "relation", "id": 9, "tags": {"type": "route"}}) is None


def test_multipolygon_without_complete_outer_ring_is_skipped():
    relation = {
        "type": "relation", "id": 92,
        "tags": {"type": "multipolygon", "building": "yes"},
        "members": [{"type": "way", "role": "outer", "geometry": [
            {"lon": 36.30, "lat": 33.50}, {"lon": 36.31, "lat": 33.50},
        ]}],
    }
    assert _feature(relation) is None


@pytest.mark.parametrize("bbox", [
    (33.5, 36.2, 33.4, 36.3),
    (33.5, 36.2, 33.7, 36.4),
    (33.5, 179.9, 33.6, -179.9),
])
def test_invalid_or_oversized_bbox_is_rejected_before_network(bbox, tmp_path: Path):
    with pytest.raises(ValueError):
        fetch_osm_geojson(bbox, tmp_path / "out.geojson")



def test_closed_highway_remains_a_line_by_default():
    feature = _feature({
        "type": "way", "id": 51,
        "geometry": [
            {"lon": 36.3, "lat": 33.5}, {"lon": 36.31, "lat": 33.5},
            {"lon": 36.31, "lat": 33.51}, {"lon": 36.3, "lat": 33.5},
        ],
        "tags": {"highway": "pedestrian"},
    })
    assert feature is not None
    assert feature["geometry"]["type"] == "LineString"


def test_area_no_overrides_building_area_classification():
    feature = _feature({
        "type": "way", "id": 52,
        "geometry": [
            {"lon": 36.3, "lat": 33.5}, {"lon": 36.31, "lat": 33.5},
            {"lon": 36.31, "lat": 33.51}, {"lon": 36.3, "lat": 33.5},
        ],
        "tags": {"building": "yes", "area": "no"},
    })
    assert feature is not None
    assert feature["geometry"]["type"] == "LineString"


def test_area_yes_allows_explicit_area_without_default_area_tag():
    feature = _feature({
        "type": "way", "id": 53,
        "geometry": [
            {"lon": 36.3, "lat": 33.5}, {"lon": 36.31, "lat": 33.5},
            {"lon": 36.31, "lat": 33.51}, {"lon": 36.3, "lat": 33.5},
        ],
        "tags": {"highway": "pedestrian", "area": "yes"},
    })
    assert feature is not None
    assert feature["geometry"]["type"] == "Polygon"



def test_fetch_writes_geojson_and_provenance_without_live_network(monkeypatch, tmp_path: Path):
    import json
    import syria_geo.osm as osm

    payload = {
        "elements": [{
            "type": "node", "id": 123, "lat": 33.51, "lon": 36.28,
            "tags": {"amenity": "school", "name": "Example"},
        }],
        "osm3s": {"timestamp_osm_base": "2026-12-18T00:00:00Z"},
    }
    captured = {}

    class FakeResponse:
        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def read(self):
            return json.dumps(payload).encode()

    def fake_urlopen(request, timeout):
        captured["query"] = parse_qs(request.data.decode())["data"][0]
        captured["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr(osm.urllib.request, "urlopen", fake_urlopen)
    output = tmp_path / "damascus.geojson"
    metadata = fetch_osm_geojson(
        (33.50, 36.25, 33.55, 36.30), output, retries=0
    )

    written = json.loads(output.read_text(encoding="utf-8"))
    sidecar = json.loads(output.with_suffix(".metadata.json").read_text(encoding="utf-8"))
    assert written["features"][0]["id"] == "node/123"
    assert metadata["feature_count"] == 1
    assert sidecar["license"] == "Open Database License (ODbL) 1.0"
    assert "way(33.5,36.25,33.55,36.3)" in captured["query"]
    assert '[~"^(building|highway|' in captured["query"]
    assert captured["timeout"] == 90



def test_overpass_uses_fallback_endpoint_after_primary_502(monkeypatch, tmp_path: Path):
    import json
    import urllib.error
    import syria_geo.osm as osm

    calls = []

    class FakeResponse:
        def __enter__(self): return self
        def __exit__(self, *_args): return False
        def read(self):
            return json.dumps({"elements": []}).encode()

    def fake_urlopen(request, timeout):
        calls.append(request.full_url)
        if len(calls) == 1:
            raise urllib.error.HTTPError(request.full_url, 502, "Bad Gateway", None, None)
        return FakeResponse()

    monkeypatch.setattr(osm.urllib.request, "urlopen", fake_urlopen)
    result = fetch_osm_geojson(
        (33.50, 36.25, 33.55, 36.30),
        tmp_path / "fallback.geojson",
        endpoint="https://primary.example/api/interpreter",
        fallback_endpoints=("https://fallback.example/api/interpreter",),
        retries=0,
    )
    assert calls == [
        "https://primary.example/api/interpreter",
        "https://fallback.example/api/interpreter",
    ]
    assert result["endpoint"] == "https://fallback.example/api/interpreter"
    assert result["endpoints_attempted"] == calls


def test_invalid_timeout_and_retry_count_are_rejected(tmp_path: Path):
    with pytest.raises(ValueError):
        fetch_osm_geojson((33.5, 36.2, 33.6, 36.3), tmp_path / "out.geojson",
                          timeout_seconds=0)
    with pytest.raises(ValueError):
        fetch_osm_geojson((33.5, 36.2, 33.6, 36.3), tmp_path / "out.geojson",
                          retries=-1)

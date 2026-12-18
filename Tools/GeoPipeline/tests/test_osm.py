from pathlib import Path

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


def test_relations_are_explicitly_skipped():
    assert _feature({"type": "relation", "id": 9, "tags": {"type": "multipolygon"}}) is None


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

import json
from pathlib import Path

from pyproj import Transformer
from shapely.geometry import LineString, Point, mapping
from shapely.ops import transform

from syria_geo.tiler import split_geojson


def test_splits_features_into_adjacent_metric_tiles(tmp_path: Path) -> None:
    # A local metric CRS keeps this test independent of the eventual Syria CRS.
    target_crs = (
        "+proj=tmerc +lat_0=0 +lon_0=0 +k=1 +x_0=0 +y_0=0 "
        "+ellps=WGS84 +units=m +no_defs"
    )
    to_geo = Transformer.from_crs(target_crs, "EPSG:4326", always_xy=True)

    line_projected = LineString([(500, 500), (2500, 500)])
    point_projected = Point(1500, 700)
    line_geo = transform(to_geo.transform, line_projected)
    point_geo = transform(to_geo.transform, point_projected)

    source = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": "road-1",
                "properties": {"kind": "road"},
                "geometry": mapping(line_geo),
            },
            {
                "type": "Feature",
                "id": "poi-1",
                "properties": {"kind": "poi"},
                "geometry": mapping(point_geo),
            },
        ],
    }
    input_path = tmp_path / "input.geojson"
    input_path.write_text(json.dumps(source), encoding="utf-8")
    output_path = tmp_path / "tiles"

    manifest = split_geojson(
        input_path,
        output_path,
        target_crs=target_crs,
        tile_size_m=1000,
    )

    assert manifest["tile_count"] == 3
    assert manifest["source_feature_count"] == 2

    tile_ids = {tile["tile_id"] for tile in manifest["tiles"]}
    assert tile_ids == {
        "x+00000_y+00000",
        "x+00001_y+00000",
        "x+00002_y+00000",
    }

    first_tile = json.loads(
        (output_path / "x+00000_y+00000" / "tile.geojson").read_text(encoding="utf-8")
    )
    assert first_tile["features"][0]["id"] == "road-1"

    saved_manifest = json.loads((output_path / "manifest.json").read_text(encoding="utf-8"))
    assert saved_manifest["tile_count"] == 3


def test_rejects_non_positive_tile_size(tmp_path: Path) -> None:
    input_path = tmp_path / "empty.geojson"
    input_path.write_text(
        json.dumps({"type": "FeatureCollection", "features": []}),
        encoding="utf-8",
    )

    try:
        split_geojson(input_path, tmp_path / "out", target_crs="EPSG:3857", tile_size_m=0)
    except ValueError as error:
        assert "positive finite" in str(error)
    else:
        raise AssertionError("Expected invalid tile size to be rejected")

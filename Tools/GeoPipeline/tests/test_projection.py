import json
from pathlib import Path

import pytest

from syria_geo.projection import evaluate_projection


LOCAL_TMERATOR = (
    "+proj=tmerc +lat_0=35 +lon_0=39 +k=1 +x_0=0 +y_0=0 "
    "+ellps=WGS84 +units=m +no_defs"
)


def test_evaluates_projection_scale_over_boundary(tmp_path: Path) -> None:
    boundary = {
        "type": "FeatureCollection",
        "features": [{
            "type": "Feature",
            "properties": {"name": "test-area"},
            "geometry": {
                "type": "Polygon",
                "coordinates": [[
                    [38.9, 34.9],
                    [39.1, 34.9],
                    [39.1, 35.1],
                    [38.9, 35.1],
                    [38.9, 34.9],
                ]],
            },
        }],
    }
    path = tmp_path / "boundary.geojson"
    path.write_text(json.dumps(boundary), encoding="utf-8")

    report = evaluate_projection(
        path,
        candidates={"local_tm": LOCAL_TMERATOR},
        grid_step_degrees=0.1,
    )

    result = report["results"][0]
    assert result["name"] == "local_tm"
    assert result["sample_locations"] > 1
    assert result["tested_offsets"] == result["sample_locations"] * 4
    assert result["maximum_absolute_scale_error_percent"] < 0.1


def test_rejects_geographic_candidate_crs(tmp_path: Path) -> None:
    boundary = {
        "type": "FeatureCollection",
        "features": [{
            "type": "Feature",
            "properties": {},
            "geometry": {
                "type": "Polygon",
                "coordinates": [[[38, 34], [40, 34], [40, 36], [38, 36], [38, 34]]],
            },
        }],
    }
    path = tmp_path / "boundary.geojson"
    path.write_text(json.dumps(boundary), encoding="utf-8")

    with pytest.raises(ValueError, match="projected CRS"):
        evaluate_projection(path, candidates={"invalid": "EPSG:4326"})

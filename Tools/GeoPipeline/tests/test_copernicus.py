import json
from pathlib import Path
import pytest
import syria_geo.copernicus as copernicus
from syria_geo.copernicus import copernicus_tile_name, fetch_copernicus_dem

def test_copernicus_tile_names_cover_north_and_east():
    assert copernicus_tile_name(33, 36, 90) == "Copernicus_DSM_COG_30_N33_00_E036_00_DEM"
    assert copernicus_tile_name(-1, -4, 30) == "Copernicus_DSM_COG_10_S01_00_W004_00_DEM"

def test_bbox_edge_does_not_add_extra_tile():
    assert copernicus._tiles_for_bbox((33.5, 36.2, 34.0, 37.0), 4) == [(33, 36)]

def test_bbox_crossing_degree_boundary_selects_four_tiles():
    assert copernicus._tiles_for_bbox((33.9, 36.9, 34.1, 37.1), 4) == [(33, 36), (33, 37), (34, 36), (34, 37)]

def test_large_bbox_is_rejected():
    with pytest.raises(ValueError, match="limit is 4"):
        copernicus._tiles_for_bbox((33.0, 36.0, 35.0, 38.0), 4)

def test_download_writes_checksum_and_provenance(monkeypatch, tmp_path: Path):
    class FakeResponse:
        def __enter__(self): return self
        def __exit__(self, *_args): return False
        def read(self): return b"fake-geotiff-content"
    captured = {}
    def fake_urlopen(request, timeout):
        captured["url"] = request.full_url
        captured["timeout"] = timeout
        return FakeResponse()
    monkeypatch.setattr(copernicus.urllib.request, "urlopen", fake_urlopen)
    manifest = fetch_copernicus_dem((33.50, 36.25, 33.55, 36.30), tmp_path / "dem", retries=0)
    saved = json.loads((tmp_path / "dem" / "copernicus-dem-manifest.json").read_text())
    tile = saved["tiles"][0]
    assert tile["status"] == "downloaded" and tile["sha256"]
    assert (tmp_path / "dem" / tile["file"]).read_bytes() == b"fake-geotiff-content"
    assert saved["product_type"] == "Digital Surface Model (DSM)"
    assert saved["vertical_datum"] == "EGM2008"
    assert "copernicus-dem-90m.s3.eu-central-1.amazonaws.com" in captured["url"]
    assert captured["timeout"] == 120
    assert manifest["dataset"] == "GLO-90"

def test_existing_tile_is_not_downloaded_again(monkeypatch, tmp_path: Path):
    output = tmp_path / "dem"
    name = copernicus_tile_name(33, 36, 90)
    path = output / name / f"{name}.tif"
    path.parent.mkdir(parents=True)
    path.write_bytes(b"existing")
    monkeypatch.setattr(copernicus.urllib.request, "urlopen", lambda *_a, **_k: pytest.fail("unexpected network request"))
    result = fetch_copernicus_dem((33.5, 36.2, 33.6, 36.3), output)
    assert result["tiles"][0]["status"] == "already_present"

@pytest.mark.parametrize("kwargs", [{"resolution_m": 10}, {"timeout_seconds": 0}, {"retries": -1}])
def test_invalid_options_are_rejected(kwargs, tmp_path: Path):
    with pytest.raises(ValueError):
        fetch_copernicus_dem((33.5, 36.2, 33.6, 36.3), tmp_path / "dem", **kwargs)

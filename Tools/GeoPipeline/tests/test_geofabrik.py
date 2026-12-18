import json
from pathlib import Path
import pytest
import syria_geo.geofabrik as geofabrik
from syria_geo.geofabrik import fetch_geofabrik_syria

def test_download_streams_pbf_and_writes_sha256_provenance(monkeypatch, tmp_path: Path):
    class Headers(dict):
        def get(self, key, default=""): return super().get(key, default)
    class FakeResponse:
        headers = Headers({"Last-Modified": "Thu, 18 Dec 2026 12:00:00 GMT", "ETag": "\"abc\"", "Content-Length": "7"})
        def __enter__(self): self.parts = iter([b"pbf-", b"data", b""]); return self
        def __exit__(self, *_args): return False
        def read(self, _size=-1): return next(self.parts)
    captured = {}
    def fake_urlopen(request, timeout):
        captured["url"] = request.full_url
        captured["timeout"] = timeout
        return FakeResponse()
    monkeypatch.setattr(geofabrik.urllib.request, "urlopen", fake_urlopen)
    output = tmp_path / "syria-latest.osm.pbf"
    result = fetch_geofabrik_syria(output, retries=0)
    metadata = json.loads(output.with_suffix(".osm.pbf.metadata.json").read_text())
    assert output.read_bytes() == b"pbf-data"
    assert result["size_bytes"] == 8
    assert result["sha256"] == metadata["sha256"]
    assert metadata["license"] == "Open Database License (ODbL) 1.0"
    assert metadata["http"]["etag"] == "\"abc\""
    assert "syria-latest.osm.pbf" in captured["url"]
    assert captured["timeout"] == 180

@pytest.mark.parametrize("kwargs", [{"timeout_seconds": 0}, {"retries": -1}])
def test_invalid_download_options_are_rejected(kwargs, tmp_path: Path):
    with pytest.raises(ValueError):
        fetch_geofabrik_syria(tmp_path / "syria.osm.pbf", **kwargs)

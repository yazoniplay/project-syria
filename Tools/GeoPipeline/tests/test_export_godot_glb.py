import json
from pathlib import Path

import numpy as np
import pytest

rasterio = pytest.importorskip("rasterio")
trimesh = pytest.importorskip("trimesh")
from rasterio.transform import from_origin

from export_godot_glb import export_glb


def test_exports_separate_godot_nodes_from_local_metre_osm(tmp_path: Path):
    dem_path = tmp_path / "elevation.tif"
    with rasterio.open(
        dem_path, "w", driver="GTiff", height=4, width=4, count=1,
        dtype="float32", crs="EPSG:32637",
        transform=from_origin(500000, 3700000, 1, 1), nodata=-9999,
    ) as dataset:
        dataset.write(np.full((4, 4), 125.0, dtype=np.float32), 1)

    osm_path = tmp_path / "tile.geojson"
    osm_path.write_text(json.dumps({
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature", "properties": {"building": "yes", "height": "6"},
                "geometry": {"type": "Polygon", "coordinates": [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]]},
            },
            {
                "type": "Feature", "properties": {"highway": "residential"},
                "geometry": {"type": "LineString", "coordinates": [[0, 3], [4, 3]]},
            },
        ],
    }), encoding="utf-8")

    output = tmp_path / "damascus_tile.glb"
    result = export_glb(dem_path, osm_path, output)
    scene = trimesh.load(output, force="scene")

    assert output.exists()
    assert result["building_count"] == 1
    assert {"Ground", "Roads", "Buildings"}.issubset(set(scene.graph.nodes))
    assert len(scene.geometry) == 3

from pathlib import Path

import pytest

rasterio = pytest.importorskip("rasterio")
import numpy as np
from rasterio.transform import from_bounds

from syria_geo.dem import tile_elevation_raster


def test_dem_is_reprojected_into_metric_tiles(tmp_path: Path):
    source_path = tmp_path / "source-dem.tif"
    source_transform = from_bounds(36.25, 33.50, 36.27, 33.52, 20, 20)
    values = np.arange(400, dtype=np.float32).reshape((20, 20)) + 400.0

    with rasterio.open(
        source_path,
        "w",
        driver="GTiff",
        height=20,
        width=20,
        count=1,
        dtype="float32",
        crs="EPSG:4326",
        transform=source_transform,
        nodata=-9999.0,
    ) as dataset:
        dataset.write(values, 1)

    output = tmp_path / "tiles"
    manifest = tile_elevation_raster(
        source_path,
        output,
        target_crs="EPSG:32637",
        tile_size_m=1000,
        resolution_m=100,
    )

    assert manifest["tile_count"] > 0
    assert manifest["data_type"] == "elevation"
    assert manifest["source_crs"] == "EPSG:4326"
    assert manifest["target_crs"] == "EPSG:32637"
    assert (output / "elevation-manifest.json").exists()

    tile_file = output / manifest["tiles"][0]["file"]
    with rasterio.open(tile_file) as tile:
        assert tile.crs.to_epsg() == 32637
        assert tile.width == 10
        assert tile.height == 10
        assert tile.count == 1
        assert np.any(tile.read(1) != tile.nodata)


def test_dem_rejects_geographic_target_crs(tmp_path: Path):
    source_path = tmp_path / "source-dem.tif"
    transform = from_bounds(36.25, 33.50, 36.27, 33.52, 2, 2)
    with rasterio.open(
        source_path,
        "w",
        driver="GTiff",
        height=2,
        width=2,
        count=1,
        dtype="float32",
        crs="EPSG:4326",
        transform=transform,
    ) as dataset:
        dataset.write(np.ones((2, 2), dtype=np.float32), 1)

    with pytest.raises(ValueError, match="projected"):
        tile_elevation_raster(source_path, tmp_path / "out", target_crs="EPSG:4326")


def test_dem_tiling_can_be_clipped_to_small_wgs84_area(tmp_path: Path):
    source = tmp_path / "large-source.tif"
    source_transform = from_bounds(36.0, 33.0, 37.0, 34.0, 120, 120)
    with rasterio.open(
        source, "w", driver="GTiff", height=120, width=120, count=1,
        dtype="float32", crs="EPSG:4326", transform=source_transform, nodata=-9999.0,
    ) as dataset:
        dataset.write(np.full((120, 120), 500.0, dtype=np.float32), 1)
    result = tile_elevation_raster(
        source, tmp_path / "clipped", target_crs="EPSG:32637",
        tile_size_m=1000, resolution_m=100,
        clip_bbox_wgs84=(33.50, 36.25, 33.56, 36.32),
    )
    assert result["tile_count"] < 100
    assert result["clip_bbox_wgs84"] == [33.50, 36.25, 33.56, 36.32]

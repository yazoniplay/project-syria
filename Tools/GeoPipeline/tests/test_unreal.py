from pathlib import Path

import pytest

rasterio = pytest.importorskip("rasterio")
import numpy as np
from rasterio.transform import from_bounds

from syria_geo.unreal import export_unreal_heightmap


def _write_dem(path: Path, values: np.ndarray, *, nodata: float | None = None):
    height, width = values.shape
    transform = from_bounds(500000, 3600000, 501000, 3601000, width, height)
    with rasterio.open(
        path, "w", driver="GTiff", height=height, width=width, count=1,
        dtype="float32", crs="EPSG:32637", transform=transform, nodata=nodata,
    ) as dataset:
        dataset.write(values.astype(np.float32), 1)


def test_exports_unreal_r16_with_shared_vertical_range(tmp_path: Path):
    source = tmp_path / "elevation.tif"
    _write_dem(source, np.linspace(400, 600, 34 * 34).reshape(34, 34))
    output = tmp_path / "tile.r16"

    metadata = export_unreal_heightmap(
        source, output, min_elevation_m=0, max_elevation_m=1000, size=33
    )

    raw = np.fromfile(output, dtype="<u2")
    assert raw.size == 33 * 33
    assert raw.min() > 0
    assert raw.max() < 65535
    assert metadata["format"] == "R16"
    assert metadata["crs"] == "EPSG:32637"
    assert metadata["unreal_landscape_z_scale"] == pytest.approx(195.3125)
    assert metadata["unreal_actor_location_z_m"] == 500
    assert output.with_suffix(".r16.json").exists()


def test_unreal_export_rejects_nodata(tmp_path: Path):
    source = tmp_path / "nodata.tif"
    values = np.full((34, 34), 500, dtype=np.float32)
    values[0, 0] = -9999
    _write_dem(source, values, nodata=-9999)

    with pytest.raises(ValueError, match="nodata"):
        export_unreal_heightmap(
            source, tmp_path / "tile.r16",
            min_elevation_m=0, max_elevation_m=1000,
        )


def test_unreal_export_requires_valid_landscape_dimensions(tmp_path: Path):
    source = tmp_path / "elevation.tif"
    _write_dem(source, np.full((34, 34), 500, dtype=np.float32))
    with pytest.raises(ValueError, match="2\\^n"):
        export_unreal_heightmap(
            source, tmp_path / "tile.r16",
            min_elevation_m=0, max_elevation_m=1000, size=34,
        )

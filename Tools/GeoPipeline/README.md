# Project Syria GeoPipeline

An offline Python prototype that converts a GeoJSON FeatureCollection into deterministic 1 km metric grid tiles.

This is the first data-preparation tool, not the game runtime and not a full-country downloader. It intentionally does not fetch map data or depend on Google services.

## Requirements

- Python 3.11+
- Dependencies: Shapely 2.x and pyproj 3.x

## Install

From this directory:

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate
python -m pip install -e ".[dev]"
```

## Run

The input must be a GeoJSON FeatureCollection. By default, its coordinates are treated as WGS84 longitude/latitude. You must explicitly choose a projected metric CRS for tiling:

```bash
syria-geo tile \
  --input ./input/test-area.geojson \
  --output ./build/test-area \
  --source-crs EPSG:4326 \
  --target-crs "<validated projected metric CRS>" \
  --tile-size-m 1000
```

The target CRS is deliberately not hard-coded yet. Syria crosses UTM zone boundaries, so the project must evaluate a country-wide coordinate strategy and quantify its distance/scale distortion before selecting one.

## Projection screening

Before choosing the project's working CRS, evaluate candidate projections against a WGS84 country-boundary GeoJSON:

```bash
syria-geo projection-check \
  --boundary ./input/syria-boundary.geojson \
  --grid-step-deg 0.1 \
  --test-distance-m 1000 \
  --output ./build/projection-report.json
```

The default candidates are Transverse Mercator, Lambert Azimuthal Equal Area and Lambert Conformal Conic, centered near Syria. Custom candidates can be supplied with repeated `--candidate NAME=CRS` arguments. The report compares projected cardinal offsets with equal-length WGS84 geodesic offsets and ranks candidates by 95th-percentile absolute scale error.

This is a screening tool, not automatic CRS approval. Use an authoritative boundary, denser sampling and independent checks before pinning the coordinate system.

## Output

```text
build/test-area/
├── manifest.json
├── x+00000_y+00000/
│   └── tile.geojson
└── ...
```

Tile geometry is clipped in projected metric space, then transformed back to WGS84 for interoperable GeoJSON. The manifest stores the projected tile bounds and CRS used for indexing.

Feature IDs are retained where supplied. Features without IDs receive a content-derived fallback ID. A source feature crossing tile boundaries appears as a clipped fragment in each intersected tile, with the same `source_feature_id`.

## Tests

```bash
python -m pytest
```

## Current limitations

- GeoJSON input only; OSM PBF ingestion is a later adapter.
- No elevation raster tiling yet.
- No Unreal Engine asset generation yet.
- No automatic choice of Syria's projected CRS.
- Lower-dimensional clipping contacts are discarded (for example, a road touching a neighbouring tile at one corner does not become a point). Point and multipoint features use deterministic floor-based tile ownership.
- No topology repair or geometry simplification; invalid input should be rejected or fixed upstream.
- This tool prepares data offline; runtime seamless streaming is a separate Unreal system.

Never process or distribute a dataset until its license and attribution requirements have been reviewed.

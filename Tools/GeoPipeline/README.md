# Project Syria GeoPipeline

A Python geospatial preparation prototype that fetches bounded OpenStreetMap test areas and converts GeoJSON FeatureCollections into deterministic 1 km metric grid tiles.

This is a data-preparation tool, not the game runtime or a full-country downloader. The optional Overpass adapter is deliberately restricted to small test areas; it does not depend on Google services.

## Requirements

- Python 3.11+
- Core dependencies: Shapely 2.x and pyproj 3.x
- Optional DEM dependencies: rasterio 1.3+ and NumPy 1.26+

## Install

From this directory:

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate
python -m pip install -e ".[dev,dem]"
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

The output tiles share the vector tiler's metric grid origin and tile naming. `--clip-bbox` optionally limits processing to a WGS84 test area; use it for small windows within large one-degree DEM source files, otherwise the tool may process every 1 km cell covered by the raster.

## Download the complete Syria OSM source extract

For real country-scale work, use Geofabrik’s public Syria PBF extract instead of repeatedly querying Overpass:

```bash
syria-geo fetch-geofabrik --output ./input/syria-latest.osm.pbf
osmium extract --strategy=smart --bbox 36.25,33.50,36.32,33.56 ./input/syria-latest.osm.pbf -o ./input/damascus.osm.pbf
osmium export ./input/damascus.osm.pbf -o ./input/damascus.geojson
```

The downloader streams the PBF to disk and records its SHA-256, HTTP metadata, retrieval time, ODbL license and attribution. Install the Osmium command-line tool separately for PBF extraction and GeoJSON export. Osmium export assembles multipolygon and boundary relations into multipolygon geometries. Geofabrik public extracts omit contributor usernames, user IDs and changeset IDs. This is the preferred path for country-scale source data; keep Overpass for small one-off queries.

## Acquire a small Copernicus DEM area

The GeoPipeline can download a small WGS84 bounding box from the public AWS mirror of Copernicus GLO-90 or GLO-30:

```bash
syria-geo fetch-copdem \
  --bbox "33.50,36.25,33.56,36.32" \
  --resolution-m 90 \
  --output ./input/copernicus-damascus
```

The downloader selects intersecting 1° × 1° COG tiles, limits a request to four tiles by default, records SHA-256 checksums, and writes a copernicus-dem-manifest.json with dataset, CRS, vertical datum, retrieval time, license and attribution. GLO-90 is the initial broad-terrain source; GLO-30 Public may have country-specific unavailable tiles. Copernicus DEM is a **Digital Surface Model**, not a bare-earth terrain model: buildings and vegetation can influence elevations. It is suitable as a broad elevation baseline, not as the final source for detailed city ground surfaces. The public AWS buckets are documented in the [AWS Open Data Registry](https://registry.opendata.aws/copernicus-dem/).

## Tile elevation rasters

Install the optional raster dependencies with `python -m pip install -e ".[dem]"`. Then reproject a georeferenced DEM into the same metric tile grid:

```bash
syria-geo tile-dem \
  --input ./input/dem.tif \
  --output ./build/damascus-elevation \
  --target-crs "<validated projected metric CRS>" \
  --tile-size-m 1000 \
  --resolution-m 30 \
  --resampling bilinear
```

The command writes one compressed, single-band GeoTIFF per non-empty tile plus `elevation-manifest.json`. Every tile has exact metric bounds and a consistent pixel grid. The requested resolution is rounded to a whole number of pixels per tile, so the recorded actual pixel size can differ slightly. The source vertical datum is preserved and recorded; this tool does not convert vertical datums or correct elevation bias. Choose a target CRS only after projection screening.

## Export a Damascus tile for Godot 4

Install the optional GLB dependencies:

```bash
python -m pip install -e ".[glb]"
```

The DEM and OSM geometries must use the **same projected CRS in metres**. OSM coordinates must be projected easting/northing values, not WGS84 longitude/latitude. The exporter uses the DEM lower-left corner as the shared local origin and writes glTF Y-up coordinates (east = +X, up = +Y, north = -Z).

```bash
python export_godot_glb.py \
  --dem ./build/damascus-elevation/x+00000_y+00000/elevation.tif \
  --osm ./build/damascus-osm/x+00000_y+00000/tile-local.geojson \
  --output ./build/damascus_tile.glb
```

The GLB contains three separate named nodes: `Ground`, `Roads`, and `Buildings`. Building heights use OSM `height` or `building:levels` tags (9 m fallback); road widths use OSM `width` where available and highway-class defaults otherwise. Road surfaces and building bases are sampled against the DEM. This is lightweight geometry, not photogrammetry; assign materials and collision shapes after importing into Godot.

## Fetch a small OSM test area

Use a small bounding box around the first Damascus prototype area. Bounds are WGS84 in **south,west,north,east** order:

```bash
syria-geo fetch-osm --bbox "33.50,36.25,33.56,36.32" --output ./input/damascus-test.geojson
```

The adapter fetches tagged OSM nodes, ways and tagged multipolygon relations from Overpass, retains OSM IDs and tags, assembles split relation-member rings and inner holes, falls back to a second public endpoint when the primary is unavailable, and writes a neighbouring `.metadata.json` with the retrieval timestamp, Overpass endpoint, query bounds, ODbL license and attribution. Closed ways use conservative area rules: explicit `area=yes` and common area tags become polygons, while `area=no` and coastlines remain lines. It has a strict 0.15-degree maximum per side to prevent accidental large-area requests. Do not repeatedly poll Overpass or use it for country-scale downloads; use a suitable regional extract provider for that stage.

**Important limitations:** only tagged `type=multipolygon` relations are assembled. Non-multipolygon relations and malformed or incomplete outer rings are excluded. Closed ways tagged as area features are emitted as polygons; other ways are lines. Review geometry and source coverage before treating the output as production data.

OpenStreetMap data is licensed under the Open Database License (ODbL) 1.0. Preserve attribution (**© OpenStreetMap contributors**) and review ODbL obligations before publishing derived databases or game data.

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

- GeoJSON tiling input; public Syria PBF acquisition is supported, with Osmium used separately for regional extraction and relation-aware GeoJSON export. A bounded Overpass adapter remains available for small test queries.
- Bounded Copernicus GLO-30/GLO-90 acquisition and DEM raster tiling are available; no vertical-datum conversion or terrain mesh generation yet.
- No Unreal Engine asset generation yet.
- No automatic choice of Syria's projected CRS.
- Lower-dimensional clipping contacts are discarded (for example, a road touching a neighbouring tile at one corner does not become a point). Point and multipoint features use deterministic floor-based tile ownership.
- No topology repair or geometry simplification; invalid input should be rejected or fixed upstream.
- This tool prepares data offline; runtime seamless streaming is a separate Unreal system.

Never process or distribute a dataset until its license and attribution requirements have been reviewed.

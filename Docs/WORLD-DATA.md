# World Data and Licensing

## Data policy

Every dataset must be legally usable in a commercial game if the project ever becomes commercial. Record its source, download date, version, CRS, license, attribution requirements and checksum. Do not commit large raw datasets or copyrighted imagery to Git.

Google Maps and Google Earth may be used for visual research subject to their terms. Do not scrape, extract, trace or redistribute Google's imagery, 3D buildings or map data, and do not use screenshots as textures or geometry sources.

## Candidate sources

### OpenStreetMap (OSM)

Potential uses:
- Road and path geometry.
- Building footprints where mapped.
- Place names, settlements and points of interest.
- Waterways and other mapped features.

OSM data is available under the Open Database License (ODbL). Attribution is required, and distribution of a Derivative Database can trigger share-alike obligations. Review the OSM Foundation's current copyright and license guidance before shipping or distributing derived data. Keep OSM-derived data clearly separated and documented.

### Copernicus elevation data

Potential use:
- Regional terrain elevation and relief.

Evaluate the appropriate Copernicus DEM product, resolution, coverage, vertical datum and license before choosing it. Elevation data is not building-level detail and will not reproduce urban surfaces by itself.

### Additional sources

For aerial imagery, cadastral/building data, historical references and local landmarks, evaluate each source individually. Use only sources with clear permission for the intended use. A source being viewable online does not mean it can be copied into a game.

## Import pipeline

1. Download a small test-area extract from an approved source.
2. Store the original file outside Git or in a properly configured large-file/data store.
3. Write a manifest with source, license, date, CRS, bounds, version and checksum.
4. Validate geometry, attributes and coordinate reference systems.
5. Convert to the documented project working CRS.
6. Clip to deterministic tile boundaries while preserving stable feature IDs.
7. Generate engine-ready intermediate assets.
8. Keep provenance metadata alongside every generated tile.

## Required manifest fields

- dataset_id
- source_name
- source_url
- downloaded_at
- source_version
- license
- attribution
- source_crs
- vertical_datum (when applicable)
- bounds
- checksum
- processing_version

## First data experiment

Use one compact area around Damascus, not a full-country download. The prototype should include terrain elevation, a small road network, building footprints and place labels where licensed data is available. Verify the resulting scale and geometry before expanding.

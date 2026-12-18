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

### Natural Earth country boundary

Use the Natural Earth 1:10m Admin 0 countries layer as an initial, low-detail country-outline reference and for projection screening only. Natural Earth places its data in the public domain. It is not a cadastral or survey-grade boundary and must not be treated as the final authoritative definition of Syria's border. Record the exact release and boundary interpretation used in each test.

Source: https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/

### Copernicus elevation data

Potential use:
- Regional terrain elevation and relief.

The Copernicus Data Space documentation describes GLO-90 as globally available with a free license. It also specifies the attribution notice required when communicating or distributing the data. GLO-30 access through the Copernicus Data Space DEM service is restricted to authorized user categories, so do not build the project plan around unrestricted GLO-30 access.

For the first public-data experiment, evaluate GLO-90 coverage, resolution, vertical datum and actual tile quality around Damascus. Keep the required attribution with the processed terrain. Elevation data is not building-level detail and will not reproduce urban surfaces by itself.

Source and licensing: https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM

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

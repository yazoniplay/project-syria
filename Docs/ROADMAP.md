# Roadmap

The roadmap is milestone-based. Do not expand geographic coverage until the current milestone passes its acceptance tests.

## Phase 0 — Foundations (current)

- [x] Define 1:1 full-country vision and PC/mobile target.
- [x] Define initial chunk-streaming requirements.
- [x] Establish data licensing and provenance rules.
- [ ] Choose and pin Unreal Engine version.
- [ ] Choose the working CRS and vertical datum.
- [x] Add an initial offline GeoJSON-to-metric-tile preparation tool and automated tests.
- [x] Add a projection-distortion screening command with candidate CRS comparisons.
- [x] Add bounded Copernicus GLO-30/GLO-90 acquisition with SHA-256 and license manifests.
- [x] Add public Geofabrik Syria PBF acquisition with streaming download and provenance.
- [x] Add OSM multipolygon assembly and inner-ring tests.

**Exit criteria:** documented engine/tool versions, coordinate strategy and a repeatable small-area import.

## Phase 1 — Geographic proof of concept

- [ ] Select a small test area around Damascus.
- [x] Acquire a real Copernicus GLO-90 tile for the Damascus test area (raster metadata inspected; terrain accuracy validation remains outstanding).
- [ ] Complete the live Geofabrik Syria PBF → Damascus extract → GeoJSON → 1 km tile smoke test (GitHub Actions workflow is running).
- [ ] Validate OSM coverage and geometry in the selected test area.
- [ ] Import OSM roads, buildings and place data into the same selected metric CRS.
- [x] Implement deterministic metric DEM raster tiling (actual projected Damascus terrain tiles remain outstanding).
- [ ] Convert coordinates to metric game space.
- [ ] Generate a terrain tile and neighbouring tiles.
- [ ] Verify real-world distances and elevations.
- [ ] Document source attribution and dataset manifests.

**Exit criteria:** a measured, correctly located test area with no unexplained scale or coordinate errors.

## Phase 2 — Seamless streaming prototype

- [ ] Implement deterministic tile IDs and manifests.
- [ ] Load and unload prepared tiles asynchronously.
- [ ] Add predictive loading based on player velocity.
- [ ] Add terrain and building LOD tiers.
- [ ] Validate terrain edges, roads and building assignment.
- [ ] Profile memory, I/O and frame times on PC and a physical phone.

**Exit criteria:** cross a multi-tile test area in every direction without visible seams or blocking loads.

## Phase 3 — Syria geographic coverage

- [ ] Establish the national boundary dataset and its provenance.
- [ ] Process terrain and base geography for the full territory.
- [ ] Process the road network and settlements.
- [ ] Generate coverage reports for missing or low-confidence data.
- [ ] Verify major intercity routes and geographic distances.

**Exit criteria:** full-country geographic coverage with documented data gaps and validation results.

## Phase 4 — Detailed environments

- [ ] Build a detailed Damascus test district.
- [ ] Create reusable regional architecture kits.
- [ ] Add landmarks and authored assets.
- [ ] Add vegetation, street furniture and environmental variation.
- [ ] Expand city detail incrementally.

**Exit criteria:** a representative detailed district that meets the visual and performance targets.

## Phase 5 — Exploration and release readiness

- [ ] Walking and vehicle traversal.
- [ ] Day/night and weather systems.
- [ ] PC and mobile controls and settings.
- [ ] Accessibility, save data and stability.
- [ ] Device compatibility and performance testing.
- [ ] Final review of data licenses, attributions and third-party assets.

## Scope rule

The country-scale geography is the foundation. Detailed city art and gameplay must not compromise the 1:1 coordinate system or the ability to stream the complete world.

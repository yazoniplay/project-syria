# Roadmap

The roadmap is milestone-based. Do not expand geographic coverage until the current milestone passes its acceptance tests.

## Phase 0 — Foundations

- [x] Define 1:1 full-country vision and PC/mobile target.
- [x] Define initial chunk-streaming requirements.
- [x] Establish data licensing and provenance rules.
- [x] Bootstrap a content-only Unreal Engine 5.6 project descriptor.
- [ ] Choose the working CRS and vertical datum for country-wide processing.
- [x] Add an offline GeoJSON-to-metric-tile preparation tool and automated tests.
- [x] Add projection-distortion screening with candidate CRS comparisons.
- [x] Add bounded Copernicus GLO-30/GLO-90 acquisition with SHA-256 and license manifests.
- [x] Add public Geofabrik Syria PBF acquisition with streaming download and provenance.
- [x] Add OSM multipolygon assembly and inner-ring tests.

**Exit criteria:** documented engine/tool versions, coordinate strategy and a repeatable small-area import.

## Phase 1 — Geographic proof of concept

- [x] Select a small test area around Damascus.
- [x] Acquire a real Copernicus GLO-90 tile for the Damascus test area (metadata inspected; terrain accuracy validation remains outstanding).
- [x] Complete the live Geofabrik Syria PBF → Damascus extract → GeoJSON → 1 km vector-tile smoke test (32,507 OSM features; 172 tiles).
- [ ] Validate OSM coverage and geometry in the selected test area.
- [x] Project OSM roads, buildings and place data into the local metric tile grid.
- [x] Implement deterministic metric DEM raster tiling (64 elevation tiles generated; elevation validation remains outstanding).
- [x] Add Unreal-compatible R16 heightmap export with shared vertical-range metadata and nodata rejection.
- [x] Build a first-tile Unreal import package with terrain, local-metre roads and buildings.
- [ ] Import the terrain tile into Unreal Editor and verify its dimensions, scale and vertical placement.
- [ ] Convert coordinates to metric game space in Unreal.
- [x] Generate first-pass road surfaces and extruded building meshes offline as Unreal-importable OBJ assets.\n- [ ] Import generated meshes in Unreal and validate orientation, terrain contact and materials.
- [ ] Import neighbouring terrain tiles and verify real-world distances, elevations, orientation and tile edges in-engine.
- [x] Preserve source attribution and dataset provenance in acquisition manifests.

**Exit criteria:** a measured, correctly located test area with no unexplained scale or coordinate errors.

## Phase 2 — Seamless streaming prototype

- [ ] Implement deterministic tile IDs and manifests in the runtime.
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

Country-scale geography is the foundation. Detailed city art and gameplay must not compromise the 1:1 coordinate system or the ability to stream the complete world.

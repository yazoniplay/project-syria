# Project Syrias

A realistic, 1:1-scale, free-exploration recreation of Syria for PC and mobile.

The goal is a continuous open world built from properly licensed geographic data: real terrain, roads, settlements and landmarks, with detailed 3D environments streamed around the player.

## Vision

- Recreate the geography of all Syrian territory at real-world scale.
- Preserve real distances and geographic positions between places.
- Support free exploration on PC and mobile from one shared world-data pipeline.
- Stream the world in small cells so loading is effectively invisible during normal movement.
- Build detailed cities progressively; the first detailed-city target is Damascus.
- Use Google Maps/Earth only as visual reference where permitted. Do not scrape, extract, trace or redistribute Google's imagery, 3D buildings or map data.

## Planned technology

- **Engine:** Unreal Engine 5 target; exact version will be pinned when the project is bootstrapped.
- **World data:** OpenStreetMap and appropriately licensed elevation datasets, with source and license metadata retained.
- **World layout:** georeferenced coordinates converted into a stable local game coordinate system.
- **Streaming:** offline-prepared geographic tiles, runtime streaming, distance-based detail and predictive loading.
- **Platforms:** Windows PC first for development and profiling; Android/iOS support is a design requirement and will be validated early.

## Repository map

- `Docs/ARCHITECTURE.md` — system boundaries and coordinate strategy.
- `Docs/CHUNK-STREAMING.md` — tile layout and seamless streaming requirements.
- `Docs/WORLD-DATA.md` — data sources, licensing and import pipeline.
- `Docs/UNREAL-IMPORT.md` — exporting projected terrain as Unreal Landscape heightmaps.\n- `Docs/UNREAL-MESHES.md` — generating road and building OBJ static meshes for Unreal.
- `Docs/UNREAL-BOOTSTRAP.md` — opening the starter Unreal project and importing the first Damascus tile.
- `ProjectSyria.uproject` — Unreal Engine 5.6 content-only starter project.
- `Docs/ROADMAP.md` — milestones and acceptance criteria.
- `Tools/GeoPipeline/` — Python tools for acquiring, validating and preparing geographic data.

## Current status

**Phase 1 — geographic proof of concept in progress.** The repository now includes a content-only Unreal Engine 5.6 starter project and a downloadable first-tile import package.

The live Damascus data smoke test has successfully downloaded a Copernicus GLO-90 elevation tile, extracted 32,507 OpenStreetMap features from the public Syria extract, and generated 172 deterministic 1 km vector tiles. The generated source data and manifests are stored in a GitHub Actions artifact.

The GeoPipeline now also has an Unreal Landscape R16 heightmap exporter. It resamples projected elevation tiles to valid (2^n+1) sample dimensions, requires a shared regional elevation range to avoid tile-to-tile vertical steps, and rejects unresolved nodata. Automated tests are running in GitHub Actions.

The first import package contains a 33×33 R16 terrain tile plus local-metre GeoJSON for 287 roads and 2,759 building-tagged features. The Unreal Editor has not been run here, so landscape import, visual alignment and road/building rendering are still unverified. There is no playable game yet.

## Non-goals for the first prototype

- No missions, combat, economy or multiplayer.
- No attempt to model every interior.
- No runtime procedural generation of the entire country.
- No use of unlicensed map imagery or ripped game assets.

## Development principles

1. Correct geography before visual polish.
2. Keep source data, generated data and engine assets separate.
3. Every imported dataset must have recorded provenance and license terms.
4. Never load the entire country into memory at once.
5. Profile on actual target hardware; mobile performance is a core constraint, not a later port.

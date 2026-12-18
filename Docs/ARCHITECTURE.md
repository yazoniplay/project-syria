# Architecture

## Target

Unreal Engine 5 is the intended game engine. The first implementation should be a Windows development build, but all world-data formats and runtime systems must be designed with Android and iOS constraints in mind. Pin the exact Unreal version when the project is created and record it here.

## System layers

1. **Source data** — licensed elevation, roads, buildings, water, boundaries and place names. Keep original downloads immutable and record source URL, date, license and checksum.
2. **Geospatial processing** — validate, clip and reproject source data; repair invalid geometry; split it into deterministic geographic tiles.
3. **World build** — convert tiles into engine-ready terrain meshes, textures, road splines, building instances and metadata. This is an offline build step, not a process that runs for the whole country on a player's device.
4. **Runtime world** — determine which cells are needed, load prepared assets asynchronously, select detail levels and unload distant cells safely.
5. **Presentation/gameplay** — player movement, camera, vehicles, weather, lighting and interaction. These systems must not own or modify the authoritative geographic data.

## Coordinate strategy

- Preserve source coordinates and their coordinate reference system (CRS) in the data pipeline.
- Do not treat latitude/longitude degrees as metres.
- Syria spans more than one UTM zone. Do not blindly use a single UTM zone for the entire country.
- Select and document a suitable projected working CRS or a geocentric-to-local strategy after measuring distortion across the country.
- Use a stable project origin and double-precision coordinates in preprocessing. Convert to Unreal world coordinates relative to the origin for runtime.
- Keep the geographic transform reversible so any in-game position can be mapped back to latitude/longitude.

## Important boundaries

- Terrain tiles, road networks, building clusters and points of interest are separate data layers. Their streaming and detail budgets can differ.
- Geographic source data is not the same thing as final game art. Important buildings will need authored or commissioned models and review.
- A 1 km tile is an initial engineering target, not a promise that every system must use identical tile dimensions.
- Mobile and PC share the same world definition and asset identity, but may use different cooked asset variants, view distances and budgets.

## First technical proof

Build a small area around Damascus from licensed data. Verify scale against known coordinates and distances, then test adjacent tiles for matching terrain edges, continuous roads and correct geographic placement before expanding coverage.

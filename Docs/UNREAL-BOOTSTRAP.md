# Unreal Engine bootstrap

## Project

- Project descriptor: `ProjectSyria.uproject`
- Engine association: Unreal Engine 5.6
- Project type: content-only starter (no C++ game module yet)
- Enabled editor plugins: Python Script Plugin and Editor Scripting Utilities
- Initial map: engine default Entry map; no authored game world is included yet.

Open `ProjectSyria.uproject` with Unreal Engine 5.6. If that exact version is not installed, install/open the project with a compatible UE 5.x version and update the descriptor's EngineAssociation only after confirming the import workflow in that version.

## First terrain import

Download and extract the generated `project-syria-damascus-unreal-import.zip` package from the project conversation's artifact link.

The package selects the most feature-dense tile with both elevation and vector coverage:
`x+00248_y+03712`, EPSG:32637.

1. Open the project and create or open a level.
2. Switch to **Landscape** mode.
3. Choose **Import from File** and select `Terrain/x+00248_y+03712/heightmap.r16`.
4. Use the import settings below. The JSON sidecar beside the R16 contains the same values.
   - Heightmap resolution: 33 × 33
   - X scale: 3125 cm
   - Y scale: 3125 cm
   - Z scale: 95.703125
   - Actor location: X=0 cm, Y=0 cm, Z=90500 cm
5. Import and inspect the terrain from above and at ground level.

This is a coarse 1 km proof tile. Its 33 samples span 32 intervals, so each Landscape quad represents 31.25 m. Copernicus GLO-90 also has roughly 90 m source spacing; resampling does not create new terrain detail. Do not treat this as final city terrain.

## Roads and buildings

The package includes three local-metre GeoJSON files for the same tile:

- `Vectors/x+00248_y+03712/roads.geojson`
- `Vectors/x+00248_y+03712/buildings.geojson`
- `Vectors/x+00248_y+03712/other.geojson`

All coordinates are projected into EPSG:32637 and shifted so the selected tile's southwest corner is local (0, 0), in metres. The selected tile contains 287 road-tagged features and 2,759 building-tagged features. These are geometry/data layers, not rendered Unreal actors yet. The next engine task is to turn road lines into spline meshes and building footprints into instanced/procedural meshes, while preserving the original geometry and OSM tags.

## Coordinate and seam rules

- The first tile is imported at the local origin for a controlled proof.
- Do not place adjacent tiles until the Landscape Y orientation and shared edge samples have been checked in-engine.
- For multi-tile placement, use one fixed projected world origin and convert metres to centimetres exactly once.
- Keep one shared elevation min/max range across all tiles. Never normalize each tile independently.
- Copernicus GLO-90 is a surface model, not bare-earth survey terrain.
- OpenStreetMap data is licensed under ODbL 1.0; retain attribution: © OpenStreetMap contributors.

## Current limitation

The repository now has a starter Unreal project descriptor and a real tile import package, but Unreal Editor has not been run in this environment. Therefore the landscape import, visual alignment, roads/buildings rendering, and packaged game remain unverified.

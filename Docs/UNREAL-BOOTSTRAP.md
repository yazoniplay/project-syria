# Unreal Engine bootstrap

## Project

- Project descriptor: `ProjectSyria.uproject`
- Engine association: Unreal Engine 5.6
- Project type: content-only starter (no C++ game module yet)
- Enabled editor plugins: Python Script Plugin and Editor Scripting Utilities
- Initial map: engine default Entry map; no authored game world is included yet.

Open `ProjectSyria.uproject` with Unreal Engine 5.6. If that exact version is not installed, use a compatible UE 5.x version only after checking the import and Android toolchain requirements for that version.

## First terrain import

Download and extract `project-syria-damascus-unreal-import.zip`.

The package selects tile `x+00248_y+03712`, EPSG:32637, with 1 km x 1 km bounds.

1. Open the project and create a level (File → New Level → Basic is fine).
2. Switch to **Landscape** mode → **Import from File**.
3. Select `Terrain/x+00248_y+03712/heightmap.r16`.
4. Use the sidecar `heightmap.r16.json` and set:
   - Heightmap resolution: 33 × 33
   - X scale: 3125 cm
   - Y scale: 3125 cm
   - Z scale: 95.703125
   - Landscape actor location: X=0 cm, Y=0 cm, Z=90500 cm
5. Import and inspect the terrain from above and at ground level.

This is a coarse 1 km proof tile. Its 33 samples span 32 intervals, so each Landscape quad represents 31.25 m. Copernicus GLO-90 has roughly 90 m source spacing; resampling does not create new terrain detail.

## Import roads and buildings

Download and extract `project-syria-damascus-unreal-meshes.zip`. It contains `roads.obj`, `buildings.obj` and `mesh-manifest.json` in its `Meshes/` directory, alongside the source tile package.

1. In the Content Browser, create `Content/ProjectSyria/Damascus`.
2. Click **Import** and select `roads.obj` and `buildings.obj`.
3. Import each as a Static Mesh. Keep import scale at 1.0; do not combine meshes or generate collision for this first visual check.
4. Drag both Static Mesh assets into the level.
5. Set each mesh actor location to X=0, Y=0, Z=90500 cm (the same Landscape actor location). Leave rotation at 0 and scale at 1.
6. Assign simple temporary materials if desired. The OBJ files refer to material names but do not include finished textures.
7. Inspect road coverage, building walls/roofs, terrain contact and axis orientation.

The OBJ vertices use centimetres, X=east, Y=north, Z=up. Their Z values are offsets relative to the Landscape actor Z. Their ground heights are bilinearly sampled from the same 33×33 R16 heightmap.

### First-pass geometry limitations

- Road widths are estimated from OSM highway class unless a width tag exists.
- Building heights use OSM height/levels tags where available; otherwise a 9 m fallback is used.
- Building meshes are simple extrusions, not detailed architecture.
- The 33×33 elevation grid is too coarse for accurate street-level terrain. This is a pipeline proof, not final Damascus quality.
- Validate the Landscape orientation before adding neighbouring tiles.

## Mobile testing on Android

The project is not yet a playable mobile game: it currently has no authored player controller, touch controls, gameplay map or mobile-ready streaming system. Do not expect an installable test build until those pieces exist.

Once a playable test map exists:

1. Install the Android components supported by the exact Unreal version. For UE 5.6, check Epic's Android Development Requirements; the documented toolchain lists Android Studio Koala 2024.1.2, SDK 34 and NDK r27c.
2. In Unreal, open **Platforms → Android → SDK Management** and confirm the SDK is detected. Accept the Android SDK licenses.
3. Enable Android support in the project settings and choose a mobile renderer/quality profile. Start with **Scalable** settings and a small view distance.
4. On the Pixel 9a, enable Developer options by tapping **Build number** seven times in Android Settings → About phone. Then enable **USB debugging** under Developer options.
5. Connect the phone to the PC with a data-capable USB cable and approve the debugging prompt.
6. In Unreal, choose **Platforms → Android → Package Project** (or launch to the connected device if the installed toolchain exposes it). Build an APK for local testing.
7. Install the APK on the phone and test frame rate, heat, memory use, touch controls and loading while moving across tile boundaries.

UE 5.6's Android toolchain requirements are version-specific. Do not copy SDK/NDK versions from a newer Unreal release without checking compatibility. Local APK testing is separate from Google Play publishing requirements.

For the first phone test, use one small tile, low scalability, no Nanite, no Lumen, simple materials, and limited draw distance. Increase quality only after the device stays stable during a sustained test.

## Coordinate and seam rules

- The first tile is imported at the local origin for a controlled proof.
- Do not place adjacent tiles until Landscape Y orientation and shared edge samples have been checked in-engine.
- For multi-tile placement, use one fixed projected world origin and convert metres to centimetres exactly once.
- Keep one shared elevation min/max range across all tiles. Never normalize each tile independently.
- Copernicus GLO-90 is a surface model, not bare-earth survey terrain.
- OpenStreetMap data is licensed under ODbL 1.0; retain attribution: © OpenStreetMap contributors.

## Current limitation

The starter project, terrain package and first-pass road/building meshes are prepared, but Unreal Editor has not been run in this environment. Landscape import, mesh alignment, a playable character, runtime streaming and Android packaging are not yet verified.

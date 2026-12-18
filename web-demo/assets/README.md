# Umayyad Square environment assets

The mobile browser scene now uses external, openly licensed environment assets and downloads compact PBR maps during the GitHub Pages build.

## Models

| Asset | Purpose | License | Source |
|---|---|---|---|
| Plane tree, olive tree, mature Italian cypress | Damascus street and park vegetation | CC0 1.0 | [Tevy model library](https://tevy.dev/models/plane-tree), [olive tree](https://tevy.dev/models/olive-tree), [cypress](https://tevy.dev/models/italian-cypress-mature) |
| Street planter | Weathered concrete planter with boxwood shrubs, placed around the square island | CC0 1.0 | [Grab3D Street Planter](https://grab3d.com/models/city/street-planter/) |

The planter is loaded as a GLB and instanced around the mapped square island. If its CDN is unavailable, the page continues without planters rather than blocking the map.

## PBR surfaces

| Material | Use | License | Source |
|---|---|---|---|
| Asphalt 033, 1K JPG | Road surface | CC0 1.0 | [ambientCG](https://ambientcg.com/view?id=Asphalt033) |
| Paving Stones 152, 1K JPG | Square paving and sidewalks | CC0 1.0 | [ambientCG](https://ambientcg.com/view?id=PavingStones152) |

The Pages workflow downloads the 1K JPG archives, extracts color, OpenGL normal and roughness maps, and places them under `web-demo/assets/materials/` in the published artifact. The browser uses those maps when present and retains the previous procedural surface as a fallback if a download or texture request fails.

## Performance notes

- GLB models are rendered with `THREE.InstancedMesh` where copies share geometry and materials.
- PBR textures are limited to 1K for the mobile browser preview.
- Optional asset failures are non-fatal; the map itself must still load.
- These are environment set-dressing assets, not photogrammetric scans of Umayyad Square. Real map geometry continues to come from OpenStreetMap.

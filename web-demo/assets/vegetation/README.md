# Damascus vegetation assets

The Umayyad Square browser scene uses three pinned CC0 glTF assets from Tevy. It loads the detailed LOD1 variants for mobile performance and shares geometry/materials through `THREE.InstancedMesh` rather than creating one draw call per tree.

| Asset | Scene use | Runtime model | LOD1 detail |
|---|---|---|---:|
| [Plane Tree](https://tevy.dev/models/plane-tree) | Main broad-canopy Damascus street/park tree | https://tevy.dev/models/plane-tree/v1/lod1.glb | 20,272 triangles · 1.6 MB |
| [Olive Tree](https://tevy.dev/models/olive-tree) | Mediterranean garden variation | https://tevy.dev/models/olive-tree/v1/lod1.glb | 7,396 triangles · 1.2 MB |
| [Mature Italian Cypress](https://tevy.dev/models/italian-cypress-mature) | Narrow vertical accent tree | https://tevy.dev/models/italian-cypress-mature/v1/lod1.glb | 14,388 triangles · 1.2 MB |

All three assets are listed as **CC0 1.0** by their publisher. The URLs are version-pinned (`v1`) so an upstream update cannot silently change the scene. The app loads them from the publisher's CDN at runtime; they are not yet mirrored into this repository, so first-time loading requires network access to `tevy.dev`.

## Rendering approach

- 64% plane trees, 23% olive trees, 13% cypress trees, deterministically assigned so the same map produces the same planting.
- Per-tree scale and rotation variation.
- Instanced rendering per source mesh/material to keep draw calls manageable on mobile.
- Tree locations come from mapped `natural=tree` points and park/garden polygons; no random trees are scattered over roads or building footprints.

Asset metadata and licensing: see the linked publisher pages. This is a browser-demo asset integration, not a claim that the full city has photogrammetric vegetation coverage.

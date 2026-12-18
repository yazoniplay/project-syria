# Unreal road and building mesh preparation

The first Damascus tile can now be converted offline into two Unreal-importable
Wavefront OBJ static meshes. This is a preparation step; Unreal Editor must
still import and visually validate the assets.

## Build the meshes

From the repository root:

```bash
python Tools/GeoPipeline/scripts/build_unreal_meshes.py path/to/damascus-unreal-import
```

The package directory must contain `package-manifest.json`, the R16 terrain
heightmap and the local-metre road/building GeoJSON files. The script writes:

- `Meshes/roads.obj` — road surfaces generated from OSM road centre-lines.
- `Meshes/buildings.obj` — extruded building footprints with flat roofs.
- `Meshes/mesh-manifest.json` — counts, units, coordinate convention and limitations.

The OBJ files use centimetres, with X=east, Y=north and Z=up. Import at scale
1.0. Place both static-mesh actors at the Landscape actor location recorded in
the mesh manifest. The mesh Z values are offsets relative to that actor Z;
their ground elevations are bilinearly sampled from the same R16 heightmap.

Road widths are estimated by OSM highway class unless a width tag is present.
Building heights use OSM height/levels tags where available and a 9 m fallback
otherwise. This is intentionally a first visual proof, not a claim of survey
accuracy. The source terrain has only 33x33 samples over 1 km, so roads and
building bases can only follow that coarse surface.

## Unreal Editor validation still required

1. Import the R16 as a Landscape using its sidecar scale values.
2. Import `roads.obj` and `buildings.obj` as Static Mesh assets at scale 1.
3. Place both mesh actors at the Landscape actor location.
4. Check X/Y orientation, terrain contact, building roof normals and road coverage.
5. Assign project materials and inspect the tile from street level.

The generated OBJ files do not contain textures or final materials. Do not mark
the tile complete until the in-editor checks pass.

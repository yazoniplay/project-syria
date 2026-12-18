# Unreal Engine heightmap export

The GeoPipeline can export one projected elevation tile as a raw little-endian
16-bit (\`.r16\`) heightmap for Unreal Engine Landscape import.

## Example

Choose one elevation range for the whole region, then reuse it for every tile.
The limits below are illustrative and must be replaced with a measured range
from the actual regional DEM data.

\`\`\`bash
syria-geo export-unreal-heightmap \\
  --input data/damascus-test/elevation-tiles/x+000000_y+000000/elevation.tif \\
  --output data/damascus-test/unreal/x+000000_y+000000.r16 \\
  --min-elevation-m 0 \\
  --max-elevation-m 1500 \\
  --size 33
\`\`\`

The command writes a \`.r16\` file and a matching \`.r16.json\` sidecar. The
sidecar records projected bounds, CRS, sample spacing, elevation range,
and suggested Landscape Z scale and actor Z location.

## Important constraints

- Use the same \`--min-elevation-m\` and \`--max-elevation-m\` for every tile in a
  region. Per-tile normalization causes vertical steps at tile boundaries.
- The output grid must be \`2^n + 1\` samples per side (33, 65, 129, etc.).
  The default is 33 samples for a 1 km prototype tile.
- Input must be a projected metric GeoTIFF.
- Export fails if nodata remains after resampling or if elevations fall outside
  the chosen shared range. It never silently invents terrain.
- Suggested Unreal Landscape Z scale:
  \`(max_elevation_m - min_elevation_m) * 100 / 512\`. Set the Landscape actor's
  Z location to the midpoint of the chosen elevation range, in centimetres
  (the sidecar stores the midpoint in metres; multiply by 100).
- Validate imported Landscape orientation, bounds, and measured heights
  in-engine before treating it as geographically accurate.

This is an interchange step, not a complete world importer. Roads, buildings,
materials, collision, and runtime tile streaming still need their own engine
adapter. Copernicus GLO-90 is a surface model, not bare-earth survey terrain.

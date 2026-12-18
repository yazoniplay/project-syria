# Chunk Streaming

## Goal

The player should experience one continuous country. Chunk boundaries must never appear as visible grid lines, terrain gaps, road breaks or sudden building pop-ins during normal movement.

## Initial tile target

- **Terrain tile:** 1 km × 1 km in the chosen metric working coordinate system.
- **Tile identity:** deterministic integer grid coordinates plus dataset/build version.
- **Coverage:** tiles are prepared offline; the game streams prepared assets. Do not generate the full country procedurally at runtime.
- **Independent layers:** terrain, roads, buildings, vegetation and points of interest can have different load radii and detail levels.

Tile size and load radii must be benchmarked and adjusted for real content density. Dense urban tiles may need smaller building sub-cells even when terrain remains 1 km.

## Runtime lifecycle

1. Track the player's world position and velocity.
2. Calculate required cells around the player and predict cells along the movement direction.
3. Request missing assets asynchronously, prioritising the nearest and forward cells.
4. Keep currently visible cells resident until replacements are ready.
5. Activate a completed cell only after its dependencies are available.
6. Apply matching LODs and boundary data before activation.
7. Retire distant cells only when no player, camera or gameplay system still references them.

## Seam prevention

- Adjacent terrain tiles must use the same source elevation samples along shared borders.
- Use consistent vertex spacing, coordinate transforms and height quantisation.
- Where mesh edges cannot share vertices, use skirts or a validated edge-stitching method to hide cracks.
- Roads must be clipped and indexed with stable IDs so a road crossing a tile boundary joins exactly.
- Building footprints must be assigned deterministically; do not duplicate or omit buildings at tile edges.
- Vegetation and other procedural placements must use stable world-coordinate seeds, not per-tile random seeds.
- Test tile edges under different LOD combinations, not only when both neighbours use maximum detail.

## Detail tiers

- **Near:** full terrain detail and high-quality building/road assets.
- **Mid:** simplified meshes, reduced material complexity and instanced props.
- **Far:** low-cost terrain and aggregated building representations.
- **Unloaded:** no render or simulation cost, while lightweight geographic metadata may remain indexed.

Transitions should use asynchronous preparation, distance hysteresis and compatible LODs. Avoid swapping a visible cell to an empty state while the next cell loads.

## Mobile constraints

- Use stricter resident-memory, texture, draw-call and background-I/O budgets.
- Reduce detail and view distance before reducing geographic accuracy.
- Avoid expensive collision on distant geometry; only nearby relevant objects need detailed collision.
- Test thermal throttling and sustained frame times on physical devices.
- Never assume PC World Partition defaults are automatically suitable for mobile. Validate the chosen Unreal runtime strategy on target devices.

## Acceptance tests

- Drive and walk across every edge of a small test grid without visible cracks or road discontinuities.
- Cross boundaries at different speeds and directions without a blocking load.
- Reverse direction immediately and confirm recently used cells are reused rather than reloaded unnecessarily.
- Repeat with dense urban content and with the mobile quality profile.

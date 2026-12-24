// Lane helpers shared by traffic and pedestrians.
// A lane is a polyline resampled at a fixed step so an agent only needs its
// distance along the lane to find a position and heading in O(1).

export const LANE_STEP = 2;

// Offset a polyline sideways. Positive = to the right of travel (x east, z south).
export function offsetPolyline(points, offset) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    return { x: p.x - dz / l * offset, z: p.z + dx / l * offset };
  });
}

export function buildLane(points, { closed = false, step = LANE_STEP, minLength = 6 } = {}) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  const total = cum[cum.length - 1];
  if (total < minLength) return null;
  const n = Math.max(2, Math.ceil(total / Math.max(.2, step)) + 1);
  const xz = new Float32Array(n * 2);
  let j = 1;
  for (let i = 0; i < n; i++) {
    const d = Math.min(total, i * total / (n - 1));
    while (j < cum.length - 1 && cum[j] < d) j++;
    const a = points[j - 1], b = points[j], seg = cum[j] - cum[j - 1] || 1;
    const t = (d - cum[j - 1]) / seg;
    xz[i * 2] = a.x + (b.x - a.x) * t;
    xz[i * 2 + 1] = a.z + (b.z - a.z) * t;
  }
  return { xz, n, total, step: total / (n - 1), closed };
}

const out = { x: 0, z: 0, dx: 1, dz: 0 };
// Position + unit heading at distance s along the lane (shared result object).
export function sampleLane(lane, s) {
  const f = s / lane.step;
  let i = Math.floor(f);
  if (i >= lane.n - 1) i = lane.n - 2;
  if (i < 0) i = 0;
  const t = Math.min(1, Math.max(0, f - i));
  const x0 = lane.xz[i * 2], z0 = lane.xz[i * 2 + 1], x1 = lane.xz[i * 2 + 2], z1 = lane.xz[i * 2 + 3];
  out.x = x0 + (x1 - x0) * t; out.z = z0 + (z1 - z0) * t;
  const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1;
  out.dx = dx / l; out.dz = dz / l;
  return out;
}

export function circleLane(cx, cz, radius, clockwiseOnMap) {
  const pts = [];
  const steps = Math.max(24, Math.round(radius * 1.6));
  for (let i = 0; i <= steps; i++) {
    // Map angle increases counter-clockwise with north up; north is -z here.
    const a = (clockwiseOnMap ? -1 : 1) * i / steps * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * radius, z: cz - Math.sin(a) * radius });
  }
  return buildLane(pts, { closed: true });
}

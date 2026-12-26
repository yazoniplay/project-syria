// Real terrain for the demo tile.
//
// data/terrain.bin is an elevation grid cut from public Terrarium tiles (zoom 12, ~32 m per pixel) by the
// "Fetch Damascus terrain" workflow. It is a surface model, so rooftops and tree canopy leave small bumps in it.
// To get ground that a road or a car can sit on, the grid is resampled onto a local 10 m lattice in the game's
// own metres and smoothed (Gaussian, sigma 50 m). Heights are relative to the origin so the middle of
// Umayyad Square stays at y = 0 and everything already placed at that level keeps its meaning.
//
// Beyond TAPER_START metres the relief fades to zero by TAPER_END so the mapped tile meets the flat far
// horizon without a visible step at its edge.

const ORIGIN = { lat: 33.51380, lon: 36.27658 };
const CELL = 10, HALF = 1600, N = HALF * 2 / CELL + 1;
const SIGMA_CELLS = 5;
const TAPER_START = 380, TAPER_END = 560;

const flat = { heightAt: () => 0, loaded: false, stats: null };

function gaussianBlur(src, w, h, sigma) {
  const r = Math.ceil(sigma * 3), k = new Float32Array(r * 2 + 1);
  let sum = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); sum += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let i = -r; i <= r; i++) a += src[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + r];
    tmp[y * w + x] = a;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0;
    for (let i = -r; i <= r; i++) a += tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x] * k[i + r];
    out[y * w + x] = a;
  }
  return out;
}

export async function loadTerrain(baseUrl = new URL('../data/', import.meta.url)) {
  try {
    const [metaRes, binRes] = await Promise.all([fetch(new URL('terrain.json', baseUrl)), fetch(new URL('terrain.bin', baseUrl))]);
    if (!metaRes.ok || !binRes.ok) throw new Error('terrain data not found');
    const meta = await metaRes.json();
    const raw = new Uint16Array(await binRes.arrayBuffer());
    const { width: W, height: H, tileX0, tileY0, zoom } = meta;
    if (raw.length !== W * H) throw new Error('terrain grid size mismatch');
    const tiles = 2 ** zoom, cosLat = Math.cos(ORIGIN.lat * Math.PI / 180);
    const metres = i => raw[i] / 10 - 200;
    // bilinear sample of the source grid at a lat/lon
    const sourceAt = (lat, lon) => {
      const tx = (lon + 180) / 360 * tiles;
      const ty = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * tiles;
      const px = (tx - tileX0) * 256, py = (ty - tileY0) * 256;
      const x0 = Math.max(0, Math.min(W - 2, Math.floor(px))), y0 = Math.max(0, Math.min(H - 2, Math.floor(py)));
      const fx = Math.max(0, Math.min(1, px - x0)), fy = Math.max(0, Math.min(1, py - y0));
      const a = metres(y0 * W + x0), b = metres(y0 * W + x0 + 1), c = metres((y0 + 1) * W + x0), d = metres((y0 + 1) * W + x0 + 1);
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    };
    const grid = new Float32Array(N * N);
    for (let j = 0; j < N; j++) {
      const z = -HALF + j * CELL, lat = ORIGIN.lat - z / 111320;
      for (let i = 0; i < N; i++) {
        const x = -HALF + i * CELL, lon = ORIGIN.lon + x / (111320 * cosLat);
        grid[j * N + i] = sourceAt(lat, lon);
      }
    }
    const smooth = gaussianBlur(grid, N, N, SIGMA_CELLS);
    const centre = smooth[(N >> 1) * N + (N >> 1)];
    for (let i = 0; i < smooth.length; i++) smooth[i] -= centre;
    // Catmull-Rom bicubic: the surface is C1 continuous, so two meshes triangulated differently (a road ribbon and
    // the ground under it) still agree to a few millimetres and keep their layering.
    const cr = (p0, p1, p2, p3, t) => p1 + .5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    const at = (i, j) => smooth[Math.max(0, Math.min(N - 1, j)) * N + Math.max(0, Math.min(N - 1, i))];
    const heightAt = (x, z) => {
      const fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
      const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
      const row = k => cr(at(i - 1, k), at(i, k), at(i + 1, k), at(i + 2, k), tx);
      const h = cr(row(j - 1), row(j), row(j + 1), row(j + 2), tz);
      const r = Math.hypot(x, z);
      if (r <= TAPER_START) return h;
      if (r >= TAPER_END) return 0;
      const t = (r - TAPER_START) / (TAPER_END - TAPER_START);
      return h * (1 - t * t * (3 - 2 * t));
    };
    let lo = Infinity, hi = -Infinity;
    for (let z = -TAPER_START; z <= TAPER_START; z += 20) for (let x = -TAPER_START; x <= TAPER_START; x += 20) {
      const h = heightAt(x, z); lo = Math.min(lo, h); hi = Math.max(hi, h);
    }
    return { heightAt, loaded: true, stats: { min: lo, max: hi, originElevation: centre } };
  } catch (err) {
    console.warn('Terrain unavailable, using flat ground:', err);
    return flat;
  }
}

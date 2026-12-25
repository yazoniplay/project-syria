// Road network for traffic: roads are split at junctions into edges, every edge carries lanes, and lanes are
// joined through curved connectors inside each junction. The roundabout ring is a set of closed lanes with
// entry and exit connectors to the roads that touch it. Pure data (no THREE), so it can be tested headless.
//
// Coordinates: x east, z south. A positive lane offset is to the right of travel (right-hand traffic).
import { buildLane, offsetPolyline } from './lanes.js';

export const KIND = {
  motorway: { speed: 17, rank: 5, spacing: 15 }, motorway_link: { speed: 11, rank: 3, spacing: 21 },
  trunk: { speed: 14, rank: 5, spacing: 14 }, trunk_link: { speed: 10, rank: 3, spacing: 20 },
  primary: { speed: 12, rank: 4, spacing: 14 }, primary_link: { speed: 9, rank: 3, spacing: 20 },
  secondary: { speed: 10, rank: 3, spacing: 18 }, secondary_link: { speed: 8, rank: 2, spacing: 25 },
  tertiary: { speed: 8.5, rank: 2, spacing: 22 }, tertiary_link: { speed: 7, rank: 2, spacing: 30 },
  residential: { speed: 6.5, rank: 1, spacing: 38 }, unclassified: { speed: 6.5, rank: 1, spacing: 38 }
};

const LANE_W = 3.3;
const key = p => Math.round(p.x * 20) + '_' + Math.round(p.z * 20);
const hyp = Math.hypot;

function polyLen(pts) { let l = 0; for (let i = 1; i < pts.length; i++) l += hyp(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return l; }

// Cut `a` metres off the start and `b` metres off the end of a polyline.
function trimPoly(pts, a, b) {
  const total = polyLen(pts), from = a, to = total - b;
  if (to - from < 0.5) return null;
  const out = [];
  let acc = 0;
  const lerp = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
  for (let i = 1; i < pts.length; i++) {
    const l = hyp(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
    const s0 = acc, s1 = acc + l;
    if (s1 > from && s0 < to && l > 0) {
      const t0 = Math.max(0, (from - s0) / l), t1 = Math.min(1, (to - s0) / l);
      if (!out.length) out.push(lerp(pts[i - 1], pts[i], t0));
      out.push(lerp(pts[i - 1], pts[i], t1));
    }
    acc = s1;
  }
  return out.length >= 2 ? out : null;
}

function pointAlong(pts, d) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x, dz = pts[i].z - pts[i - 1].z, l = hyp(dx, dz);
    if (acc + l >= d || i === pts.length - 1) { const t = Math.max(0, Math.min(1, (d - acc) / (l || 1))); return { x: pts[i - 1].x + dx * t, z: pts[i - 1].z + dz * t, dx: dx / (l || 1), dz: dz / (l || 1) }; }
    acc += l;
  }
  return null;
}

// Closed Catmull-Rom smoothing so ring lanes have a continuously changing heading.
function smoothClosed(pts, sub = 6) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < sub; k++) {
      const t = k / sub, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => .5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  return out;
}

// Offset a closed polygon (neighbours wrap) and repeat the first point to close the lane polyline.
function closedOffset(pts, offset) {
  const n = pts.length, out = pts.map((p, i) => {
    const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dz = b.z - a.z, l = hyp(dx, dz) || 1;
    return { x: p.x - dz / l * offset, z: p.z + dx / l * offset };
  });
  out.push({ x: out[0].x, z: out[0].z });
  return out;
}

function distToPoly(x, z, pts, closed) {
  let best = Infinity, bi = 0, bt = 0;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
    const d = hyp(x - a.x - dx * t, z - a.z - dz * t);
    if (d < best) { best = d; bi = i; bt = t; }
  }
  return { d: best, i: bi, t: bt };
}

const tangentAt = (lane, i) => { const a = Math.max(0, Math.min(lane.n - 2, i)); const dx = lane.xz[a * 2 + 2] - lane.xz[a * 2], dz = lane.xz[a * 2 + 3] - lane.xz[a * 2 + 1], l = hyp(dx, dz) || 1; return [dx / l, dz / l]; };
const startPt = l => ({ x: l.xz[0], z: l.xz[1] });
const endPt = l => ({ x: l.xz[(l.n - 1) * 2], z: l.xz[(l.n - 1) * 2 + 1] });

function bezierPts(p0, t0, p3, t3, k0, k3) {
  const p1 = { x: p0.x + t0[0] * k0, z: p0.z + t0[1] * k0 }, p2 = { x: p3.x - t3[0] * k3, z: p3.z - t3[1] * k3 };
  const arc = hyp(p3.x - p0.x, p3.z - p0.z) * 1.15 + 1e-3, N = Math.max(8, Math.ceil(arc / .6)), out = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t, w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
    out.push({ x: w0 * p0.x + w1 * p1.x + w2 * p2.x + w3 * p3.x, z: w0 * p0.z + w1 * p1.z + w2 * p2.z + w3 * p3.z });
  }
  return out;
}

export function buildNetwork(rawRoads, ringPoints, { rand = Math.random } = {}) {
  const lanes = [], nodes = [], edges = [], conns = [];
  let laneId = 0, edgeId = 0;

  // ---- 1. roads
  const R = [];
  for (const r of rawRoads) {
    const kind = KIND[r.kind];
    if (!kind) continue;
    let pts = [];
    for (const p of r.points) { const q = pts[pts.length - 1]; if (!q || hyp(p.x - q.x, p.z - q.z) > .05) pts.push({ x: p.x, z: p.z }); }
    if (pts.length < 2 || polyLen(pts) < 3) continue;
    const oneway = ['yes', '1', 'true', '-1'].includes(r.oneway);
    if (r.oneway === '-1') pts = pts.reverse();
    R.push({ id: R.length, kind: r.kind, rank: kind.rank, speed: kind.speed, spacing: kind.spacing, width: r.width, oneway, under: !!r.under, pts });
  }

  // The map data carries some roads twice (the same street from two sources, or both carriageways drawn on top of each
  // other). Cars on stacked duplicates drive through one another, so keep one copy of any road that mostly lies on a
  // road already kept and runs the same way.
  {
    const order = R.slice().sort((p, q) => q.rank - p.rank || polyLen(q.pts) - polyLen(p.pts));
    const kept = [];
    const bb = pts => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); } return { x0, x1, z0, z1 }; };
    for (const r of order) {
      const b = bb(r.pts), L = polyLen(r.pts);
      const near = kept.filter(k => k.b.x0 < b.x1 + 3 && k.b.x1 > b.x0 - 3 && k.b.z0 < b.z1 + 3 && k.b.z1 > b.z0 - 3);
      let n = 0, hit = 0;
      for (let d = 1; d < L; d += 4) {
        const p = pointAlong(r.pts, d);
        n++;
        for (const k of near) {
          const q = distToPoly(p.x, p.z, k.r.pts, false);
          if (q.d > 2.2) continue;
          const a = k.r.pts[q.i], c = k.r.pts[q.i + 1], l = hyp(c.x - a.x, c.z - a.z) || 1;
          const dot = (p.dx * (c.x - a.x) + p.dz * (c.z - a.z)) / l;
          if (r.oneway && k.r.oneway ? dot > .6 : Math.abs(dot) > .6) { hit++; break; }
        }
      }
      if (n >= 3 && hit / n > .7 && !r.under) { r.dup = true; continue; }
      kept.push({ r, b });
    }
    for (let i = R.length - 1; i >= 0; i--) if (R[i].dup) R.splice(i, 1);
    R.forEach((r, i) => { r.id = i; });
  }


  // Dual carriageways are often drawn so close together that two wide one-way roads overlap. Spread each one's lanes over
  // only the width that is really its own, otherwise the outer lanes of the two carriageways sit on top of each other.
  for (const r of R) {
    r.layoutW = r.width;
    if (!r.oneway) continue;
    let gap = Infinity;
    const L = polyLen(r.pts);
    for (let d = 2; d < L; d += 6) {
      const p = pointAlong(r.pts, d);
      for (const o of R) {
        if (o === r || !o.oneway) continue;
        const q = distToPoly(p.x, p.z, o.pts, false);
        if (q.d > 30 || q.d >= gap) continue;
        const a = o.pts[q.i], c = o.pts[q.i + 1], l = hyp(c.x - a.x, c.z - a.z) || 1;
        if ((p.dx * (c.x - a.x) + p.dz * (c.z - a.z)) / l < -.6) gap = q.d;
      }
    }
    if (gap < r.width) r.layoutW = Math.max(LANE_W, gap - .3);
  }

  // ---- 2. ring
  let ring = null;
  if (ringPoints && ringPoints.length > 6) {
    const rp = ringPoints.slice();
    if (hyp(rp[0].x - rp[rp.length - 1].x, rp[0].z - rp[rp.length - 1].z) < .5) rp.pop();
    ring = { raw: rp, smooth: smoothClosed(rp, 6), width: 15.75, halfWidth: 7.9 };
    ring.cx = ring.smooth.reduce((a, p) => a + p.x, 0) / ring.smooth.length;
    ring.cz = ring.smooth.reduce((a, p) => a + p.z, 0) / ring.smooth.length;
  }
  for (const r of R) {
    r.ringEnd = [false, false];
    if (!ring) continue;
    [0, r.pts.length - 1].forEach((idx, e) => { const p = r.pts[idx]; if (distToPoly(p.x, p.z, ring.raw, true).d < 1.5) r.ringEnd[e] = true; });
  }

  // ---- 3. snap loose road ends onto the road they were meant to meet
  const occ = new Map();
  const index = () => { occ.clear(); for (const r of R) r.pts.forEach((p, i) => { const k = key(p); (occ.get(k) || occ.set(k, []).get(k)).push({ r, i }); }); };
  index();
  const inserts = [];
  for (const r of R) {
    [0, r.pts.length - 1].forEach((idx, e) => {
      if (r.ringEnd[e]) return;
      const p = r.pts[idx];
      if ((occ.get(key(p)) || []).some(o => o.r !== r)) return;
      let best = null;
      for (const o of R) {
        if (o === r) continue;
        const dd = distToPoly(p.x, p.z, o.pts, false);
        if (dd.d < 5 && (!best || dd.d < best.d)) best = { ...dd, o };
      }
      if (!best) return;
      const a = best.o.pts[best.i], b = best.o.pts[best.i + 1];
      const q = { x: a.x + (b.x - a.x) * best.t, z: a.z + (b.z - a.z) * best.t };
      if (hyp(q.x - a.x, q.z - a.z) < 1.5) { p.x = a.x; p.z = a.z; }
      else if (hyp(q.x - b.x, q.z - b.z) < 1.5) { p.x = b.x; p.z = b.z; }
      else { inserts.push({ o: best.o, i: best.i, t: best.t, q }); p.x = q.x; p.z = q.z; }
    });
  }
  inserts.sort((a, b) => b.i - a.i || b.t - a.t);
  for (const ins of inserts) ins.o.pts.splice(ins.i + 1, 0, { x: ins.q.x, z: ins.q.z });
  index();

  // ---- 4. junction nodes
  const nodeByKey = new Map();
  const mkNode = (k, p, type) => { const n = { id: nodes.length, key: k, x: p.x, z: p.z, type, arms: [], inLanes: [], outLanes: [], conns: [], control: 'none' }; nodes.push(n); nodeByKey.set(k, n); return n; };
  for (const [k, list] of occ) {
    let arms = 0, ringTouch = false;
    for (const { r, i } of list) {
      const end = i === 0 ? 0 : i === r.pts.length - 1 ? 1 : -1;
      arms += end < 0 ? 2 : 1;
      if (end >= 0 && r.ringEnd[end]) ringTouch = true;
    }
    if (list.length === 1 && !ringTouch) continue;
    const p = list[0].r.pts[list[0].i];
    if (ringTouch) mkNode(k, p, 'ring');
    else if (arms >= 3) mkNode(k, p, 'junction');
    else if (arms === 2 && list.length === 2) mkNode(k, p, 'join');
  }

  // ---- 5. edges: roads cut at nodes
  for (const r of R) {
    let start = 0;
    for (let i = 1; i < r.pts.length; i++) {
      const isCut = i === r.pts.length - 1 || nodeByKey.has(key(r.pts[i]));
      if (!isCut) continue;
      const pts = r.pts.slice(start, i + 1);
      const eLen = polyLen(pts), ea = nodeByKey.get(key(pts[0])) || null, eb = nodeByKey.get(key(pts[pts.length - 1])) || null;
      // stubs: short roads that end in the air next to a junction carry no useful traffic
      if (pts.length >= 2 && eLen > .5 && !((!ea || !eb) && eLen < 24)) {
        const e = { id: edgeId++, road: r, pts, a: nodeByKey.get(key(pts[0])) || null, b: nodeByKey.get(key(pts[pts.length - 1])) || null, lanes: [] };
        edges.push(e);
      }
      start = i;
    }
  }

  // ---- 6. node geometry: setback so lanes stop clear of the crossing and junction box
  for (const n of nodes) {
    let hw = 3;
    for (const e of edges) if (e.a === n || e.b === n) hw = Math.max(hw, e.road.width / 2);
    n.D = n.type === 'ring' ? ring.halfWidth + 1.3 + 3.8 : n.type === 'join' ? 1.2 : Math.max(6.5, hw + 2) + 3.8;
  }

  // ---- 7. lanes
  const addLane = (pts, edge, dir, k, n, off) => {
    const lane = buildLane(offsetPolyline(pts, off), { minLength: 1.5 });
    if (!lane) return null;
    lane.id = laneId++;
    lane.edge = edge; lane.under = !!edge.road.under; lane.dir = dir; lane.k = k; lane.n_ = n; lane.kind = edge.road.kind; lane.rank = edge.road.rank;
    lane.speed = edge.road.speed * (.9 + rand() * .2);
    lane.spacing = edge.road.spacing;
    [lane.t0, lane.t1] = [tangentAt(lane, 0), tangentAt(lane, lane.n - 2)];
    lane.from = dir > 0 ? edge.a : edge.b; lane.to = dir > 0 ? edge.b : edge.a;
    lane.cars = [];
    lanes.push(lane); edge.lanes.push(lane);
    return lane;
  };
  for (const e of edges) {
    const len = polyLen(e.pts);
    let ta = e.a ? e.a.D : 0, tb = e.b ? e.b.D : 0;
    if (ta + tb > len - 6) { const k = Math.max(.15, Math.max(1, len - 6) / (ta + tb)); ta *= Math.min(1, k); tb *= Math.min(1, k); }
    e.trimA = ta; e.trimB = tb;
    const T = trimPoly(e.pts, ta, tb);
    if (!T) continue;
    e.T = T; e.tlen = polyLen(T);
    const w = e.road.oneway ? e.road.layoutW : e.road.width;
    if (e.road.oneway) {
      const n = Math.max(1, Math.min(4, Math.round(w / LANE_W))), lw = w / n;
      for (let k = 0; k < n; k++) addLane(T, e, 1, k, n, (k - (n - 1) / 2) * lw);
    } else {
      const per = Math.max(1, Math.min(3, Math.round(w / LANE_W / 2))), lw = w / 2 / per, Tr = T.slice().reverse();
      for (let k = 0; k < per; k++) {
        addLane(T, e, 1, k, per, (k + .5) * lw);
        addLane(Tr, e, -1, k, per, (k + .5) * lw);
      }
    }
  }
  for (const l of lanes) { if (l.to) l.to.inLanes.push(l); if (l.from) l.from.outLanes.push(l); }

  // ---- 8. connectors
  const mkConn = (pts, a, b, node, turn, speed) => {
    const c = buildLane(pts, { minLength: .2, step: .5 });
    if (!c) return null;
    c.id = laneId++; c.isConn = true; c.from = a; c.to = b; c.node = node; c.turn = turn; c.speed = speed; c.cars = [];
    [c.t0, c.t1] = [tangentAt(c, 0), tangentAt(c, c.n - 2)];
    c.res = new Set();
    conns.push(c);
    return c;
  };
  const turnOf = (a, b) => {
    const cross = a.t1[0] * b.t0[1] - a.t1[1] * b.t0[0], dot = a.t1[0] * b.t0[0] + a.t1[1] * b.t0[1];
    const ang = Math.atan2(cross, dot);
    return { ang, kind: Math.abs(ang) < .6 ? 'straight' : ang > 0 ? 'right' : 'left' };
  };
  const link = (node, a, b) => {
    const pa = endPt(a), pb = startPt(b), d = hyp(pb.x - pa.x, pb.z - pa.z), t = turnOf(a, b);
    const k = Math.max(2.5, d * .5);
    const speed = Math.min(a.speed, b.speed) * (t.kind === 'straight' ? .95 : t.kind === 'right' ? .5 : .55);
    let c = null;
    if (d < .25 && Math.abs(t.ang) < .06) c = mkConn([pa, pb, { x: pb.x + a.t1[0] * .5, z: pb.z + a.t1[1] * .5 }], a, b, node, t.kind, speed);
    else c = mkConn(bezierPts(pa, a.t1, pb, b.t0, k, k), a, b, node, t.kind, speed);
    if (c) { (a.outs || (a.outs = [])).push(c); (b.ins || (b.ins = [])).push(c); node.conns.push(c); }
    return c;
  };
  for (const n of nodes) {
    if (n.type === 'ring') continue;
    // group outgoing lanes by the edge they belong to (one group per arm)
    const groups = new Map();
    for (const b of n.outLanes) (groups.get(b.edge) || groups.set(b.edge, []).get(b.edge)).push(b);
    for (const g of groups.values()) g.sort((p, q) => p.k - q.k);
    for (const a of n.inLanes) {
      let made = 0, fallback = null;
      for (const [edge, g] of groups) {
        if (edge === a.edge && n.arms.length !== 1) continue;
        const t = turnOf(a, g[0]);
        if (Math.abs(t.ang) > 2.45) continue;
        if (!fallback || Math.abs(t.ang) < fallback.abs) fallback = { abs: Math.abs(t.ang), g, kind: t.kind };
        let j = -1;
        if (t.kind === 'straight') j = a.n_ === 1 ? Math.min(g.length - 1, Math.round((g.length - 1) / 2)) : Math.round(a.k * (g.length - 1) / Math.max(1, a.n_ - 1));
        else if (t.kind === 'right') j = a.k === a.n_ - 1 ? g.length - 1 : -1;
        else j = a.k === 0 ? 0 : -1;
        if (j >= 0 && link(n, a, g[Math.min(j, g.length - 1)])) made++;
      }
      if (!made && fallback) link(n, a, fallback.g[Math.min(a.k, fallback.g.length - 1)]);
    }
  }

  // ---- 9. ring lanes, entries and exits
  let ringLanes = [];
  if (ring) {
    const offs = [-4.725, -1.575, 1.575, 4.725];
    ringLanes = offs.map((off, i) => {
      const l = buildLane(closedOffset(ring.smooth, off), { closed: true, minLength: 10 });
      l.id = laneId++; l.ring = true; l.closed = true; l.kind = 'trunk'; l.rank = 4; l.speed = 8.5; l.spacing = 22; l.cars = []; l.portals = [];
      let rs = 0; for (let j = 0; j < l.n; j++) rs += hyp(l.xz[j * 2] - ring.cx, l.xz[j * 2 + 1] - ring.cz);
      l.radius = rs / l.n;
      lanes.push(l);
      return l;
    }).sort((a, b) => a.radius - b.radius);   // inner -> outer
    ringLanes.forEach((l, i) => { l.ringIdx = i; });
    ring.lanes = ringLanes;
    ring.outer = ringLanes[ringLanes.length - 1];
    const nearestS = (lane, x, z) => {
      let bi = 0, bd = Infinity;
      for (let j = 0; j < lane.n; j++) { const d = hyp(lane.xz[j * 2] - x, lane.xz[j * 2 + 1] - z); if (d < bd) { bd = d; bi = j; } }
      return { s: bi * lane.step, d: bd };
    };
    const ringTan = (lane, s) => { const i = Math.min(lane.n - 2, Math.floor(s / lane.step)); return tangentAt(lane, i); };
    const ringPt = (lane, s) => { const f = (((s % lane.total) + lane.total) % lane.total) / lane.step, i = Math.min(lane.n - 2, Math.floor(f)), t = f - i; return { x: lane.xz[i * 2] + (lane.xz[i * 2 + 2] - lane.xz[i * 2]) * t, z: lane.xz[i * 2 + 1] + (lane.xz[i * 2 + 3] - lane.xz[i * 2 + 1]) * t }; };
    for (const n of nodes) {
      if (n.type !== 'ring') continue;
      for (const a of n.inLanes) {
        const E = endPt(a), o = ring.outer, ns = nearestS(o, E.x, E.z);
        const sM = (ns.s + 3.5) % o.total, P = ringPt(o, sM), d = hyp(P.x - E.x, P.z - E.z), tt = ringTan(o, sM);
        const c = mkConn(bezierPts(E, a.t1, P, tt, Math.max(3, d * .45), Math.max(3, d * .4)), a, o, n, 'enter', 6);
        if (c) { c.merge = { lane: o, s: sM }; a.entry = c; a.outs = [c]; c.ringEntry = true; n.conns.push(c); }
      }
      for (const b of n.outLanes) {
        const S = startPt(b), o = ring.outer, ns = nearestS(o, S.x, S.z);
        const d = ns.d, sX = ((ns.s - Math.max(3, d * .55)) % o.total + o.total) % o.total, P = ringPt(o, sX), tt = ringTan(o, sX);
        const dd = hyp(S.x - P.x, S.z - P.z);
        const c = mkConn(bezierPts(P, tt, S, b.t0, Math.max(3, dd * .4), Math.max(3, dd * .5)), o, b, n, 'exit', 6);
        if (c) { c.ringExit = true; c.portalS = sX; o.portals.push({ s: sX, conn: c, out: b, node: n }); (b.ins || (b.ins = [])).push(c); n.conns.push(c); }
      }
    }
    ring.outer.portals.sort((p, q) => p.s - q.s);
  }

  // ---- 10. arms, controls, crossings
  const crossings = [];
  for (const n of nodes) {
    if (n.type === 'join') continue;
    const armMap = new Map();
    for (const e of edges) {
      const atA = e.a === n, atB = e.b === n;
      if (!atA && !atB) continue;
      if (!e.T) continue;
      const hw = e.road.width / 2;
      const T = atA ? e.T : e.T.slice().reverse();
      const p0 = pointAlong(T, 0), p1 = pointAlong(T, Math.min(6, e.tlen));
      const dir = { x: p1.x - p0.x, z: p1.z - p0.z }, dl = hyp(dir.x, dir.z) || 1; dir.x /= dl; dir.z /= dl;   // away from the node
      const arm = { edge: e, node: n, end: atA ? 'a' : 'b', hw, rank: e.road.rank, dir, T, inLanes: e.lanes.filter(l => l.to === n), outLanes: e.lanes.filter(l => l.from === n) };
      arm.ang = Math.atan2(dir.z, dir.x);
      n.arms.push(arm);
    }
    // crossings
    for (const arm of n.arms) {
      if (arm.edge.tlen < 9) continue;
      const c = pointAlong(arm.T, Math.min(arm.edge.tlen * .6, Math.max(3, n.D - 2.4)));   // zebra centre sits just ahead of the stop line, which is 4.2 m before the lane end
      const nx = -arm.dir.z, nz = arm.dir.x, off = arm.hw + .9;
      const cr = { id: crossings.length, node: n, arm, x: c.x, z: c.z, dx: arm.dir.x, dz: arm.dir.z, width: arm.edge.road.width, hw: arm.hw, ax: c.x + nx * off, az: c.z + nz * off, bx: c.x - nx * off, bz: c.z - nz * off, peds: 0, busy: false };
      arm.crossing = cr; crossings.push(cr);
    }
    // controls
    if (n.type === 'ring') {
      n.control = 'ring';
      continue;
    }
    const inArms = n.arms.filter(a => a.inLanes.length);
    if (n.arms.length < 3 || !inArms.length) continue;
    const maxRank = Math.max(...n.arms.map(a => a.rank));
    const majors = n.arms.filter(a => a.rank === maxRank);
    if (maxRank >= 3 && majors.length >= 2 && n.arms.length >= 3 && n.arms.filter(a => a.rank >= 3).length >= 2) {
      n.control = 'signal';
      const a0 = majors[0];
      for (const a of n.arms) a.phase = Math.abs(Math.cos(a.ang - a0.ang)) >= .6 ? 0 : 1;
      if (!n.arms.some(a => a.phase === 1)) n.arms[n.arms.length - 1].phase = 1;
      n.sig = { green: 10 + Math.floor(rand() * 4), yellow: 2.2, allred: 1.6, off: rand() * 40 };
    } else {
      n.control = 'stop';
      let stopArms;
      if (majors.length < n.arms.length) stopArms = n.arms.filter(a => a.rank < maxRank);
      else if (n.arms.length >= 4) stopArms = n.arms;
      else {
        // T junction of equals: the stem (the arm not collinear with another) stops
        stopArms = n.arms.filter(a => !n.arms.some(b => b !== a && Math.cos(a.ang - b.ang) < -.8));
        if (!stopArms.length) stopArms = [n.arms[0]];
      }
      for (const a of stopArms) a.stop = a.inLanes.length > 0;
    }
  }
  for (const n of nodes) for (const arm of n.arms) {
    for (const l of arm.inLanes) { l.arm = arm; l.stopS = l.total - 4.2; }
    for (const l of arm.outLanes) l.armOut = arm;
  }

  // ---- 11. connector conflicts (paths that come closer than a car width)
  for (const n of nodes) {
    const cs = n.conns.filter(c => !c.ringExit || true);
    const samples = cs.map(c => { const pts = []; for (let i = 0; i < c.n; i += 3) pts.push(c.xz[i * 2], c.xz[i * 2 + 1]); pts.push(c.xz[(c.n - 1) * 2], c.xz[(c.n - 1) * 2 + 1]); return pts; });
    for (const c of cs) c.conflicts = [];
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      if (a.from === b.from) continue;
      if (n.type === 'ring' && a.ringExit && b.ringExit) continue;
      const pa = samples[i], pb = samples[j];
      let hit = false;
      for (let u = 0; u < pa.length && !hit; u += 2) for (let v = 0; v < pb.length; v += 2) if (hyp(pa[u] - pb[v], pa[u + 1] - pb[v + 1]) < 2.4) { hit = true; break; }
      if (hit) { a.conflicts.push(b); b.conflicts.push(a); }
    }
  }

  const open = lanes.filter(l => !l.closed);
  return {
    lanes, edges, nodes, conns, crossings, ring, ringLanes, roads: R,
    stats() {
      const by = {};
      for (const n of nodes) by[n.type + ':' + n.control] = (by[n.type + ':' + n.control] || 0) + 1;
      return { roads: R.length, edges: edges.length, lanes: lanes.length, connectors: conns.length, crossings: crossings.length, nodes: by,
        deadEndLanes: open.filter(l => !l.to || !(l.outs && l.outs.length)).length, noEntry: open.filter(l => !l.from).length };
    }
  };
}

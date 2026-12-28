// Pedestrian engine and brain.
//
// Nothing here is scripted along rails. Every person is an autonomous agent:
//   world     a walkable graph built from the real pavements, the plaza paths and the network's zebra crossings
//   planning  A* routes to goals the agent chose for itself (points of interest or somewhere in the neighbourhood)
//   brain     a state machine driven by personality traits and what the agent perceives:
//             plan -> walk -> (wait at the kerb -> cross when the signal and traffic allow) -> dwell / chat / wave -> new goal
//   body      acceleration-limited locomotion with turning inertia, so speed and heading are continuous
//   steering  keeps to its own side of the pavement, steps round other people, the player and cars, slows behind
//             slower walkers, and gives way when something is in the way
// Agents far from the camera run a cheap path follower; the ones that drift too far are recycled around the camera so
// the crowd is always where the player is.
import { offsetPolyline } from './lanes.js';

const PAVEMENT_KINDS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified']);
const NOT_CARRIAGEWAY = new Set(['footway', 'path', 'pedestrian', 'steps', 'cycleway', 'track']);

// ---------------------------------------------------------------- world: walkable graph
export function buildWalkGraph({ roads, circles = [], crossings = [] }) {
  const nx = [], nz = [], adj = [], run = [];
  const NG = 8, grid = new Map();
  const cell = (x, z) => Math.floor(x / NG) + ',' + Math.floor(z / NG);
  const addNode = (x, z, runId) => {
    const id = nx.length; nx.push(x); nz.push(z); adj.push([]); run.push(runId);
    const k = cell(x, z); (grid.get(k) || grid.set(k, []).get(k)).push(id);
    return id;
  };
  const nearest = (x, z, maxD, accept) => {
    const rings = Math.ceil(maxD / NG);
    const cx = Math.floor(x / NG), cz = Math.floor(z / NG);
    let best = -1, bd = maxD * maxD;
    for (let ix = cx - rings; ix <= cx + rings; ix++) for (let iz = cz - rings; iz <= cz + rings; iz++) {
      const l = grid.get(ix + ',' + iz); if (!l) continue;
      for (const id of l) {
        const d = (nx[id] - x) ** 2 + (nz[id] - z) ** 2;
        if (d < bd && (!accept || accept(id))) { bd = d; best = id; }
      }
    }
    return best;
  };
  const link = (a, b, cr = null) => {
    if (a === b || adj[a].some(e => e.to === b)) return;
    const len = Math.hypot(nx[a] - nx[b], nz[a] - nz[b]);
    adj[a].push({ to: b, len, cr }); adj[b].push({ to: a, len, cr });
  };

  // carriageways: where pavement must not run and links must not cut across
  const CELL = 24, rg = new Map(), rkey = (cx, cz) => cx + ',' + cz;
  for (const r of roads) {
    if (NOT_CARRIAGEWAY.has(r.kind) || !(r.width >= 3)) continue;
    const hw = r.width / 2 + .2, p = r.points;
    for (let i = 0; i < p.length - 1; i++) {
      const dx = p[i + 1].x - p[i].x, dz = p[i + 1].z - p[i].z, l = Math.hypot(dx, dz); if (l < 1e-6) continue;
      const seg = { ax: p[i].x, az: p[i].z, dx: dx / l, dz: dz / l, l, hw };
      for (let cx = Math.floor((Math.min(p[i].x, p[i + 1].x) - hw) / CELL); cx <= Math.floor((Math.max(p[i].x, p[i + 1].x) + hw) / CELL); cx++)
        for (let cz = Math.floor((Math.min(p[i].z, p[i + 1].z) - hw) / CELL); cz <= Math.floor((Math.max(p[i].z, p[i + 1].z) + hw) / CELL); cz++)
          (rg.get(rkey(cx, cz)) || rg.set(rkey(cx, cz), []).get(rkey(cx, cz))).push(seg);
    }
  }
  const onRoad = (x, z) => {
    const l = rg.get(rkey(Math.floor(x / CELL), Math.floor(z / CELL))); if (!l) return false;
    for (const s of l) {
      const t = Math.max(0, Math.min(s.l, (x - s.ax) * s.dx + (z - s.az) * s.dz));
      if (Math.hypot(x - s.ax - s.dx * t, z - s.az - s.dz * t) < s.hw) return true;
    }
    return false;
  };
  const clearLine = (a, b) => {
    const len = Math.hypot(nx[a] - nx[b], nz[a] - nz[b]), n = Math.max(1, Math.ceil(len / 1));
    for (let i = 1; i < n; i++) if (onRoad(nx[a] + (nx[b] - nx[a]) * i / n, nz[a] + (nz[b] - nz[a]) * i / n)) return false;
    return true;
  };

  // pavements: both sides of every road that has them, cut into runs wherever another road covers the line
  const STEP = 4;
  let runId = 0;
  const runEnds = [];
  for (const r of roads) {
    if (!PAVEMENT_KINDS.has(r.kind)) continue;
    for (const side of [-1, 1]) {
      const pts = offsetPolyline(r.points, side * (r.width / 2 + 1.0));
      let cur = [];
      const flush = () => {
        if (cur.length >= 2) {
          const id = runId++; let prev = -1;
          for (const q of cur) { const n = addNode(q.x, q.z, id); if (prev >= 0) link(prev, n); prev = n; }
          runEnds.push(nx.length - cur.length, nx.length - 1);
        }
        cur = [];
      };
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(l / STEP));
        for (let k = (i === 0 ? 0 : 1); k <= n; k++) {
          const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n;
          if (onRoad(x, z)) { flush(); continue; }
          cur.push({ x, z });
        }
      }
      flush();
    }
  }
  // corners and T-junctions: join the end of a pavement run to the nearest other pavement when the way between is clear
  for (const e of runEnds) {
    for (let pass = 0; pass < 2; pass++) {
      const t = nearest(nx[e], nz[e], 9, id => run[id] !== run[e] && !adj[e].some(q => q.to === id) && clearLine(e, id));
      if (t >= 0) link(e, t);
    }
  }

  // side streets: a pavement that stops at a narrow carriageway carries on on the other side. People cross there on foot when no car is near.
  let informalEdges = 0;
  const roadSpan = (a, b) => {       // metres of carriageway between two nodes
    const len = Math.hypot(nx[a] - nx[b], nz[a] - nz[b]), n = Math.max(1, Math.ceil(len / .5)); let on = 0;
    for (let i = 1; i < n; i++) if (onRoad(nx[a] + (nx[b] - nx[a]) * i / n, nz[a] + (nz[b] - nz[a]) * i / n)) on += len / n;
    return on;
  };
  for (const e of runEnds) {
    if (adj[e].length > 1) continue;                      // already joined at a corner
    const t = nearest(nx[e], nz[e], 16, id => run[id] !== run[e] && !adj[e].some(q => q.to === id));
    if (t < 0) continue;
    const span = roadSpan(e, t);
    if (span < 2 || span > 9.5) continue;                 // not a street crossing, or too wide to step across
    const mx = (nx[e] + nx[t]) / 2, mz = (nz[e] + nz[t]) / 2;
    link(e, t, { informal: true, id: -1, x: mx, z: mz, width: span, peds: 0, busy: false, walkOK: true });
    informalEdges++;
  }

  // plaza paths (closed loops), tied into the pavements where they meet
  let loopId = 100000;
  for (const c of circles) {
    const pts = c.points, ids = [], id = loopId++;
    let acc = 0, last = null;
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      if (last && Math.hypot(q.x - last.x, q.z - last.z) < STEP * .8 && i < pts.length - 1) continue;
      ids.push(addNode(q.x, q.z, id)); last = q;
    }
    for (let i = 0; i < ids.length; i++) link(ids[i], ids[(i + 1) % ids.length]);
    for (let i = 0; i < ids.length; i += 6) {
      const t = nearest(nx[ids[i]], nz[ids[i]], 18, k => run[k] < 100000 && clearLine(ids[i], k));
      if (t >= 0) link(ids[i], t);
    }
  }

  // zebra crossings: the two kerb ends, each tied to the pavement, joined by a crossing edge that carries the network crossing
  let crossingEdges = 0;
  for (const cr of crossings) {
    if (cr.noZebra) continue;
    const a = addNode(cr.ax, cr.az, -1 - cr.id * 2), b = addNode(cr.bx, cr.bz, -2 - cr.id * 2);
    const ta = nearest(cr.ax, cr.az, 10, id => run[id] >= 0 && clearLine(a, id));
    const tb = nearest(cr.bx, cr.bz, 10, id => run[id] >= 0 && clearLine(b, id));
    if (ta < 0 || tb < 0) continue;
    link(a, ta); link(b, tb); link(a, b, cr); crossingEdges++;
  }

  // keep only the largest connected component; anything else is an unreachable island
  const comp = new Int32Array(nx.length).fill(-1);
  const sizes = [];
  for (let s = 0; s < nx.length; s++) {
    if (comp[s] >= 0) continue;
    const c = sizes.length; let n = 0; const stack = [s]; comp[s] = c;
    while (stack.length) { const u = stack.pop(); n++; for (const e of adj[u]) if (comp[e.to] < 0) { comp[e.to] = c; stack.push(e.to); } }
    sizes.push(n);
  }
  let main = 0; for (let i = 1; i < sizes.length; i++) if (sizes[i] > sizes[main]) main = i;
  const valid = Uint8Array.from(comp, c => (c === main ? 1 : 0));
  const usable = []; for (let i = 0; i < nx.length; i++) if (valid[i]) usable.push(i);
  return { nx, nz, adj, valid, usable, nearest: (x, z, d) => nearest(x, z, d, id => valid[id]), onRoad, stats: { nodes: nx.length, usable: usable.length, components: sizes.length, crossingEdges, informalEdges } };
}

// ---------------------------------------------------------------- planning: A* with reusable buffers
function createPlanner(g) {
  const N = g.nx.length;
  const gs = new Float32Array(N), stamp = new Int32Array(N), parent = new Int32Array(N), via = new Array(N);
  const heap = [], hf = [];     // parallel arrays: node ids and f scores
  let gen = 0;
  const push = (id, f) => {
    let i = heap.length; heap.push(id); hf.push(f);
    while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= hf[i]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; [hf[p], hf[i]] = [hf[i], hf[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], lid = heap.pop(), lf = hf.pop();
    if (heap.length) {
      heap[0] = lid; hf[0] = lf; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < heap.length && hf[l] < hf[m]) m = l;
        if (r < heap.length && hf[r] < hf[m]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; [hf[m], hf[i]] = [hf[i], hf[m]]; i = m;
      }
    }
    return top;
  };
  const CROSS_COST = 40;   // metres-equivalent: people avoid needless crossings but will use one when it saves a detour
  return function plan(from, to, maxExpand = 5000) {
    if (from === to) return { nodes: [from], cross: [null] };
    gen++; heap.length = 0; hf.length = 0;
    gs[from] = 0; stamp[from] = gen; parent[from] = -1; push(from, 0);
    let expanded = 0;
    while (heap.length && expanded++ < maxExpand) {
      const u = pop();
      if (u === to) {
        const nodes = [], cross = [];
        for (let v = to; v !== -1; v = parent[v]) { nodes.push(v); cross.push(via[v] || null); }
        nodes.reverse(); cross.reverse();
        return { nodes, cross };
      }
      for (const e of g.adj[u]) {
        if (!g.valid[e.to]) continue;
        const ng = gs[u] + e.len + (e.cr ? CROSS_COST : 0);
        if (stamp[e.to] !== gen || ng < gs[e.to]) {
          stamp[e.to] = gen; gs[e.to] = ng; parent[e.to] = u; via[e.to] = e.cr;
          push(e.to, ng + Math.hypot(g.nx[e.to] - g.nx[to], g.nz[e.to] - g.nz[to]));
        }
      }
    }
    return null;
  };
}

// ---------------------------------------------------------------- brain + body
const AGENT_R = .32;
const TWO_PI = Math.PI * 2;
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= TWO_PI; while (d < -Math.PI) d += TWO_PI; return d; };

export function createPedBrain({ roads, circles, crossings, rand, pois = [], getCars = () => [], getPlayer = () => null, archCount = 10,
  maxAgents = 900, activeRange = 170, spawnCentre = { x: 0, z: 0 } }) {
  const g = buildWalkGraph({ roads, circles, crossings });
  const plan = createPlanner(g);
  const nodeOf = new Map();    // poi -> node
  for (const p of pois) { const n = g.nearest(p.x, p.z, 14); if (n >= 0) { p.node = n; nodeOf.set(p, n); } }
  const livePois = pois.filter(p => p.node >= 0 && p.node !== undefined);

  const usable = g.usable;
  const agents = [];
  const rr = (a, b) => a + rand() * (b - a);

  function pickGoalNode(a) {
    // 1) a point of interest the agent likes and can reach in a reasonable walk
    if (livePois.length && rand() < .38) {
      let best = null, bs = 0;
      for (let k = 0; k < 6; k++) {
        const p = livePois[Math.floor(rand() * livePois.length)];
        const d = Math.hypot(g.nx[p.node] - a.x, g.nz[p.node] - a.z);
        if (d < 25 || d > 420) continue;
        const s = (p.weight || 1) * (1 + rand()) / (1 + d / 120);
        if (s > bs) { bs = s; best = p; }
      }
      if (best) { a.poi = best; return best.node; }
    }
    // 2) somewhere in the neighbourhood
    a.poi = null;
    for (let k = 0; k < 14; k++) {
      const n = usable[Math.floor(rand() * usable.length)];
      const d = Math.hypot(g.nx[n] - a.x, g.nz[n] - a.z);
      if (d > 50 && d < 300) return n;
    }
    return usable[Math.floor(rand() * usable.length)];
  }

  function makeAgent(node) {
    const speedBase = rr(.95, 1.5);
    const a = {
      id: agents.length, arch: Math.floor(rand() * archCount),
      x: g.nx[node], z: g.nz[node], ang: rand() * TWO_PI, sp: 0, dist: 0, ph: rand() * 6.28,
      node, goal: -1, path: null, cross: null, pi: 0, state: 'plan', t: 0, anim: 'Idle', poi: null,
      // personality
      speedBase, hurry: rand() < .09, patience: rr(8, 40), social: rand(), lat: rr(.15, .8), lookT: 0,
      stuckT: 0, partner: null, wave: 0, waveCool: rr(5, 40), active: false, far: false, crossing: null, pending: false,
      queued: false, nextCr: null, lookTo: null, chatTried: false, nudges: 0, resume: false, pauseIn: rr(20, 110)
    };
    if (a.hurry) a.speedBase = rr(2.3, 2.9);
    a.dx = Math.cos(a.ang); a.dz = Math.sin(a.ang);
    a.standing = true;
    return a;
  }

  // initial crowd: nodes around the hub, spread out
  const near = usable.filter(n => Math.hypot(g.nx[n] - spawnCentre.x, g.nz[n] - spawnCentre.z) < 340);
  const pool = near.length > 80 ? near : usable;
  const count = Math.min(maxAgents, Math.max(0, Math.floor(pool.length * .9)));
  for (let i = 0; i < count; i++) agents.push(makeAgent(pool[Math.floor(rand() * pool.length)]));
  for (const a of agents) a.id = agents.indexOf(a);
  // stagger: some start already mid-walk with a goal, some dwelling
  for (const a of agents) { a.state = 'plan'; a.t = rand() * 2; }

  // ---------- spatial grids, rebuilt every frame without allocating (buckets are emptied, not dropped)
  function createGrid(cell) {
    const map = new Map(), used = [];
    const key = (ix, iz) => (ix + 4096) * 8192 + (iz + 4096);
    return {
      cell,
      clear() { for (const l of used) l.length = 0; used.length = 0; },
      add(ix, iz, item) { const k = key(ix, iz); let l = map.get(k); if (!l) map.set(k, l = []); if (!l.length) used.push(l); l.push(item); },
      get(ix, iz) { return map.get(key(ix, iz)); }
    };
  }
  const HG = 3;
  const peopleGrid = createGrid(HG);          // active agents, 3 m cells
  const carGrid = createGrid(8);              // each car is listed in every cell within 6 m of it
  function neighbours(x, z, fn) {
    const cx = Math.floor(x / HG), cz = Math.floor(z / HG);
    for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const l = peopleGrid.get(ix, iz); if (l) for (let q = 0; q < l.length; q++) fn(l[q]);
    }
  }

  // standing people (waiting, loitering) ease apart so two never occupy the same spot, and never shuffle onto the carriageway
  function easeApart(a, dt) {
    neighbours(a.x, a.z, o => {
      if (o === a) return;
      const rx = a.x - o.x, rz = a.z - o.z, d = Math.hypot(rx, rz);
      if (d >= .7) return;
      const u = d > 1e-3 ? 1 / d : 0, k = (.7 - d) * .9 * dt;
      const px = d > 1e-3 ? rx * u : Math.cos(a.id), pz = d > 1e-3 ? rz * u : Math.sin(a.id);
      const mx = a.x + px * k, mz = a.z + pz * k;
      if (!g.onRoad(mx, mz) || g.onRoad(a.x, a.z)) { a.x = mx; a.z = mz; }
    });
  }

  // ---------- decisions
  function chooseGoal(a) {
    const goal = pickGoalNode(a);
    a.goal = goal; a.pending = true; a.state = 'plan';
  }
  const planQueue = [];
  function startWalking(a, result) {
    a.path = result.nodes; a.cross = result.cross; a.pi = 1; a.state = a.path.length > 1 ? 'walk' : 'dwell';
    if (a.state === 'dwell') beginDwell(a);
    a.stuckT = 0;
  }
  function beginDwell(a) {
    a.state = 'dwell';
    const p = a.poi;
    a.t = p && p.dwell ? rr(p.dwell[0], p.dwell[1]) : (rand() < .25 ? rr(14, 40) : rr(2, 9));
    a.partner = null; a.wave = 0; a.resume = false;
  }
  function releaseCrossing(a) { if (a.crossing) { a.crossing.peds = Math.max(0, a.crossing.peds - 1); a.crossing = null; } }

  // safe to step off? signal allows and no car is close enough to be unable to stop
  function crossingSafe(cr, impatient, cars) {
    if (cr.walkOK === false) return false;
    if (cr.busy && !impatient) return false;   // courteous short wait while cars are on the approach
    for (const c of cars) {
      const dx = c.x - cr.x, dz = c.z - cr.z, d = Math.hypot(dx, dz);
      if (d > 38 || !(c.v > 1.2)) continue;
      const hx = Math.cos(c.th), hz = Math.sin(c.th);
      const toward = -(dx * hx + dz * hz);             // > 0 : car is approaching the crossing centre
      if (toward > -4 && toward < 8 + c.v * c.v / 5 + c.v * 1.2 && Math.abs(dx * hz - dz * hx) < cr.width) return false;
    }
    return true;
  }

  function recycle(a, cam) {
    releaseCrossing(a);
    // somewhere out of the immediate view ring around the camera
    for (let k = 0; k < 30; k++) {
      const n = usable[Math.floor(rand() * usable.length)];
      const d = Math.hypot(g.nx[n] - cam.x, g.nz[n] - cam.z);
      if (d > 85 && d < activeRange * .95) {
        a.x = g.nx[n]; a.z = g.nz[n]; a.node = n; a.sp = 0; a.path = null; a.cross = null; a.poi = null; a.partner = null;
        a.state = 'plan'; a.pending = false; a.t = 0; a.stuckT = 0; a.lat = rr(.15, .8);
        return true;
      }
    }
    return false;
  }

  const NO_CARS = [], nearCars = [];
  // ---------- one agent, one step. `full` = within active range: perceives and avoids; otherwise cheap path following
  function step(a, dt, full, cars, player, cam) {
    switch (a.state) {
      case 'plan': {
        if (!a.pending) chooseGoal(a);
        if (!a.queued) { a.queued = true; planQueue.push(a); }
        a.sp = Math.max(0, a.sp - 3 * dt); a.anim = 'Idle'; a.standing = true;
        return;
      }
      case 'dwell': {
        a.sp = Math.max(0, a.sp - 3 * dt); a.standing = true;
        a.t -= dt;
        if (full) easeApart(a, dt);
        if (a.partner) {
          const o = a.partner;
          if (o.state !== 'dwell' || o.partner !== a) { a.partner = null; } else {
            const want = Math.atan2(o.z - a.z, o.x - a.x);
            a.ang += angDiff(a.ang, want) * Math.min(1, dt * 4);
            a.anim = (Math.sin(a.t * 1.9 + a.ph) > -.35) ? 'Talk' : 'Idle';
          }
        }
        if (!a.partner) {
          if (a.wave > 0) { a.wave -= dt; a.anim = 'Wave'; }
          else a.anim = 'Idle';
          // meet someone and talk
          if (full && a.social > .55 && a.t > 6 && !a.chatTried) {
            a.chatTried = true;
            neighbours(a.x, a.z, o => {
              if (a.partner || o === a || o.state !== 'dwell' || o.partner || o.social < .4 || a.anim === 'Wave') return;
              if (Math.hypot(o.x - a.x, o.z - a.z) < 3.2) { a.partner = o; o.partner = a; o.t = Math.max(o.t, a.t); }
            });
          }
          // idle glance
          a.lookT -= dt;
          if (a.lookT <= 0) { a.lookT = rr(2.5, 7); a.lookTo = a.ang + rr(-1.2, 1.2); }
          if (a.lookTo !== null) a.ang += angDiff(a.ang, a.lookTo) * Math.min(1, dt * 2);
        }
        if (full && player && !a.partner && a.wave <= 0) {
          a.waveCool -= dt;
          const d = Math.hypot(player.x - a.x, player.z - a.z);
          if (d < 9 && d > 2 && a.waveCool <= 0 && a.social > .5) { a.wave = 2; a.waveCool = rr(50, 120); a.ang = Math.atan2(player.z - a.z, player.x - a.x); }
        }
        if (a.t <= 0) {
          a.chatTried = false; if (a.partner) { a.partner.partner = null; a.partner = null; }
          if (a.resume) { a.resume = false; a.state = 'walk'; a.pauseIn = rr(40, 140); } else { a.node = nearestNodeFor(a); chooseGoal(a); }
        }
        a.dx = Math.cos(a.ang); a.dz = Math.sin(a.ang);
        return;
      }
      case 'wait': {
        a.sp = Math.max(0, a.sp - 3.5 * dt); a.standing = true; a.anim = 'Idle'; a.t += dt;
        if (full) easeApart(a, dt);
        const cr = a.nextCr;
        // face the road
        const want = Math.atan2(g.nz[a.path[a.pi]] - a.z, g.nx[a.path[a.pi]] - a.x);
        a.ang += angDiff(a.ang, want) * Math.min(1, dt * 5); a.dx = Math.cos(a.ang); a.dz = Math.sin(a.ang);
        const impatient = a.t > (a.hurry ? 1 : 2.5 + a.patience * .12);
        if (crossingSafe(cr, impatient, cars)) { a.state = 'cross'; a.crossing = cr; cr.peds++; a.t = 0; }
        else if (a.t > 70) { releaseCrossing(a); chooseGoal(a); }   // gave up: go elsewhere
        return;
      }
      default: break;   // walk, cross
    }

    // ---- walking (and crossing): follow the path
    if (full && a.state === 'walk' && a.sp > .3 && (a.pauseIn -= dt) <= 0 && !a.cross[a.pi] && a.path && a.path.length - a.pi > 2) {
      beginDwell(a); a.t = rr(3, 11); a.resume = true; a.poi = null; return;
    }
    const path = a.path;
    if (!path || a.pi >= path.length) { releaseCrossing(a); a.node = path ? path[path.length - 1] : a.node; beginDwell(a); return; }
    const tn = path[a.pi];
    let tx = g.nx[tn], tz = g.nz[tn];
    const crossingNow = a.cross[a.pi];
    if (crossingNow && a.state === 'walk' && full) {
      const pn = path[a.pi - 1];
      if (Math.hypot(a.x - g.nx[pn], a.z - g.nz[pn]) < 2.6) { a.nextCr = crossingNow; a.state = 'wait'; a.t = 0; a.node = pn; return; }
      a.state = 'cross'; a.crossing = crossingNow; crossingNow.peds++; a.t = 0;       // came into view part-way over: carry on across
    }
    const prevN = path[a.pi - 1];
    // keep to a personal lane on the pavement
    if (!crossingNow) {
      const ex = tx - g.nx[prevN], ez = tz - g.nz[prevN], el = Math.hypot(ex, ez) || 1;
      tx += -ez / el * a.lat * .7; tz += ex / el * a.lat * .7;
    }
    let dx = tx - a.x, dz = tz - a.z, dist = Math.hypot(dx, dz);
    // arrival at a node
    const arrive = a.state === 'cross' ? .5 : 1.1;
    if (dist < arrive) {
      if (a.state === 'cross') {
        a.pi++;
        // finished crossing once the far end is reached
        releaseCrossing(a); a.state = 'walk';
      } else {
        a.pi++;
      }
      if (a.pi >= path.length) { a.node = path[path.length - 1]; beginDwell(a); return; }
      return;
    }
    dx /= dist; dz /= dist;
    const pathX = dx, pathZ = dz;      // straight line to the next node, before any avoidance
    let desired = a.speedBase;
    if (a.state === 'cross') desired = Math.max(desired, 1.45) * 1.08;
    // slow into sharp corners
    if (a.pi + 1 < path.length) {
      const nx2 = g.nx[path[a.pi + 1]] - tx, nz2 = g.nz[path[a.pi + 1]] - tz, nl = Math.hypot(nx2, nz2) || 1;
      const turn = 1 - (dx * nx2 / nl + dz * nz2 / nl);
      if (dist < 3) desired *= 1 - Math.min(.45, turn * .3);
    }

    if (full) {
      // separation and avoidance
      let ax = 0, az = 0, slow = 1;
      const hx = Math.cos(a.ang), hz = Math.sin(a.ang);
      const gx = Math.floor(a.x / HG), gz = Math.floor(a.z / HG);
      for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iz = gz - 1; iz <= gz + 1; iz++) {
        const cellList = peopleGrid.get(ix, iz); if (!cellList) continue;
        for (let q = 0; q < cellList.length; q++) {
          const o = cellList[q]; if (o === a) continue;
          const rx = o.x - a.x, rz = o.z - a.z, d = Math.hypot(rx, rz);
          if (d > 2.4 || d < 1e-3) continue;
          const ux = rx / d, uz = rz / d;
          if (d < 1.0) { const k = (1.0 - d) * 2.2; ax -= ux * k; az -= uz * k; }
          if (hx * ux + hz * uz > .45 && d < 2.2) {
            // someone ahead: slow to their pace and sidestep
            const oSp = o.state === 'walk' || o.state === 'cross' ? o.sp : 0;
            slow = Math.min(slow, Math.max(.25, (d - .55) / 1.65 + (oSp > 0 ? .25 : 0)));
            const side = (-hz * ux + hx * uz) > .12 ? 1 : -1;       // 1: they are clearly on my right, so I move left; otherwise I pass on my right
            const k = .95 * (1 - d / 2.4);
            ax += hz * side * k; az -= hx * side * k;
            if (a.state !== 'cross' && o.sp < .2 && d < 1.2) slow = Math.min(slow, .3);
          }
        }
      }
      if (player) {
        const rx = player.x - a.x, rz = player.z - a.z, d = Math.hypot(rx, rz);
        if (d < 2 && d > 1e-3) { const k = (2 - d) / 2 * 2.6; ax -= rx / d * k; az -= rz / d * k; if ((hx * rx + hz * rz) / d > .4) slow = Math.min(slow, .45); }
      }
      // cars: never walk into a body; back off and wait if one is close
      const carCell = carGrid.get(Math.floor(a.x / 8), Math.floor(a.z / 8));
      if (carCell) for (let q = 0; q < carCell.length; q++) {
        const c = carCell[q], cdx = a.x - c.x, cdz = a.z - c.z;
        if (cdx * cdx + cdz * cdz > 36) continue;
        const ch = Math.cos(c.th), sh = Math.sin(c.th);
        const along = cdx * ch + cdz * sh, across = -cdx * sh + cdz * ch;
        const halfL = (c.wb || 2.6) / 2 + 1.1, halfW = (c.hw || .95) + .55;
        const ex = Math.max(0, Math.abs(along) - halfL), ey = Math.max(0, Math.abs(across) - halfW);
        const gap = Math.hypot(ex, ey);
        if (gap < 1.2) {
          // push out of the body along the nearest face, and stop if we were heading into it
          const k = (1.2 - gap) * 3;
          const lx = ex >= ey ? (Math.sign(along) || 1) : 0, ly = ex >= ey ? 0 : (Math.sign(across) || 1);
          ax += (lx * ch - ly * sh) * k; az += (lx * sh + ly * ch) * k;
          if (a.state !== 'cross') slow = Math.min(slow, .1);
        }
        // a fast car close by while we are on the carriageway: hurry on
        if (a.state === 'cross' && c.v > 2 && gap < 5) desired = Math.max(desired, 1.9);
      }
      dx += ax * .5; dz += az * .5;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      desired *= slow;
    }

    // body: turn with inertia, accelerate/brake with limits
    const want = Math.atan2(dz, dx), da = angDiff(a.ang, want);
    const maxTurn = (a.sp > .3 ? 5 : 8) * dt;
    a.ang += Math.max(-maxTurn, Math.min(maxTurn, da));
    const align = Math.max(0, Math.cos(da));
    const targetSp = desired * (.35 + .65 * align);
    a.sp += Math.max(-3.2 * dt, Math.min(1.6 * dt, targetSp - a.sp));
    const hx = Math.cos(a.ang), hz = Math.sin(a.ang), stepLen = a.sp * dt;
    let mx = a.x + hx * stepLen, mz = a.z + hz * stepLen;
    // being jostled must never push a pedestrian off the pavement onto the carriageway: slide along the path instead
    if (full && a.state === 'walk' && !crossingNow && g.onRoad(mx, mz) && !g.onRoad(a.x, a.z)) {
      mx = a.x + pathX * stepLen; mz = a.z + pathZ * stepLen;
      if (g.onRoad(mx, mz)) { mx = a.x; mz = a.z; }
    }
    a.dist += Math.hypot(mx - a.x, mz - a.z);
    a.x = mx; a.z = mz; a.dx = hx; a.dz = hz;
    a.standing = a.sp < .12;
    a.anim = a.standing ? 'Idle' : (a.sp > 2.05 ? 'Jog' : 'Walk');
    // stuck detection: wanting to move but not moving
    if (full && a.sp < .12 && a.state === 'walk') { a.stuckT += dt; if (a.stuckT > 8) { a.lat = rr(.15, .8); a.stuckT = 0; a.sp = .6; a.ang += rr(-.8, .8); a.nudges = (a.nudges || 0) + 1; if (a.nudges > 3) { a.nudges = 0; chooseGoal(a); } } }
    else a.stuckT = Math.max(0, a.stuckT - dt);
  }

  function routeLength(nodes) {
    let l = 0;
    for (let i = 1; i < nodes.length; i++) l += Math.hypot(g.nx[nodes[i]] - g.nx[nodes[i - 1]], g.nz[nodes[i]] - g.nz[nodes[i - 1]]);
    return l;
  }
  function nearestNodeFor(a) { const n = g.nearest(a.x, a.z, 20); return n >= 0 ? n : a.node; }

  let recycleBudget = 0, frame = 0;
  function update(dt, cam, planMs = 2.5) {
    const cars = getCars() || [];
    const pl = getPlayer();
    peopleGrid.clear(); carGrid.clear();
    const R2 = activeRange * activeRange, MID2 = 70 * 70;
    for (const a of agents) {
      const dx = a.x - cam.x, dz = a.z - cam.z;
      const d2 = dx * dx + dz * dz;
      a.active = d2 < R2; a.far = d2 > MID2;
      if (a.active) peopleGrid.add(Math.floor(a.x / HG), Math.floor(a.z / HG), a);
    }
    // nearby cars only (cheap prefilter shared by all agents)
    nearCars.length = 0;
    for (const c of cars) {
      const dx = c.x - cam.x, dz = c.z - cam.z;
      if (!(dx * dx + dz * dz < R2)) continue;
      nearCars.push(c);
      for (let ix = Math.floor((c.x - 6) / 8); ix <= Math.floor((c.x + 6) / 8); ix++) for (let iz = Math.floor((c.z - 6) / 8); iz <= Math.floor((c.z + 6) / 8); iz++) carGrid.add(ix, iz, c);
    }
    frame++;
    // detail follows distance: people near you are stepped every frame, mid-range people every other frame, and the
    // ones out of sight only run the cheap path follower now and then (with a proportionally larger step)
    for (const a of agents) {
      if (!a.active) { if ((a.id + frame) % 3 === 0) step(a, dt * 3, false, NO_CARS, pl, cam); }
      else if (!a.far) step(a, dt, true, nearCars, pl, cam);
      else if ((a.id + frame) % 2 === 0) step(a, dt * 2, true, nearCars, pl, cam);
    }

    // plan a few routes per frame
    const t0 = performance.now();
    while (planQueue.length && performance.now() - t0 < planMs) {
      const a = planQueue.shift(); a.queued = false;
      if (a.state !== 'plan') continue;
      const from = a.node >= 0 ? a.node : nearestNodeFor(a);
      a.pending = false;
      const r = plan(from, a.goal);
      if (r && r.nodes.length > 1 && routeLength(r.nodes) <= 140 + 2.4 * Math.hypot(g.nx[a.goal] - g.nx[from], g.nz[a.goal] - g.nz[from])) {
        // start from where we actually stand, not from the node centre
        startWalking(a, r);
      } else { a.state = 'dwell'; a.t = rr(1, 3); a.poi = null; }
    }
    // keep the crowd around the camera
    recycleBudget += dt * 14;
    let far = 0;
    for (const a of agents) {
      if (recycleBudget < 1) break;
      const dx = a.x - cam.x, dz = a.z - cam.z;
      if (dx * dx + dz * dz > (activeRange * 1.45) ** 2) { if (recycle(a, cam)) recycleBudget--; if (++far > 6) break; }
    }
    if (recycleBudget > 8) recycleBudget = 8;
  }

  // plan everyone's first route up front so the crowd is already walking when the world appears
  function warm(cam, ms = 700) {
    const end = performance.now() + ms;
    while (planQueue.length && performance.now() < end) update(0, cam, 50);
  }

  function stats() {
    const by = {}; let active = 0, moving = 0, stuck = 0, sp = 0;
    for (const a of agents) {
      by[a.state] = (by[a.state] || 0) + 1;
      if (a.active) { active++; if (a.sp > .2) { moving++; sp += a.sp; } if (a.stuckT > 5) stuck++; }
    }
    return { agents: agents.length, active, moving, stuck, meanSpeed: moving ? +(sp / moving).toFixed(2) : 0, states: by, graph: g.stats, queue: planQueue.length };
  }
  return { agents, update, warm, stats, graph: g };
}

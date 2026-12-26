// Pedestrians: the exact Syrian Horizons Citizen Studio figures (js/citizens.js, all 10 archetypes).
//
// Citizens near the camera are the studio's full 50-part rigs driven by its baked Walk and Idle clips.
// Further away they are instanced copies of the same figures frozen at the two extreme stride poses of the
// Walk clip (or the Idle pose when standing), swapped in step with the distance walked.
// Walkers follow the pavements and the plaza paths; others cross the road at the network's zebra crossings
// only while the crossing allows it, and cars stop for them (crossing.peds).
import { buildLane, sampleLane, offsetPolyline } from './lanes.js';
import { createCitizens } from './citizens.js';

const WALK_SPEED = 1.15;      // m/s the studio Walk clip is authored for
const STRIDE_PER_M = 2 * Math.PI / (WALK_SPEED * 1.1);   // Walk clip is 1.1 s per cycle

export function createPeople(THREE, mergeGeometries, scene, { roads, circles, rand, renderer, net = null, terrain = null, groundY = .05, maxPeople = 1100, range = 140, nearMax = 6, nearRange = 16 }) {
  const citizens = createCitizens(THREE, renderer);
  const archs = citizens.ARCHETYPES;

  // ---------- walkers
  const lanes = [];
  const add = (pts, speed, spacing, closed = false) => {
    const lane = buildLane(pts, { closed });
    if (lane) { lane.speed = speed; lane.spacing = spacing; lanes.push(lane); }
  };
  const SIDEWALK = { primary: 22, secondary: 26, tertiary: 32, residential: 44, unclassified: 52 };
  for (const r of roads) {
    const sp = SIDEWALK[r.kind];
    if (!sp) continue;
    for (const side of [-1, 1]) {
      const off = side * (r.width / 2 + .45 + rand() * 1.1);
      const pts = offsetPolyline(r.points, off);
      add(pts, WALK_SPEED, sp);
      add(pts.slice().reverse(), WALK_SPEED, sp * 1.4);
    }
  }
  for (const c of circles || []) {
    add(c.points, 1.0, c.spacing, true);
    add(c.points.slice().reverse(), 1.0, c.spacing * 1.2, true);
  }

  const walkers = [];
  for (const lane of lanes) {
    const count = Math.max(1, Math.floor(lane.total / lane.spacing * (lane.closed ? 1 : 2.2)));   // generous supply; the nearest to the square are kept below
    for (let i = 0; i < count; i++) {
      walkers.push({
        arch: Math.floor(rand() * archs.length), lane, s: rand() * lane.total,
        v: rand() < .12 ? 0 : lane.speed * (.85 + rand() * .3), ph: rand() * 6.28, cross: null, rig: null
      });
    }
  }
  // keep the crowd where the player is: everything near the square first, thinning out with distance
  const hub = circles && circles[0] ? circles[0].points.reduce((a, p) => ({ x: a.x + p.x / circles[0].points.length, z: a.z + p.z / circles[0].points.length }), { x: 0, z: 0 }) : { x: 0, z: 0 };
  for (const w of walkers) { const q = sampleLane(w.lane, w.s); w.rank = Math.hypot(q.x - hub.x, q.z - hub.z) * (.6 + rand() * .8); }
  walkers.sort((a, b) => a.rank - b.rank);
  walkers.length = Math.min(walkers.length, maxPeople);
  const archCount = archs.map(() => 24);
  for (const w of walkers) archCount[w.arch]++;

  // ---------- far: baked frames of each archetype, one InstancedMesh per frame and material
  const FRAMES = [{ clip: 'Walk', t: .25 }, { clip: 'Walk', t: .75 }, { clip: 'Idle', t: 0 }];
  const baked = new Array(archs.length);
  function bake(ai) {
    const built = citizens.build(archs[ai], citizens.look(archs[ai]));
    const mixer = new THREE.AnimationMixer(built.root);
    const frames = FRAMES.map(f => {
      const clip = built.clips.find(c => c.name === f.clip);
      mixer.stopAllAction();
      const act = mixer.clipAction(clip); act.play();
      mixer.setTime(f.t * clip.duration);
      built.root.updateMatrixWorld(true);
      const byMat = new Map();
      built.root.traverse(o => {
        if (!o.isMesh || o.name === 'ContactShadow') return;
        let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        g.applyMatrix4(o.matrixWorld);
        const list = byMat.get(o.material) || byMat.set(o.material, []).get(o.material);
        list.push(g);
      });
      const parts = [];
      for (const [material, geos] of byMat) {
        const geometry = mergeGeometries(geos, false);
        const mesh = new THREE.InstancedMesh(geometry, material, archCount[ai]);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false; mesh.count = 0;
        scene.add(mesh);
        parts.push(mesh);
      }
      return { parts, n: 0 };
    });
    return (baked[ai] = frames);
  }
  const getBaked = ai => baked[ai] || bake(ai);

  // ---------- near: the studio's own rigs with their baked clips
  const rigRoot = new THREE.Group(); scene.add(rigRoot);
  const rigPool = archs.map(() => []);
  function makeRig(ai) {
    const built = citizens.build(archs[ai], citizens.look(archs[ai]));
    const mixer = new THREE.AnimationMixer(built.root);
    const actions = {};
    for (const c of built.clips) actions[c.name] = mixer.clipAction(c);
    rigRoot.add(built.root);
    return { root: built.root, mixer, actions, current: null, busy: false, arch: ai };
  }
  function playClip(rig, name) {
    if (rig.current === name) return;
    const next = rig.actions[name];
    if (rig.current) rig.actions[rig.current].fadeOut(.2);
    next.reset().fadeIn(.2).play();
    rig.current = name;
  }

  // ---------- pedestrians crossing at the network's zebra crossings
  const crossers = [];
  const CROSS_MAX = 24, CROSS_RANGE = 150;
  const crossings = net ? net.crossings.filter(c => c.arm.edge.tlen >= 9) : [];
  for (const cr of crossings) { cr.peds = 0; cr.spawnT = 3 + rand() * 25; }
  function updateCrossings(dt, cx, cz) {
    for (let i = crossers.length - 1; i >= 0; i--) {
      const w = crossers[i], cr = w.cross;
      cr.t += WALK_SPEED * dt / cr.len;
      if (cr.t >= 1) { cr.cr.peds = Math.max(0, cr.cr.peds - 1); if (w.rig) { w.rig.busy = false; w.rig.root.visible = false; } crossers.splice(i, 1); }
    }
    for (const cr of crossings) {
      const dx = cr.x - cx, dz = cr.z - cz, d2 = dx * dx + dz * dz;
      if (d2 > CROSS_RANGE * CROSS_RANGE) continue;
      cr.spawnT -= dt;
      if (cr.spawnT > 0 || crossers.length >= CROSS_MAX) continue;
      if (cr.noZebra || !cr.walkOK || cr.busy || d2 < 12 * 12) continue;
      cr.spawnT = 14 + rand() * 40;
      const flip = rand() < .5;
      const x0 = flip ? cr.bx : cr.ax, z0 = flip ? cr.bz : cr.az, x1 = flip ? cr.ax : cr.bx, z1 = flip ? cr.az : cr.bz;
      const len = Math.hypot(x1 - x0, z1 - z0) || 1;
      cr.peds++;
      crossers.push({ arch: Math.floor(rand() * archs.length), v: WALK_SPEED, ph: rand() * 6.28, rig: null, lane: null,
        cross: { cr, x0, z0, dx: (x1 - x0) / len, dz: (z1 - z0) / len, len, t: 0 } });
    }
  }

  const range2 = range * range, nearRange2 = nearRange * nearRange;
  const near = [];
  const pose = { x: 0, z: 0, dx: 1, dz: 0 };
  function poseOf(w) {
    if (w.cross) {
      const c = w.cross;
      pose.x = c.x0 + c.dx * c.len * c.t; pose.z = c.z0 + c.dz * c.len * c.t; pose.dx = c.dx; pose.dz = c.dz;
    } else {
      const q = sampleLane(w.lane, w.s);
      pose.x = q.x; pose.z = q.z; pose.dx = q.dx; pose.dz = q.dz;
    }
    return pose;
  }

  function update(dt, time, camera) {
    const cx = camera.position.x, cz = camera.position.z;
    if (net) updateCrossings(dt, cx, cz);
    for (const ai in baked) for (const f of baked[ai]) f.n = 0;
    near.length = 0;
    const consider = (w, standing) => {
      const p = poseOf(w);
      const ddx = p.x - cx, ddz = p.z - cz, d2 = ddx * ddx + ddz * ddz;
      if (d2 > range2) { if (w.rig) { w.rig.busy = false; w.rig.root.visible = false; w.rig = null; } return; }
      if (d2 < nearRange2) { near.push({ w, d2, x: p.x, z: p.z, dx: p.dx, dz: p.dz, standing }); return; }
      if (w.rig) { w.rig.busy = false; w.rig.root.visible = false; w.rig = null; }
      const frames = getBaked(w.arch);
      const stride = (w.cross ? w.cross.t * w.cross.len : w.s) * STRIDE_PER_M + w.ph;
      const f = frames[standing ? 2 : (Math.sin(stride) >= 0 ? 0 : 1)];
      const i = f.n++;
      if (i >= archCount[w.arch]) { f.n--; return; }
      const bob = standing ? 0 : 0;
      for (const mesh of f.parts) {
        const a = mesh.instanceMatrix.array, o = i * 16;
        a[o] = p.dz; a[o + 1] = 0; a[o + 2] = -p.dx; a[o + 3] = 0;
        a[o + 4] = 0; a[o + 5] = 1; a[o + 6] = 0; a[o + 7] = 0;
        a[o + 8] = p.dx; a[o + 9] = 0; a[o + 10] = p.dz; a[o + 11] = 0;
        a[o + 12] = p.x; a[o + 13] = groundY + bob + (terrain ? terrain(p.x, p.z) : 0); a[o + 14] = p.z; a[o + 15] = 1;
      }
    };
    for (const w of walkers) {
      w.s += w.v * dt;
      if (w.s >= w.lane.total) w.s -= w.lane.total;
      consider(w, w.v === 0);
    }
    for (const w of crossers) consider(w, false);
    for (const ai in baked) for (const f of baked[ai]) for (const mesh of f.parts) { mesh.count = f.n; mesh.instanceMatrix.needsUpdate = true; }

    // nearest citizens get the full animated rigs
    near.sort((a, b) => a.d2 - b.d2);
    const keep = new Set();
    for (let k = 0; k < near.length; k++) {
      const it = near[k], w = it.w;
      if (k >= nearMax) { // too many close together: fall back to the baked figure
        if (w.rig) { w.rig.busy = false; w.rig.root.visible = false; w.rig = null; }
        const frames = getBaked(w.arch);
        const stride = (w.cross ? w.cross.t * w.cross.len : w.s) * STRIDE_PER_M + w.ph;
        const f = frames[it.standing ? 2 : (Math.sin(stride) >= 0 ? 0 : 1)];
        const i = f.n++;
        if (i >= archCount[w.arch]) { f.n--; continue; }
        for (const mesh of f.parts) {
          const a = mesh.instanceMatrix.array, o = i * 16;
          a[o] = it.dz; a[o + 1] = 0; a[o + 2] = -it.dx; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = 1; a[o + 6] = 0; a[o + 7] = 0;
          a[o + 8] = it.dx; a[o + 9] = 0; a[o + 10] = it.dz; a[o + 11] = 0; a[o + 12] = it.x; a[o + 13] = groundY + (terrain ? terrain(it.x, it.z) : 0); a[o + 14] = it.z; a[o + 15] = 1;
          mesh.count = f.n; mesh.instanceMatrix.needsUpdate = true;
        }
        continue;
      }
      if (!w.rig) {
        const pool = rigPool[w.arch];
        w.rig = pool.find(r => !r.busy) || (pool.push(makeRig(w.arch)), pool[pool.length - 1]);
        w.rig.busy = true; w.rig.current = null;
      }
      const rig = w.rig; keep.add(rig);
      rig.root.visible = true;
      rig.root.position.set(it.x, groundY + (terrain ? terrain(it.x, it.z) : 0), it.z);
      rig.root.rotation.y = Math.atan2(it.dx, it.dz);
      playClip(rig, it.standing ? 'Idle' : 'Walk');
      rig.actions[rig.current].timeScale = it.standing ? 1 : w.v / WALK_SPEED;
      rig.mixer.update(dt);
    }
    for (const pool of rigPool) for (const r of pool) if (r.busy && !keep.has(r)) { r.busy = false; r.root.visible = false; }
  }
  // Return live pedestrian positions near a point, including active zebra-crossing pedestrians.
  // Used by the cinematic camera to pick and follow real moving citizens.
  function targetsNear(x, z, limit = 8, maxDistance = 95) {
    const found = [];
    const max2 = maxDistance * maxDistance;
    const addTarget = w => {
      const p = poseOf(w), dx = p.x - x, dz = p.z - z, d2 = dx * dx + dz * dz;
      if (d2 <= max2) found.push({ x: p.x, z: p.z, dx: p.dx, dz: p.dz, distance: Math.sqrt(d2), standing: w.v === 0, crossing: !!w.cross });
    };
    for (const w of walkers) addTarget(w);
    for (const w of crossers) addTarget(w);
    found.sort((a, b) => a.distance - b.distance);
    return found.slice(0, limit);
  }
  // peek(i): current position/heading of walker i (used for framing close-ups when debugging)
  const peek = i => { const w = walkers[i % walkers.length], q = poseOf(w); return { x: q.x, z: q.z, dx: q.dx, dz: q.dz, standing: w.v === 0 }; };
  return { update, count: walkers.length, peek, targetsNear, crossers };
}

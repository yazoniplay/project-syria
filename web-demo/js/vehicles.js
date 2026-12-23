// Cars, taxis and minibuses driving the road lanes (right-hand traffic).
// Each vehicle type is two InstancedMeshes sharing one matrix buffer: the paint
// (tinted per instance) and the detail parts (glass, tyres, lights), so the
// glass never picks up the body colour.
import { createFleet } from './fleet.js';
import { buildLane, sampleLane, offsetPolyline } from './lanes.js';

function prep(THREE, g) {
  let c = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(c.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') c.deleteAttribute(name);
  if (!c.attributes.normal) c.computeVertexNormals();
  if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
  return c;
}

// Side profile (x = length, y = height) extruded across the width.
function profile(THREE, build, width, bevel = .06) {
  const s = new THREE.Shape();
  build(s);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(.01, width - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 7 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  return g;
}

const box = (THREE, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
};
const wheel = (THREE, x, y, z, r = .33, w = .24) => {
  const g = new THREE.CylinderGeometry(r, r, w, 16);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
};

function finish(THREE, mergeGeometries, parts, mats) {
  const paint = mergeGeometries(parts.paint.map(g => prep(THREE, g)), false);
  const groups = ['glass', 'black', 'head', 'tail', 'rim'].map(k => mergeGeometries(parts[k].map(g => prep(THREE, g)), false));
  const detail = mergeGeometries(groups, true);
  return { paint, detail, mats };
}

function sedan(THREE, mergeGeometries, mats) {
  const body = profile(THREE, s => {
    s.moveTo(-2.1, .3); s.lineTo(2.05, .3);
    s.quadraticCurveTo(2.2, .32, 2.2, .58); s.lineTo(2.17, .74);
    s.quadraticCurveTo(2.08, .9, 1.65, .95); s.lineTo(.9, .99);
    s.lineTo(-1.55, .99); s.lineTo(-2.04, .98);
    s.quadraticCurveTo(-2.2, .95, -2.2, .72); s.lineTo(-2.2, .42);
    s.quadraticCurveTo(-2.2, .3, -2.1, .3);
  }, 1.8);
  const glass = profile(THREE, s => {
    s.moveTo(.98, .96); s.lineTo(.3, 1.4); s.lineTo(-1.0, 1.4); s.lineTo(-1.55, .96); s.lineTo(.98, .96);
  }, 1.6, .02);
  const roof = box(THREE, 1.4, .07, 1.62, -.35, 1.425, 0);
  const pillarB = box(THREE, .1, .46, 1.64, -.3, 1.19, 0);
  const pillarA = box(THREE, .07, .8, 1.62, .64, 1.19, 0, 0, 0, 1.02);
  const pillarC = box(THREE, .07, .7, 1.62, -1.275, 1.19, 0, 0, 0, -.92);
  const wheels = [[1.35, .83], [1.35, -.83], [-1.3, .83], [-1.3, -.83]].map(([x, z]) => wheel(THREE, x, .33, z));
  const parts = {
    paint: [body, roof, pillarA, pillarB, pillarC],
    glass: [glass],
    black: [...wheels, box(THREE, 4.0, .14, 1.5, 0, .22, 0), box(THREE, .08, .16, 1.5, 2.2, .42, 0), box(THREE, .08, .16, 1.5, -2.22, .42, 0), box(THREE, .06, .14, .9, 2.2, .66, 0), box(THREE, .02, .12, .5, 2.24, .38, 0), box(THREE, .02, .12, .5, -2.26, .4, 0)],
    head: [box(THREE, .1, .13, .36, 2.16, .76, .62), box(THREE, .1, .13, .36, 2.16, .76, -.62)],
    tail: [box(THREE, .08, .13, .38, -2.2, .8, .66), box(THREE, .08, .13, .38, -2.2, .8, -.66)],
    rim: [[1.35, .9], [1.35, -.9], [-1.3, .9], [-1.3, -.9]].map(([x, z]) => wheel(THREE, x, .33, z, .19, .12))
  };
  // door seams, window trim and mirrors
  for (const side of [-1, 1]) {
    for (const x of [.45, -.55, -1.25]) parts.black.push(box(THREE, .02, .5, .02, x, .74, side * .92));
    parts.black.push(box(THREE, 1.6, .03, .02, -.3, 1.0, side * .81));
    parts.paint.push(box(THREE, .16, .1, .12, .74, 1.0, side * .97));
  }
  return finish(THREE, mergeGeometries, parts, mats);
}

function minibus(THREE, mergeGeometries, mats) {
  const body = profile(THREE, s => {
    s.moveTo(-2.55, .34); s.lineTo(2.4, .34);
    s.quadraticCurveTo(2.62, .36, 2.62, .6); s.lineTo(2.6, 1.0);
    s.quadraticCurveTo(2.55, 1.18, 2.3, 1.25); s.lineTo(1.75, 2.0);
    s.lineTo(-2.45, 2.04);
    s.quadraticCurveTo(-2.62, 2.02, -2.62, 1.8); s.lineTo(-2.62, .5);
    s.quadraticCurveTo(-2.62, .34, -2.5, .34);
  }, 1.95);
  const sideGlass = [[-1.2, 1.45], [.1, 1.45], [1.3, 1.45]].map(([x, y]) => box(THREE, 1.05, .6, 2.0, x, y + .1, 0));
  const wind = box(THREE, .05, .62, 1.7, 2.02, 1.62, 0, 0, 0, -.9);
  const rearWin = box(THREE, .05, .6, 1.6, -2.64, 1.5, 0);
  const wheels = [[1.55, .96], [1.55, -.96], [-1.55, .96], [-1.55, -.96]].map(([x, z]) => wheel(THREE, x, .37, z, .37, .26));
  const parts = {
    paint: [body],
    glass: [...sideGlass, wind, rearWin],
    black: [...wheels, box(THREE, 4.6, .14, 1.7, 0, .27, 0), box(THREE, .08, .2, 1.8, 2.62, .46, 0), box(THREE, .08, .2, 1.8, -2.65, .46, 0)],
    head: [box(THREE, .1, .16, .4, 2.6, .8, .72), box(THREE, .1, .16, .4, 2.6, .8, -.72)],
    tail: [box(THREE, .08, .18, .3, -2.64, .85, .85), box(THREE, .08, .18, .3, -2.64, .85, -.85)],
    rim: [[1.55, 1.04], [1.55, -1.04], [-1.55, 1.04], [-1.55, -1.04]].map(([x, z]) => wheel(THREE, x, .37, z, .21, .1))
  };
  for (const side of [-1, 1]) { parts.paint.push(box(THREE, .16, .22, .14, 2.05, 1.5, side * 1.05)); for (const x of [-2.0, -.65, .7]) parts.black.push(box(THREE, .02, 1.2, .02, x, 1.1, side * .99)); }
  return finish(THREE, mergeGeometries, parts, mats);
}

const PAINT = [
  [0xf1f1ee, 10], [0xc9ccce, 8], [0x2a2c30, 8], [0x55595e, 6], [0x1f3556, 4], [0x8a1c1f, 3], [0xb89b6a, 3], [0x3f5f4a, 2], [0xf0b81c, 0]
];
const TAXI = 0xf3b50f;

const SPEED = { motorway: 17, motorway_link: 11, trunk: 14, trunk_link: 10, primary: 12, primary_link: 9, secondary: 10, secondary_link: 8, tertiary: 8.5, tertiary_link: 7, residential: 6.5, unclassified: 6.5 };
const SPACING = { motorway: 15, trunk: 14, primary: 14, secondary: 18, tertiary: 22, residential: 38, unclassified: 38 };

export function createTraffic(THREE, mergeGeometries, scene, { roads, roundabout, rand, groundY = .05, maxCars = 1500, range = 420 }) {
  const mats = {
    paint: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .36, metalness: .2 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x14191d, roughness: .08, metalness: .6 }),
    black: new THREE.MeshStandardMaterial({ color: 0x0f1011, roughness: .85 }),
    head: new THREE.MeshStandardMaterial({ color: 0xf5f3e8, roughness: .2, emissive: 0xfff2cc, emissiveIntensity: .25 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xb9bcc0, roughness: .3, metalness: .8 }),
    tail: new THREE.MeshStandardMaterial({ color: 0x8a0f12, roughness: .3, emissive: 0xff1a12, emissiveIntensity: .55 })
  };
  const detailMats = [mats.glass, mats.black, mats.head, mats.tail, mats.rim];
  const types = [sedan(THREE, mergeGeometries, mats), minibus(THREE, mergeGeometries, mats)].map(t => {
    const cap = maxCars;
    const paint = new THREE.InstancedMesh(t.paint, mats.paint, cap);
    paint.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    const detail = new THREE.InstancedMesh(t.detail, detailMats, cap);
    detail.instanceMatrix = paint.instanceMatrix; // shared
    for (const m of [paint, detail]) { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    return { paint, detail, n: 0 };
  });

  // ---- lanes & cars
  const lanes = [];
  const addLane = (points, kind, closed = false, dir = 1) => {
    const lane = buildLane(points, { closed });
    if (!lane) return;
    lane.speed = (SPEED[kind] || 7) * (.88 + rand() * .24);
    lane.spacing = (SPACING[kind.replace('_link', '')] || 60) * (kind.endsWith('_link') ? 1.4 : 1);
    lane.dir = dir;
    lanes.push(lane);
  };
  const LANE_W = 3.3;
  for (const road of roads) {
    const kind = road.kind;
    if (!SPEED[kind]) continue;
    const pts = road.points;
    if (pts.length < 2) continue;
    const oneway = road.oneway === 'yes' || road.oneway === '1' || road.oneway === 'true' || road.oneway === '-1';
    const base = road.oneway === '-1' ? pts.slice().reverse() : pts;
    if (oneway) {
      const n = Math.max(1, Math.min(4, Math.round(road.width / LANE_W)));
      const w = road.width / n;
      for (let k = 0; k < n; k++) addLane(offsetPolyline(base, (k - (n - 1) / 2) * w), kind);
    } else {
      const per = Math.max(1, Math.min(3, Math.round(road.width / LANE_W / 2)));
      const w = road.width / 2 / per;
      for (let k = 0; k < per; k++) {
        const off = (k + .5) * w;
        addLane(offsetPolyline(base, off), kind);
        addLane(offsetPolyline(base.slice().reverse(), off), kind);
      }
    }
  }
  // Parked cars along the kerb of ordinary streets (stationary, facing the lane direction or against it).
  const parkedLanes = [];
  for (const road of roads) {
    if (!['secondary', 'tertiary', 'residential', 'unclassified'].includes(road.kind) || road.width < 6.5) continue;
    for (const side of [-1, 1]) {
      const lane = buildLane(offsetPolyline(road.points, side * (road.width / 2 - 1.15)));
      if (lane) { lane.speed = 0; lane.parked = true; lane.flip = side > 0; parkedLanes.push(lane); }
    }
  }
  if (roundabout) {
    // Right-hand traffic circulates counter-clockwise on the map.
    for (const off of roundabout.offsets) { addLane(offsetPolyline(roundabout.points, off), 'trunk', true); if (lanes.length) lanes[lanes.length - 1].keep = true; }
  }

  const WEIGHTS = [['sedan', .2], ['rio', .2], ['cerato', .14], ['picanto', .14], ['tucson', .14], ['pickup', .08]];
  const pickModel = (van, taxi) => {
    if (van) return rand() < .5 ? 'h1' : 'porter';
    if (taxi) return ['sedan', 'rio', 'cerato'][Math.floor(rand() * 3)];
    let t = rand() * WEIGHTS.reduce((a, w) => a + w[1], 0);
    for (const [k, w] of WEIGHTS) { t -= w; if (t <= 0) return k; }
    return 'sedan';
  };

  // Where a lane ends, cars continue onto a lane that starts nearby and does not double back: that is how they turn.
  const CELL = 14, startGrid = new Map(), cellOf = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
  const tangentAt = (lane, i) => { const a = Math.max(0, Math.min(lane.n - 2, i)); const dx = lane.xz[a * 2 + 2] - lane.xz[a * 2], dz = lane.xz[a * 2 + 3] - lane.xz[a * 2 + 1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
  for (const lane of lanes) {
    if (lane.closed) continue;
    const [tx, tz] = tangentAt(lane, 0); lane.t0 = [tx, tz];
    lane.t1 = tangentAt(lane, lane.n - 2);
    const k = cellOf(lane.xz[0], lane.xz[1]);
    (startGrid.get(k) || startGrid.set(k, []).get(k)).push(lane);
  }
  function successors(lane) {
    if (lane.next) return lane.next;
    const ex = lane.xz[(lane.n - 1) * 2], ez = lane.xz[(lane.n - 1) * 2 + 1], [tx, tz] = lane.t1, out = [];
    const cx = Math.floor(ex / CELL), cz = Math.floor(ez / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const c of startGrid.get((cx + a) + ',' + (cz + b)) || []) {
      if (c === lane) continue;
      const d = Math.hypot(c.xz[0] - ex, c.xz[1] - ez), dot = c.t0[0] * tx + c.t0[1] * tz;
      if (d < 9 && dot > -.2) out.push({ lane: c, w: dot + 1.05 });   // prefer going straight
    }
    return (lane.next = out);
  }
  function pickNext(lane) {
    const list = successors(lane);
    if (!list.length) return null;
    let t = rand() * list.reduce((a, c) => a + c.w, 0);
    for (const c of list) { t -= c.w; if (t <= 0) return c.lane; }
    return list[0].lane;
  }

  const cars = [], parkedCars = [];
  for (const lane of lanes) {
    const count = Math.max(1, Math.floor(lane.total / lane.spacing));
    const phase = rand() * lane.spacing;
    for (let i = 0; i < count; i++) {
      const roll = rand();
      let paint = PAINT[0][0];
      if (roll < .22) paint = TAXI;
      else {
        let t = rand() * PAINT.reduce((a, p) => a + p[1], 0);
        for (const p of PAINT) { t -= p[1]; if (t <= 0) { paint = p[0]; break; } }
      }
      const van = roll > .22 && roll < .3;
      cars.push({
        model: pickModel(van, paint === TAXI), lane, s: (phase + i * lane.spacing + (rand() - .5) * lane.spacing * .35 + lane.total) % lane.total,
        type: van ? 1 : 0, color: new THREE.Color(van ? 0xf0f0ec : paint),
        len: van ? 1 : .94 + rand() * .14, wid: 1, hgt: van ? 1 : .96 + rand() * .1
      });
    }
  }
  for (const lane of parkedLanes) {
    for (let d = 5 + rand() * 6; d < lane.total - 5; d += 6.2 + rand() * 7) {
      if (rand() > .42) continue;
      const van = rand() < .08;
      parkedCars.push({ model: pickModel(van, false), lane, s: d, type: van ? 1 : 0, color: new THREE.Color(van ? 0xf0f0ec : (rand() < .12 ? TAXI : PAINT[Math.floor(rand() * 7)][0])), len: van ? 1 : .94 + rand() * .14, wid: 1, hgt: van ? 1 : .96 + rand() * .1, flip: lane.flip !== (rand() < .1) });
    }
  }
  // The roundabout is the focal point, so its cars are always kept; the rest are a random sample.
  const pinned = cars.filter(c => c.lane.keep), rest = cars.filter(c => !c.lane.keep).sort(() => rand() - .5);
  const carsKept = pinned.concat(rest).slice(0, maxCars);
  const allCars = carsKept.concat(parkedCars);

  // ---- near-camera cars use the full Fleet Studio models; everything further away stays instanced
  const fleet = createFleet(THREE, mergeGeometries);
  const heroGroup = new THREE.Group(); scene.add(heroGroup);
  const heroPool = {}, HERO_MAX = 5, HERO_RANGE = 30, HERO_RANGE2 = HERO_RANGE * HERO_RANGE;
  const acquire = (car, taken) => {
    const list = heroPool[car.model] || (heroPool[car.model] = []);
    let e = car.hero && car.hero.model === car.model && !taken.has(car.hero) ? car.hero : null;
    if (!e) e = list.find(x => !x.busy && !taken.has(x));
    if (!e) {
      const inst = fleet.instantiate(car.model, '#' + car.color.getHexString());
      heroGroup.add(inst.obj);
      e = { inst, model: car.model, busy: false, car: null };
      list.push(e);
    }
    if (e.car !== car) { fleet.recolor(e.inst, '#' + car.color.getHexString()); e.car = car; }
    taken.add(e);
    return e;
  };
  let warm = 0;
  const warmKeys = Object.keys(fleet.SPECS);
  const warmNext = () => { if (warm < warmKeys.length) { try { fleet.template(warmKeys[warm++]); } catch (e) { console.warn('fleet warm-up', e); } setTimeout(warmNext, 60); } };
  setTimeout(warmNext, 1500);

  const WB = 2.7, TURN_RATE = 9, wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const range2 = range * range;
  const cand = [];
  function update(dt, camera) {
    const cx = camera.position.x, cz = camera.position.z;
    for (const t of types) t.n = 0;
    cand.length = 0;
    const damp = 1 - Math.exp(-dt * TURN_RATE), blendDecay = Math.exp(-dt * 1.6);
    for (const car of allCars) {
      let lane = car.lane;
      const moving = lane.speed > 0;
      if (moving) {
        car.s += lane.speed * dt;
        if (car.s >= lane.total) {
          const over = car.s - lane.total;
          const ex = lane.xz[(lane.n - 1) * 2], ez = lane.xz[(lane.n - 1) * 2 + 1];
          const nxt = lane.closed ? null : pickNext(lane);
          if (lane.closed) car.s = over;
          else if (nxt) { car.bx = (car.bx || 0) + ex - nxt.xz[0]; car.bz = (car.bz || 0) + ez - nxt.xz[1]; car.lane = lane = nxt; car.s = over; }
          else { car.s = over; car.th = undefined; car.bx = car.bz = 0; }
        }
        if (car.bx) { car.bx *= blendDecay; car.bz *= blendDecay; if (Math.abs(car.bx) + Math.abs(car.bz) < .01) car.bx = car.bz = 0; }
      }
      const i0 = Math.min(lane.n - 1, Math.floor(car.s / lane.step));
      const dx0 = lane.xz[i0 * 2] - cx, dz0 = lane.xz[i0 * 2 + 1] - cz;
      if (dx0 * dx0 + dz0 * dz0 > range2) { car.th = undefined; continue; }
      // two-axle pose: rear axle on the lane, front axle one wheelbase ahead; heading follows the axle line and is eased
      const r = sampleLane(lane, car.s); const rx = r.x, rz = r.z; let hx = r.dx, hz = r.dz, mx = rx, mz = rz;
      if (moving) {
        let s2 = car.s + WB; if (s2 >= lane.total) s2 = lane.closed ? s2 - lane.total : lane.total - 1e-3;
        const f = sampleLane(lane, s2);
        const ax = f.x - rx, az = f.z - rz, l = Math.hypot(ax, az);
        if (l > .5) { hx = ax / l; hz = az / l; mx = (rx + f.x) / 2; mz = (rz + f.z) / 2; }
      }
      if (car.flip) { hx = -hx; hz = -hz; }
      const target = Math.atan2(hz, hx);
      let dth = 0;
      if (car.th === undefined) car.th = target;
      else { dth = wrapAngle(target - car.th) * damp; car.th += dth; }
      const x = mx + (car.bx || 0), z = mz + (car.bz || 0);
      const ddx = x - cx, ddz = z - cz, d2 = ddx * ddx + ddz * ddz;
      const item = { car, x, z, th: car.th, dth, d2 };
      if (d2 < HERO_RANGE2) cand.push(item); else writeInstance(item);
    }
    // nearest cars get the detailed model
    cand.sort((a, b) => a.d2 - b.d2);
    const taken = new Set();
    for (const list of Object.values(heroPool)) for (const e of list) e.busy = false;
    for (let k = 0; k < cand.length; k++) {
      const it = cand[k], car = it.car;
      if (k >= HERO_MAX) { car.hero = null; writeInstance(it); continue; }
      const e = acquire(car, taken); e.busy = true; car.hero = e;
      const o = e.inst.obj, ds = car.lane.speed * dt;
      o.visible = true;
      o.position.set(it.x, groundY, it.z);
      o.rotation.y = Math.PI / 2 - it.th;
      if (car.lane.speed > 0 && dt > 0) {
        const curv = -it.dth / Math.max(ds, .02);
        const want = Math.max(-.55, Math.min(.55, Math.atan(e.inst.wheelbase * curv)));
        e.steer = (e.steer || 0) + (want - (e.steer || 0)) * (1 - Math.exp(-dt * 10));
        for (const w of e.inst.wheels) w.rotation.x += ds / e.inst.wheelR;
      } else e.steer = 0;
      for (const st of e.inst.steers) st.rotation.y = e.steer;
    }
    for (const list of Object.values(heroPool)) for (const e of list) if (!e.busy) { e.inst.obj.visible = false; e.car = e.car; }
    for (const t of types) {
      t.paint.count = t.detail.count = t.n;
      t.paint.instanceMatrix.needsUpdate = true;
      t.paint.instanceColor.needsUpdate = true;
    }
  }

  function writeInstance(it) {
    const car = it.car, t = types[car.type], i = t.n++;
    const a = t.paint.instanceMatrix.array, o = i * 16;
    const fx = Math.cos(it.th), fz = Math.sin(it.th);
    const sx = car.len, sy = car.hgt, sz = car.wid;
    a[o] = fx * sx; a[o + 1] = 0; a[o + 2] = fz * sx; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = -fz * sz; a[o + 9] = 0; a[o + 10] = fx * sz; a[o + 11] = 0;
    a[o + 12] = it.x; a[o + 13] = groundY; a[o + 14] = it.z; a[o + 15] = 1;
    const c = t.paint.instanceColor.array;
    c[i * 3] = car.color.r; c[i * 3 + 1] = car.color.g; c[i * 3 + 2] = car.color.b;
  }

  function setNight(on) {
    mats.head.emissiveIntensity = on ? 2.4 : .25;
    mats.tail.emissiveIntensity = on ? 1.6 : .55;
    fleet.setNight(on);
  }

  return { update, setNight, carCount: allCars.length, laneCount: lanes.length };
}

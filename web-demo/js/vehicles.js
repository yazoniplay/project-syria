// Traffic uses the exact Syrian Horizons Fleet Studio vehicle geometry at every distance.
// Close vehicles retain individual animated wheels and front steering; distant vehicles
// use instanced copies of the same baked models to keep the city performant.
import { createFleet } from './fleet.js';
import { buildLane, sampleLane, offsetPolyline } from './lanes.js';

// Exact eight paint swatches from the supplied Syrian Horizons Fleet Studio.
const PAINT = [
  0xc8cdd4, // Silver
  0xf1f2ef, // White
  0x1c1e24, // Obsidian
  0xe8b116, // Taxi Yellow
  0x731d26, // Burgundy
  0x1d4ed8, // Deep Blue
  0xbfa888, // Desert Sand
  0x4f5a44  // Olive
];
// All eight Fleet Studio vehicles participate equally in traffic. The sequence is
// deliberately balanced: every block of eight cars contains every model, and each
// model receives all eight paints before the cycle repeats.
const MODEL_KEYS = ['sedan', 'pickup', 'rio', 'cerato', 'picanto', 'tucson', 'porter', 'h1'];
let appearanceIndex = 0;
function nextAppearance(THREE) {
  const i = appearanceIndex++;
  return {
    model: MODEL_KEYS[i % MODEL_KEYS.length],
    color: new THREE.Color(PAINT[Math.floor(i / MODEL_KEYS.length) % PAINT.length])
  };
}

const SPEED = { motorway: 17, motorway_link: 11, trunk: 14, trunk_link: 10, primary: 12, primary_link: 9, secondary: 10, secondary_link: 8, tertiary: 8.5, tertiary_link: 7, residential: 6.5, unclassified: 6.5 };
const SPACING = { motorway: 20, trunk: 19, primary: 20, secondary: 25, tertiary: 30, residential: 48, unclassified: 48 };

export function createTraffic(THREE, mergeGeometries, scene, { roads, roundabout, rand, groundY = .05, maxCars = 1500, range = 420 }) {
  const fleet = createFleet(THREE, mergeGeometries);
  const types = Object.create(null);
  const getType = key => types[key] || (types[key] = {
    parts: fleet.trafficParts(key, Math.max(maxCars, allCars.length), scene), n: 0
  });
  const transform = new THREE.Object3D();

  // ---- lanes & cars
  const lanes = [];
  const addLane = (points, kind, closed = false, dir = 1) => {
    const lane = buildLane(points, { closed });
    if (!lane) return;
    lane.speed = (SPEED[kind] || 7) * (.88 + rand() * .24);
    lane.spacing = (SPACING[kind.replace('_link', '')] || 60) * (kind.endsWith('_link') ? 1.5 : 1.18);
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
    // Each circulating lane is a continuous loop. Road approaches are explicitly
    // attached to the nearest point on the ring, and exits branch back onto real lanes.
    for (const off of roundabout.offsets) { addLane(offsetPolyline(roundabout.points, off), 'trunk', true); if (lanes.length) lanes[lanes.length - 1].keep = true; }
  }

  const ringLanes = lanes.filter(l => l.keep);
  const nearestOnLane = (lane, point) => {
    let best = Infinity, bestS = 0;
    for (let i = 0; i < lane.n; i++) {
      const dx = lane.xz[i * 2] - point.x, dz = lane.xz[i * 2 + 1] - point.z, d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; bestS = i * lane.step; }
    }
    return { d: Math.sqrt(best), s: bestS };
  };
  // Match each incoming road end and outgoing road start to the closest circulating
  // lane. This prevents cars from reaching the circle and snapping back to the road start.
  if (ringLanes.length) {
    for (const lane of lanes) {
      if (lane.keep) continue;
      const end = { x: lane.xz[(lane.n - 1) * 2], z: lane.xz[(lane.n - 1) * 2 + 1] };
      const entry = ringLanes.map(r => ({ lane: r, ...nearestOnLane(r, end) })).sort((a,b) => a.d-b.d)[0];
      if (entry && entry.d < 27) lane.ringEntry = { lane: entry.lane, s: entry.s };
      const start = { x: lane.xz[0], z: lane.xz[1] };
      const exit = ringLanes.map(r => ({ lane: r, ...nearestOnLane(r, start) })).sort((a,b) => a.d-b.d)[0];
      if (exit && exit.d < 27) (exit.lane.exits || (exit.lane.exits = [])).push({ lane, s: exit.s });
    }
  }

  // Where a lane ends, cars continue onto a lane that starts nearby and does not double back.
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

  // Road controls are placed only where several mapped lane ends meet.
  // Major approaches receive timed traffic lights; smaller approaches get stop signs.
  let trafficTime = 0;
  const signalMeshes = [];
  const stopMat = new THREE.MeshStandardMaterial({ color: 0xc9222a, roughness: .68 });
  const signWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 });
  const signalHousing = new THREE.MeshStandardMaterial({ color: 0x20272b, roughness: .62, metalness: .25 });
  const signalRed = new THREE.MeshStandardMaterial({ color: 0x501114, emissive: 0x260000 });
  const signalAmber = new THREE.MeshStandardMaterial({ color: 0x59400c, emissive: 0x241400 });
  const signalGreen = new THREE.MeshStandardMaterial({ color: 0x124c2b, emissive: 0x001d08 });
  const signalOff = new THREE.MeshStandardMaterial({ color: 0x171b1e, emissive: 0x050505 });
  const signalLamps = [];
  const stopCanvas = document.createElement('canvas'); stopCanvas.width=256; stopCanvas.height=256;
  const stopCtx = stopCanvas.getContext('2d'); stopCtx.fillStyle='#ffffff'; stopCtx.font='900 72px Arial'; stopCtx.textAlign='center'; stopCtx.textBaseline='middle'; stopCtx.fillText('STOP',128,128);
  const stopTexture = new THREE.CanvasTexture(stopCanvas); stopTexture.colorSpace=THREE.SRGBColorSpace;
  const stopFaceMat = new THREE.MeshBasicMaterial({ map: stopTexture, transparent: true, side: THREE.DoubleSide });
  const endpointList = lanes.filter(l => !l.keep).map(l => ({
    lane: l, x: l.xz[(l.n - 1) * 2], z: l.xz[(l.n - 1) * 2 + 1]
  }));
  const builtControls = new Set();
  for (const end of endpointList) {
    const nearby = endpointList.filter(other => other !== end && Math.hypot(other.x-end.x, other.z-end.z) < 14);
    if (nearby.length < 2 || builtControls.has(end.lane)) continue;
    const lane = end.lane;
    // Do not put stop controls on the roundabout entries themselves.
    if (lane.ringEntry) continue;
    const major = lane.speed >= 9.5;
    lane.control = { type: major ? 'signal' : 'stop', phase: major ? (Math.abs(lane.t1[0]) > Math.abs(lane.t1[1]) ? 0 : 9) : 0 };
    builtControls.add(lane);
    const p = sampleLane(lane, Math.max(0, lane.total - 12));
    const side = { x: -lane.t1[1], z: lane.t1[0] };
    const sx = p.x + side.x * 4.2, sz = p.z + side.z * 4.2;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.075,.095,3.2,7), signalHousing);
    pole.position.set(sx,1.6,sz); scene.add(pole);
    if (major) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(.48,1.28,.42), signalHousing);
      head.position.set(sx,3.55,sz); scene.add(head);
      const bulbs = [];
      for (let i=0;i<3;i++) {
        const mat = [signalRed,signalAmber,signalGreen][i];
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(.145,10,8),mat);
        bulb.position.set(sx,3.96-i*.4,sz+.225); scene.add(bulb); bulbs.push(bulb);
      }
      signalLamps.push({ lane, bulbs });
    } else {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(.62,.62,.13,8), stopMat);
      plate.rotation.x = Math.PI/2; plate.rotation.z = Math.PI/8;
      plate.position.set(sx,3.0,sz); scene.add(plate);
      const lettering = new THREE.Mesh(new THREE.PlaneGeometry(.92,.72),stopFaceMat);
      lettering.position.set(sx,3.0,sz+.085); scene.add(lettering);
    }
    // Zebra crossing immediately before the stop line.
    const cross = sampleLane(lane, Math.max(0,lane.total-15));
    const yaw = Math.atan2(-lane.t1[1],lane.t1[0]) + Math.PI/2;
    for (let stripe=0;stripe<7;stripe++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(.34,.035,7.2),signWhite);
      mesh.position.set(cross.x+lane.t1[0]*(stripe-3)*.72,.085,cross.z+lane.t1[1]*(stripe-3)*.72);
      mesh.rotation.y=yaw; scene.add(mesh);
    }
  }

  const cars = [], parkedCars = [];
  for (const lane of lanes) {
    const count = Math.floor(lane.total / lane.spacing);
    const phase = rand() * lane.spacing;
    for (let i = 0; i < count; i++) {
      const appearance = nextAppearance(THREE);
      cars.push({
        model: appearance.model, lane, s: (phase + i * lane.spacing + (rand() - .5) * lane.spacing * .35 + lane.total) % lane.total,
        type: appearance.model === 'h1' || appearance.model === 'porter' ? 1 : 0,
        color: appearance.color,
        len: 1, wid: 1, hgt: 1
      });
    }
  }
  for (const lane of parkedLanes) {
    for (let d = 7 + rand() * 7; d < lane.total - 7; d += 10 + rand() * 9) {
      if (rand() > .24) continue;
      const appearance = nextAppearance(THREE);
      parkedCars.push({
        model: appearance.model, lane, s: d,
        type: appearance.model === 'h1' || appearance.model === 'porter' ? 1 : 0,
        color: appearance.color, len: 1, wid: 1, hgt: 1,
        flip: lane.flip !== (rand() < .1)
      });
    }
  }
  // The roundabout is the focal point, so its cars are always kept; the rest are a random sample.
  const pinned = cars.filter(c => c.lane.keep), rest = cars.filter(c => !c.lane.keep).sort(() => rand() - .5);
  const carsKept = pinned.concat(rest).slice(0, maxCars);
  const allCars = carsKept.concat(parkedCars);
  const modelCounts = Object.fromEntries(MODEL_KEYS.map(key => [key, allCars.filter(car => car.model === key).length]));
  const paintCounts = Object.fromEntries(PAINT.map((hex, i) => [['Silver','White','Obsidian','Taxi Yellow','Burgundy','Deep Blue','Desert Sand','Olive'][i], allCars.filter(car => car.color.getHex() === hex).length]));
  console.info('Fleet Studio traffic — all 8 models:', modelCounts, 'all 8 paints:', paintCounts);

  // ---- near-camera cars use the full Fleet Studio models; everything further away stays instanced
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

  const TURN_RATE = 3.8, MAX_TURN_RATE = 1.65;
  const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));
  const range2 = range * range;
  const cand = [];
  function update(dt, camera) {
    const cx = camera.position.x, cz = camera.position.z;
    for (const t of Object.values(types)) t.n = 0;
    cand.length = 0;
    trafficTime += dt;
    const blendDecay = Math.exp(-dt * 1.6);
    // Per-lane headway control: cars brake before reaching the vehicle ahead instead
    // of occupying the same coordinates. The circular distance also works on the ring.
    const occupied = new Map();
    for (const car of allCars) {
      if (car.lane.speed <= 0) continue;
      let list = occupied.get(car.lane); if (!list) occupied.set(car.lane, list = []);
      list.push(car);
    }
    for (const list of occupied.values()) list.sort((a,b) => a.s-b.s);
    for (const car of allCars) {
      let lane = car.lane;
      const moving = lane.speed > 0;
      let velocity = lane.speed;
      if (moving) {
        const list = occupied.get(lane) || [];
        const at = list.indexOf(car);
        if (lane.control) {
          const remaining = lane.total - car.s;
          if (lane.control.type === 'signal') {
            const phase = (trafficTime + lane.control.phase) % 18;
            const red = phase >= 9;
            if (red && remaining < 13) velocity = Math.min(velocity, Math.max(0,(remaining-5)*1.25));
          } else {
            if (remaining < 8 && !car.stopServed) { car.stopServed = true; car.stopUntil = trafficTime + 1.45; }
            if (car.stopServed && trafficTime < car.stopUntil) velocity = 0;
            if (remaining > 12) car.stopServed = false;
          }
        }
        if (list.length > 1 && at >= 0) {
          const ahead = list[(at + 1) % list.length];
          let gap = ahead.s - car.s; if (gap < -0.001) gap += lane.total;
          const safeGap = car.length || 8.5;
          if (gap < safeGap + 3) velocity = Math.min(velocity, Math.max(0, (gap-safeGap) * 1.05));
        }
        // Ring exits are real route choices. Leave at the first available exit ahead,
        // never teleport back to the road's beginning.
        if (lane.keep && lane.exits && lane.exits.length) {
          const options = lane.exits.filter(e => e.lane !== car.entryLane).map(e => {
            let d = e.s - car.s; if (d <= 0) d += lane.total; return { ...e, d };
          }).sort((a,b) => a.d-b.d);
          const chosen = options[0];
          if (chosen && chosen.d < Math.max(2.5, velocity*dt+1.2)) {
            car.lane = lane = chosen.lane; car.s = Math.max(0, chosen.d > 0 ? 0 : chosen.d);
            car.entryLane = null; car.stopServed = false; car.bx = car.bz = 0;
          }
        }
        if (car.lane === lane && car.s + velocity * dt >= lane.total) {
          const over = car.s + velocity * dt - lane.total;
          const ex = lane.xz[(lane.n - 1) * 2], ez = lane.xz[(lane.n - 1) * 2 + 1];
          if (lane.closed) car.s = (car.s + velocity * dt) % lane.total;
          else if (lane.ringEntry) {
            const entry = lane.ringEntry; car.entryLane = lane; car.lane = lane = entry.lane;
            car.s = (entry.s + over) % lane.total; car.stopServed = false; car.bx = car.bz = 0;
          } else {
            const nxt = pickNext(lane);
            if (nxt) { car.bx = (car.bx || 0) + ex - nxt.xz[0]; car.bz = (car.bz || 0) + ez - nxt.xz[1]; car.lane = lane = nxt; car.s = over; car.stopServed = false; }
            else { car.s = over % lane.total; car.stopServed = false; car.bx = car.bz = 0; }
          }
        } else if (car.lane === lane) car.s += velocity * dt;
        if (car.bx) { car.bx *= blendDecay; car.bz *= blendDecay; if (Math.abs(car.bx) + Math.abs(car.bz) < .01) car.bx = car.bz = 0; }
      }
      const i0 = Math.min(lane.n - 1, Math.floor(car.s / lane.step));
      const dx0 = lane.xz[i0 * 2] - cx, dz0 = lane.xz[i0 * 2 + 1] - cz;
      // Keep heading current even while culled, so a car never reappears with stale steering.
      const r = sampleLane(lane, car.s); const rx = r.x, rz = r.z; let hx = r.dx, hz = r.dz, mx = rx, mz = rz;
      const spec = fleet.SPECS[car.model];
      const wheelbase = spec.frontWheelZ - spec.rearWheelZ;
      if (moving) {
        let s2 = car.s + wheelbase; if (s2 >= lane.total) s2 = lane.closed ? s2 - lane.total : lane.total - 1e-3;
        const f = sampleLane(lane, s2);
        const ax = f.x - rx, az = f.z - rz, l = Math.hypot(ax, az);
        if (l > .5) { hx = ax / l; hz = az / l; mx = (rx + f.x) / 2; mz = (rz + f.z) / 2; }
      }
      if (car.flip) { hx = -hx; hz = -hz; }
      const target = Math.atan2(hz, hx);
      let dth = 0;
      if (car.th === undefined) car.th = target;
      else {
        const delta = wrapAngle(target - car.th);
        dth = delta * (1 - Math.exp(-dt * TURN_RATE));
        const maxStep = MAX_TURN_RATE * dt;
        dth = Math.max(-maxStep, Math.min(maxStep, dth));
        car.th = wrapAngle(car.th + dth);
      }
      if (dx0 * dx0 + dz0 * dz0 > range2) continue;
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
    for (const item of signalLamps) {
      const phase = (trafficTime + item.lane.control.phase) % 18;
      const active = phase < 7.5 ? 2 : phase < 9 ? 1 : phase < 16.5 ? 0 : 1;
      item.bulbs.forEach((bulb,i) => {
        bulb.material = i === active ? [signalRed,signalAmber,signalGreen][i] : signalOff;
        bulb.scale.setScalar(i === active ? 1.12 : .78);
      });
    }
    for (const t of Object.values(types)) for (const part of t.parts) {
      part.mesh.count = t.n;
      part.mesh.instanceMatrix.needsUpdate = true;
      if (part.paint && part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
    }
  }

  function writeInstance(it) {
    const car = it.car, t = getType(car.model), i = t.n++;
    transform.position.set(it.x, groundY, it.z);
    transform.rotation.set(0, Math.PI / 2 - it.th, 0);
    transform.scale.set(1, 1, 1);
    transform.updateMatrix();
    for (const part of t.parts) {
      part.mesh.setMatrixAt(i, transform.matrix);
      if (part.paint && part.mesh.instanceColor) {
        const a = part.mesh.instanceColor.array, o = i * 3;
        a[o] = car.color.r; a[o + 1] = car.color.g; a[o + 2] = car.color.b;
      }
    }
  }

  function setNight(on) { fleet.setNight(on); }

  return { update, setNight, carCount: allCars.length, laneCount: lanes.length };
}

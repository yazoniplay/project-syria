// Cars, taxis and minibuses driving the road lanes (right-hand traffic).
// Each vehicle type is two InstancedMeshes sharing one matrix buffer: the paint
// (tinted per instance) and the detail parts (glass, tyres, lights), so the
// glass never picks up the body colour.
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
        lane, s: (phase + i * lane.spacing + (rand() - .5) * lane.spacing * .35 + lane.total) % lane.total,
        type: van ? 1 : 0, color: new THREE.Color(van ? 0xf0f0ec : paint),
        len: van ? 1 : .94 + rand() * .14, wid: 1, hgt: van ? 1 : .96 + rand() * .1
      });
    }
  }
  for (const lane of parkedLanes) {
    for (let d = 5 + rand() * 6; d < lane.total - 5; d += 6.2 + rand() * 7) {
      if (rand() > .42) continue;
      const van = rand() < .08;
      parkedCars.push({ lane, s: d, type: van ? 1 : 0, color: new THREE.Color(van ? 0xf0f0ec : (rand() < .12 ? TAXI : PAINT[Math.floor(rand() * 7)][0])), len: van ? 1 : .94 + rand() * .14, wid: 1, hgt: van ? 1 : .96 + rand() * .1, flip: lane.flip !== (rand() < .1) });
    }
  }
  // The roundabout is the focal point, so its cars are always kept; the rest are a random sample.
  const pinned = cars.filter(c => c.lane.keep), rest = cars.filter(c => !c.lane.keep).sort(() => rand() - .5);
  const carsKept = pinned.concat(rest).slice(0, maxCars);
  const allCars = carsKept.concat(parkedCars);

  const range2 = range * range;
  function update(dt, camera) {
    const cx = camera.position.x, cz = camera.position.z;
    for (const t of types) t.n = 0;
    for (const car of allCars) {
      const lane = car.lane;
      car.s += lane.speed * dt;
      if (car.s >= lane.total) car.s -= lane.total;
      const dx0 = lane.xz[Math.min(lane.n - 1, Math.floor(car.s / lane.step)) * 2] - cx;
      const dz0 = lane.xz[Math.min(lane.n - 1, Math.floor(car.s / lane.step)) * 2 + 1] - cz;
      if (dx0 * dx0 + dz0 * dz0 > range2) continue;
      const p = sampleLane(lane, car.s);
      const fl = car.flip ? -1 : 1;
      const t = types[car.type], i = t.n++;
      const a = t.paint.instanceMatrix.array, o = i * 16;
      const sx = car.len, sy = car.hgt, sz = car.wid;
      a[o] = p.dx * sx * fl; a[o + 1] = 0; a[o + 2] = p.dz * sx * fl; a[o + 3] = 0;
      a[o + 4] = 0; a[o + 5] = sy; a[o + 6] = 0; a[o + 7] = 0;
      a[o + 8] = -p.dz * sz * fl; a[o + 9] = 0; a[o + 10] = p.dx * sz * fl; a[o + 11] = 0;
      a[o + 12] = p.x; a[o + 13] = groundY; a[o + 14] = p.z; a[o + 15] = 1;
      const c = t.paint.instanceColor.array;
      c[i * 3] = car.color.r; c[i * 3 + 1] = car.color.g; c[i * 3 + 2] = car.color.b;
    }
    for (const t of types) {
      t.paint.count = t.detail.count = t.n;
      t.paint.instanceMatrix.needsUpdate = true;
      t.paint.instanceColor.needsUpdate = true;
    }
  }

  function setNight(on) {
    mats.head.emissiveIntensity = on ? 2.4 : .25;
    mats.tail.emissiveIntensity = on ? 1.6 : .55;
  }

  return { update, setNight, carCount: allCars.length, laneCount: lanes.length };
}

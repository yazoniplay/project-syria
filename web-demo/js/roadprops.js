// Road furniture placed from the junction network, using the exact Traffic & Street Props Studio assets
// (js/streetprops.js): zebra crossings, stop signs, yield signs, pedestrian warning signs, traffic-light poles and
// mast-arm rigs, pedestrian signals and signal controller cabinets.
//
// Every asset is built once by the studio code, flattened per material and drawn with InstancedMesh.
// The signal lenses are the studio's own lamp discs; they are drawn from separate "lit" and "unlit" instance sets,
// so each junction shows the state that sim.signal() reports for its arm and the cars obey the same state.
import { createStreetProps } from './streetprops.js';

const FACE_DOWN = (d) => Math.atan2(d.x, d.z);
const GROUND = .045;

function along(T, d) {
  let acc = 0;
  for (let i = 1; i < T.length; i++) {
    const l = Math.hypot(T[i].x - T[i - 1].x, T[i].z - T[i - 1].z);
    if (acc + l >= d || i === T.length - 1) {
      const t = l > 0 ? Math.min(1, Math.max(0, (d - acc) / l)) : 0;
      return { x: T[i - 1].x + (T[i].x - T[i - 1].x) * t, z: T[i - 1].z + (T[i].z - T[i - 1].z) * t };
    }
    acc += l;
  }
  return { x: T[0].x, z: T[0].z };
}

export function createRoadProps(THREE, mergeGeometries, scene, renderer, { net, sim, roads, terrain = null, groundY = GROUND }) {
  const studio = createStreetProps(THREE, renderer);
  studio.state.env = 'daylight';   // no studio floor glow pools

  // ---------- placements
  const places = {};           // id -> [{x,z,rotY,sx,y,arm,cr,kind}]
  const put = (id, x, z, rotY, extra = {}) => { (places[id] || (places[id] = [])).push({ x, z, rotY, sx: 1, ...extra }); };

  // Road-surface test, so poles and signs never stand on tarmac: distance from (x,z) to the nearest carriageway edge.
  const segs = [];
  for (const r of roads || []) {
    const P = r.points, hw = r.width / 2;
    for (let i = 1; i < P.length; i++) {
      const ax = P[i - 1].x, az = P[i - 1].z, bx = P[i].x, bz = P[i].z;
      segs.push({ ax, az, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2 || 1, hw,
        x0: Math.min(ax, bx) - hw, x1: Math.max(ax, bx) + hw, z0: Math.min(az, bz) - hw, z1: Math.max(az, bz) + hw });
    }
  }
  const CELL = 64, grid = new Map();
  segs.forEach((sg, i) => {
    for (let gx = Math.floor(sg.x0 / CELL); gx <= Math.floor(sg.x1 / CELL); gx++)
      for (let gz = Math.floor(sg.z0 / CELL); gz <= Math.floor(sg.z1 / CELL); gz++) {
        const k = gx * 100003 + gz; (grid.get(k) || grid.set(k, []).get(k)).push(i);
      }
  });
  const roadGap = (x, z) => {
    let best = 1e9;
    for (const i of grid.get(Math.floor(x / CELL) * 100003 + Math.floor(z / CELL)) || []) {
      const sg = segs[i];
      if (x < sg.x0 - 8 || x > sg.x1 + 8 || z < sg.z0 - 8 || z > sg.z1 + 8) continue;
      const u = Math.max(0, Math.min(1, ((x - sg.ax) * sg.dx + (z - sg.az) * sg.dz) / sg.l2));
      best = Math.min(best, Math.hypot(x - (sg.ax + sg.dx * u), z - (sg.az + sg.dz * u)) - sg.hw);
    }
    return best;
  };
  const MARGIN = .55;
  // Try the wanted lateral offset, then step further out until clear of every road (own road included).
  const place = (id, p, rotY, extra) => {
    for (let k = 0; k < 6; k++) {
      const off = p.side + Math.sign(p.side) * k * .9, x = p.x + p.nx * off, z = p.z + p.nz * off;
      if (roadGap(x, z) > MARGIN) { put(id, x, z, rotY, extra); return true; }
    }
    return false;
  };
  const at = (arm, dist, side) => {
    const q = along(arm.T, Math.max(1, dist)), d = arm.dir;
    return { x: q.x, z: q.z, nx: d.z, nz: -d.x, side };
  };

  const taken = [];   // spacing guard for signs
  const room = (x, z, r) => taken.every(t => Math.hypot(t.x - x, t.z - z) > r);
  const mark = (x, z) => taken.push({ x, z });

  for (const n of net.nodes) {
    if (n.type === 'join') continue;
    const stopD = n.D - 4.2;   // stop line, measured from the node centre along each arm
    let named = false;
    for (const arm of n.arms) {
      if (arm.edge.tlen < 9 || arm.edge.road.under) continue;
      const d = arm.dir, rotY = FACE_DOWN(d), inbound = arm.inLanes.length > 0;
      const kerb = arm.hw + .9;
      if (inbound) {
        if (n.control === 'signal') {
          if (arm.inLanes.length >= 2) place('traffic_light_gantry', at(arm, stopD - 1.2, arm.hw + 1.1), rotY, { arm });
          else place('traffic_light_pole', at(arm, stopD - 1.0, kerb), rotY, { arm });
        } else if (arm.stop) place('stop_sign', at(arm, stopD - .8, kerb), rotY);
        else if (n.control === 'ring') place('yield_sign', at(arm, stopD - .8, kerb), rotY);
        else if (arm.crossing) place('ped_sign', at(arm, stopD - 7, kerb), rotY);
        // speed limit on the way in, once per approach of a real road
        if (arm.edge.tlen > 34 && arm.rank >= 2 && n.control !== 'ring') {
          const p = at(arm, stopD - 16, kerb + .2), x = p.x + p.nx * p.side, z = p.z + p.nz * p.side;
          if (room(x, z, 7) && place('speed_sign', p, rotY)) mark(x, z);
        }
        // street-name blade, one per mapped junction, on the busiest approach
        if (!named && n.control !== 'ring' && arm.rank >= 2) {
          const p = at(arm, stopD - 3.4, kerb + .1), x = p.x + p.nx * p.side, z = p.z + p.nz * p.side;
          if (room(x, z, 3) && place('street_sign', p, rotY)) { named = true; mark(x, z); }
        }
      } else if (arm.outLanes.length && n.control !== 'ring') {
        // one-way road leaving the junction: no entry for anyone driving the wrong way into it
        place('no_entry_sign', at(arm, n.D + 1.2, -(arm.hw + .9)), FACE_DOWN({ x: -d.x, z: -d.z }));
      }
    }
    if (n.control === 'signal') {
      const a = n.arms.find(x => x.inLanes.length && x.edge.tlen >= 9 && !x.edge.road.under);
      if (a) place('control_box', at(a, n.D + 3.5, a.hw + 2.6), FACE_DOWN(a.dir) + Math.PI);
    }
  }

  // bus shelters and bollards along the longer mapped roads, outside the junction boxes
  for (const e of net.edges) {
    if (!e.T || e.tlen < 70 || e.road.rank < 2 || e.road.under) continue;
    const dN = Math.max(e.a ? e.a.D : 0, e.b ? e.b.D : 0) + 12;
    if (e.tlen < dN * 2 + 10) continue;
    const mid = along(e.T, e.tlen * (.35 + ((e.id * 37) % 30) / 100));
    const q = along(e.T, e.tlen * (.35 + ((e.id * 37) % 30) / 100) + 1), L = Math.hypot(q.x - mid.x, q.z - mid.z) || 1;
    const tx = (q.x - mid.x) / L, tz = (q.z - mid.z) / L, rx = tz, rz = -tx, hw = e.road.width / 2;   // right of travel along a->b
    const side = (e.id % 2 ? 1 : -1);
    const px = mid.x + rx * side * (hw + 2.4), pz = mid.z + rz * side * (hw + 2.4);
    if (roadGap(px, pz) > 1.6 && room(px, pz, 40)) {
      // the shelter's open front (+Z) looks at the carriageway
      put('bus_stop', px, pz, Math.atan2(-rx * side, -rz * side), {});
      mark(px, pz);
    }
  }

  const zebraSpots = [];
  for (const cr of net.crossings) {
    if (cr.arm.edge.tlen < 9 || cr.arm.edge.road.under) { cr.noZebra = true; continue; }
    const arm = cr.arm;
    const ux = cr.bx - cr.ax, uz = cr.bz - cr.az, width = Math.hypot(ux, uz) - 1.8;   // kerb to kerb
    if (width < 3) continue;
    const cx = (cr.ax + cr.bx) / 2, cz = (cr.az + cr.bz) / 2;
    if (!zebraSpots.every(q => Math.hypot(q.x - cx, q.z - cz) > 5.5)) { cr.noZebra = true; continue; }   // oblique junctions: neighbouring crossings would overlap
    zebraSpots.push({ x: cx, z: cz });
    // asset: width along local +X, stop line on local +Z (the oncoming side of this arm)
    const rotY = FACE_DOWN(arm.dir);
    const copies = Math.max(1, Math.round(width / 6.4)), step = width / copies, lx = ux / (width + 1.8), lz = uz / (width + 1.8);
    for (let k = 0; k < copies; k++) {
      const o = (k - (copies - 1) / 2) * step;
      put('zebra_crossing', cx + lx * o, cz + lz * o, rotY, { sx: step / 6.4, y: .035, tilt: true });
    }
    if (arm.node.control === 'signal') {
      // pedestrian signals on each kerb at the stop-line end of the stripes, facing across to the far kerb
      const L = { x: cr.ax - lx * .5 + arm.dir.x * 1.9, z: cr.az - lz * .5 + arm.dir.z * 1.9 }, R = { x: cr.bx + lx * .5 + arm.dir.x * 1.9, z: cr.bz + lz * .5 + arm.dir.z * 1.9 };
      put('ped_signal', L.x, L.z, Math.atan2(R.x - L.x, R.z - L.z), { arm, cr });
      put('ped_signal', R.x, R.z, Math.atan2(L.x - R.x, L.z - R.z), { arm, cr });
    }
  }

  // ---------- bake each asset: flatten per material, keep the studio's lamp lenses as dynamic parts
  const matKey = m => [m.color.getHexString(), m.map ? m.map.uuid : '-', m.roughness.toFixed(2), m.metalness.toFixed(2), m.flatShading ? 1 : 0,
    m.side, m.emissive.getHex(), m.emissiveIntensity.toFixed(2), m.transparent ? m.opacity : 1].join('|');
  const dyn = [];   // { place, kind, onMesh, offMesh, matrix(local)} handled per frame
  const dynSets = [];
  const tmpM = new THREE.Matrix4(), tmpP = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpPos = new THREE.Vector3();
  const euler = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0), tiltN = new THREE.Vector3(), tiltQ = new THREE.Quaternion();
  const placeMatrix = (p, out) => {
    tmpPos.set(p.x, (p.y ?? 0) + groundY + (terrain ? terrain(p.x, p.z) : 0), p.z);
    tmpQ.setFromEuler(euler.set(0, p.rotY, 0));
    if (terrain && p.tilt) {
      // flat markings lie in the terrain's tangent plane, like the road surface they sit on
      const e = 1.5, gx = (terrain(p.x + e, p.z) - terrain(p.x - e, p.z)) / (2 * e), gz = (terrain(p.x, p.z + e) - terrain(p.x, p.z - e)) / (2 * e);
      tmpQ.premultiply(tiltQ.setFromUnitVectors(UP, tiltN.set(-gx, 1, -gz).normalize()));
    }
    tmpS.set(p.sx || 1, 1, 1);
    return out.compose(tmpPos, tmpQ, tmpS);
  };
  const staticMeshes = [];

  for (const id of Object.keys(places)) {
    const list = places[id];
    const root = studio.build(id, { isTemp: false });
    const handles = studio.takeHandles();
    root.updateMatrixWorld(true);
    const dynMats = new Map();   // material -> { kind, on, off }
    for (const h of handles.signals) {
      if (h.type === 'vehicle') {
        for (const key of ['red', 'yellow', 'green']) {
          const ref = h[key];
          const on = ref.mat.clone(); on.color.setHex(ref.onCol); on.emissiveIntensity = 2.1;
          const off = ref.mat.clone(); off.color.setHex(ref.offCol); off.emissiveIntensity = 0;
          dynMats.set(ref.mat, { kind: key, on, off });
        }
      } else {
        const mk = (mat, kind) => {
          const on = mat.clone(); on.emissiveIntensity = 1.8;
          const off = mat.clone(); off.emissiveIntensity = 0;
          dynMats.set(mat, { kind, on, off });
        };
        mk(h.stopMat, 'pedstop'); mk(h.walkMat, 'pedwalk');
      }
    }
    // static geometry grouped by material key
    const groups = new Map();
    const dynMeshes = [];
    root.traverse(o => {
      if (!o.isMesh) return;
      const info = dynMats.get(o.material);
      if (info) { dynMeshes.push({ mesh: o, info }); return; }
      if (o.name === 'ContactShadow' || (o.material.map && o.material.map.isCanvasTexture && o.material.transparent && o.material.depthWrite === false && false)) return;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(o.matrixWorld);
      const k = matKey(o.material);
      const grp = groups.get(k) || groups.set(k, { material: o.material, geos: [] }).get(k);
      grp.geos.push(g);
    });
    for (const grp of groups.values()) {
      const geometry = mergeGeometries(grp.geos, false);
      let material = grp.material;
      if (id === 'zebra_crossing') {
        // painted on the road: pull it in front of the road, pavement and marking layers (which use -2..-4)
        material = material.clone();
        material.polygonOffset = true; material.polygonOffsetFactor = -8; material.polygonOffsetUnits = -8;
      }
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      mesh.frustumCulled = false;
      list.forEach((p, i) => mesh.setMatrixAt(i, placeMatrix(p, tmpM)));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.castShadow = false; mesh.receiveShadow = false;
      scene.add(mesh);
      staticMeshes.push(mesh);
    }
    // lamp lenses: one lit and one unlit InstancedMesh per lens in the template
    for (const d of dynMeshes) {
      const geometry = d.mesh.geometry;
      const lit = new THREE.InstancedMesh(geometry, d.info.on, list.length);
      const unlit = new THREE.InstancedMesh(geometry, d.info.off, list.length);
      for (const m of [lit, unlit]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
      dynSets.push({ list, local: d.mesh.matrixWorld.clone(), kind: d.info.kind, lit, unlit });
    }
  }

  // ---------- per-frame lamp states
  const sg = {};
  const states = new Map();   // placement -> {state:'red'|..., ped}
  function lampState(p, kind) {
    if (!p.arm) return true;                       // not a signal: always show lens as its default (unlit)
    const s = sim.signal(p.arm, sg);
    if (kind === 'red') return s.state === 0;
    if (kind === 'yellow') return s.state === 1;
    if (kind === 'green') return s.state === 2;
    const stopped = s.state !== 0 || s.sinceRed <= 1.2;
    const walk = !stopped && s.untilGreen > 7;
    const flash = !stopped && !walk;
    const blink = Math.floor(performance.now() / 260) % 2 === 0;
    if (kind === 'pedwalk') return walk;
    return stopped || (flash && blink);
  }
  const m4 = new THREE.Matrix4();
  function update() {
    for (const set of dynSets) {
      let on = 0, off = 0;
      for (const p of set.list) {
        placeMatrix(p, tmpP);
        m4.multiplyMatrices(tmpP, set.local);
        if (lampState(p, set.kind)) set.lit.setMatrixAt(on++, m4); else set.unlit.setMatrixAt(off++, m4);
      }
      set.lit.count = on; set.unlit.count = off;
      set.lit.instanceMatrix.needsUpdate = true; set.unlit.instanceMatrix.needsUpdate = true;
    }
  }
  const counts = {}; for (const id of Object.keys(places)) counts[id] = places[id].length;
  console.info('Road props:', counts, 'draw sets', staticMeshes.length + dynSets.length * 2);
  return { update, counts, places };
}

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

export function createRoadProps(THREE, mergeGeometries, scene, renderer, { net, sim, groundY = GROUND }) {
  const studio = createStreetProps(THREE, renderer);
  studio.state.env = 'daylight';   // no studio floor glow pools

  // ---------- placements
  const places = {};           // id -> [{x,z,rotY,sx,y,arm,cr,kind}]
  const put = (id, x, z, rotY, extra = {}) => { (places[id] || (places[id] = [])).push({ x, z, rotY, sx: 1, ...extra }); };

  for (const n of net.nodes) {
    if (n.type === 'join') continue;
    for (const arm of n.arms) {
      if (!arm.inLanes.length || arm.edge.tlen < 9) continue;
      const d = arm.dir, rotY = FACE_DOWN(d);
      const right = { x: d.z, z: -d.x };            // right-hand side of traffic coming toward the junction
      const spot = (dist, side) => { const p = along(arm.T, dist); return { x: p.x + right.x * side, z: p.z + right.z * side }; };
      if (n.control === 'signal') {
        if (arm.inLanes.length >= 2) {
          const p = spot(5.6, arm.hw + 1.1);
          put('traffic_light_gantry', p.x, p.z, rotY, { arm });
        } else {
          const p = spot(5.2, arm.hw + .9);
          put('traffic_light_pole', p.x, p.z, rotY, { arm });
        }
      } else if (arm.stop) {
        const p = spot(5.2, arm.hw + .9);
        put('stop_sign', p.x, p.z, rotY);
      } else if (n.control === 'ring') {
        const p = spot(6.0, arm.hw + .9);
        put('yield_sign', p.x, p.z, rotY);
      } else if (arm.crossing) {
        const p = spot(9.0, arm.hw + .9);
        put('ped_sign', p.x, p.z, rotY);
      }
    }
    if (n.control === 'signal') {
      const a = n.arms.find(x => x.inLanes.length && x.edge.tlen >= 9);
      if (a) {
        const p = along(a.T, 8);
        put('control_box', p.x + a.dir.z * (a.hw + 2.2), p.z - a.dir.x * (a.hw + 2.2), FACE_DOWN(a.dir) + Math.PI);
      }
    }
  }

  for (const cr of net.crossings) {
    if (cr.arm.edge.tlen < 9) continue;
    const arm = cr.arm, d = arm.dir, rotY = FACE_DOWN(d);
    const width = cr.hw * 2, copies = Math.max(1, Math.round(width / 6.4)), step = width / copies;
    for (let k = 0; k < copies; k++) {
      const o = (k - (copies - 1) / 2) * step;
      put('zebra_crossing', cr.x + d.z * o, cr.z - d.x * o, rotY, { sx: step / 6.4, y: .02 });
    }
    if (arm.node.control === 'signal') {
      // pedestrian signals either side of the road, a little beyond the stripes, each facing across to the far kerb
      const L = { x: cr.ax + d.x * 2.3, z: cr.az + d.z * 2.3 }, R = { x: cr.bx + d.x * 2.3, z: cr.bz + d.z * 2.3 };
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
  const euler = new THREE.Euler();
  const placeMatrix = (p, out) => {
    tmpPos.set(p.x, (p.y ?? 0) + groundY, p.z);
    tmpQ.setFromEuler(euler.set(0, p.rotY, 0));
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
      const mesh = new THREE.InstancedMesh(geometry, grp.material, list.length);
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

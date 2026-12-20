// Pedestrians: instanced low-poly figures with a GPU walk cycle.
// Legs and arms swing about their hip/shoulder pivots in the vertex shader, phase
// driven by the distance walked, so feet stay in step with the movement.
import { buildLane, sampleLane, offsetPolyline } from './lanes.js';

const OUTFITS = [
  // skin, hair, top, bottom, shoes, kind
  { skin: 0xb98562, hair: 0x1b1613, top: 0xe9e7e0, bottom: 0x2b2e35, shoe: 0x1c1c1e, kind: 'man', h: 1.76 },
  { skin: 0xc69470, hair: 0x2a1d15, top: 0x3d6a91, bottom: 0x31405a, shoe: 0xd8d6cf, kind: 'man', h: 1.72 },
  { skin: 0xa8734f, hair: 0x15110e, top: 0x57595d, bottom: 0x1f2023, shoe: 0x141414, kind: 'man', h: 1.8 },
  { skin: 0xc9966f, hair: 0xd9d2c4, top: 0x2a2e2b, bottom: 0x2a2e2b, shoe: 0x111111, kind: 'woman', h: 1.65, scarf: 0xd6c7b0 },
  { skin: 0xb68662, hair: 0x101010, top: 0xb9a98d, bottom: 0xb9a98d, shoe: 0x1b1b1b, kind: 'woman', h: 1.63, scarf: 0x171717 },
  { skin: 0xbf8c68, hair: 0x241912, top: 0x8a3a35, bottom: 0xc7b79a, shoe: 0x2a2220, kind: 'man', h: 1.74 },
  { skin: 0xd0a07a, hair: 0x3a2a1c, top: 0x1d1f22, bottom: 0x6a6d72, shoe: 0x101010, kind: 'man', h: 1.78 },
  { skin: 0xc08d68, hair: 0x1c1410, top: 0xd96a3c, bottom: 0x3a4a63, shoe: 0xeeeeee, kind: 'child', h: 1.18 }
];

function cyl(THREE, rt, rb, h, x, y, z, color, swing = 0, pivot = 0, seg = 8, sx = 1, sz = 1) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  g.scale(sx, 1, sz);
  g.translate(x, y, z);
  return tag(THREE, g, color, swing, pivot);
}
function ball(THREE, r, x, y, z, color, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(r, 10, 8);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return tag(THREE, g, color, 0, 0);
}
function tag(THREE, g, color, swing, pivot) {
  const n = g.attributes.position.count, c = new THREE.Color(color);
  const col = new Float32Array(n * 3), sw = new Float32Array(n).fill(swing), pv = new Float32Array(n).fill(pivot);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSwing', new THREE.BufferAttribute(sw, 1));
  g.setAttribute('aPivot', new THREE.BufferAttribute(pv, 1));
  return g;
}

// Figure faces +x, is 1.75 m tall at scale 1, origin at the feet.
function figure(THREE, mergeGeometries, o) {
  const parts = [];
  const hip = .93, shoulder = 1.45;
  const skirt = o.kind === 'woman';
  // head + hair / headscarf
  parts.push(ball(THREE, .105, .01, 1.66, 0, o.skin, .95, 1.1, .9));
  if (o.scarf) parts.push(ball(THREE, .125, -.01, 1.67, 0, o.scarf, 1, 1.08, 1.02), cyl(THREE, .13, .17, .22, -.02, 1.52, 0, o.scarf, 0, 0, 10));
  else parts.push(ball(THREE, .112, -.012, 1.685, 0, o.hair, .95, .85, .95));
  parts.push(cyl(THREE, .045, .05, .1, 0, 1.54, 0, o.skin));
  // torso (tapered, wider across z than deep)
  parts.push(cyl(THREE, .2, .165, .6, 0, 1.2, 0, o.top, 0, 0, 10, .62, 1));
  // arms
  for (const side of [-1, 1]) {
    parts.push(cyl(THREE, .045, .04, .58, 0, shoulder - .29, side * .235, skirt ? o.top : o.top, side, shoulder, 7));
    parts.push(ball(THREE, .045, 0, shoulder - .6, side * .235, o.skin));
    parts[parts.length - 1].attributes.aSwing.array.fill(side);
    parts[parts.length - 1].attributes.aPivot.array.fill(shoulder);
  }
  if (skirt) {
    // long coat: the legs are hidden, only the lower hem moves slightly
    parts.push(cyl(THREE, .17, .27, .82, 0, .5, 0, o.bottom, 0, 0, 12, .78, 1));
    for (const side of [-1, 1]) parts.push(cyl(THREE, .05, .045, .12, .02, .06, side * .1, o.shoe, side, hip, 6));
  } else {
    for (const side of [-1, 1]) {
      parts.push(cyl(THREE, .075, .055, .86, 0, hip - .43, side * .1, o.bottom, -side, hip, 8));
      const shoe = new THREE.BoxGeometry(.26, .09, .11);
      shoe.translate(.05, .05, side * .1);
      parts.push(tag(THREE, shoe, o.shoe, -side, hip));
    }
  }
  const g = mergeGeometries(parts.map(p => { const c = p.index ? p.toNonIndexed() : p; if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2)); return c; }), false);
  const s = o.h / 1.75;
  g.scale(s, s, s);
  const pv = g.attributes.aPivot.array;
  for (let i = 0; i < pv.length; i++) pv[i] *= s;
  return g;
}

export function createPeople(THREE, mergeGeometries, scene, { roads, circles, rand, groundY = .05, maxPeople = 340, range = 230 }) {
  const timeUniform = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0 });
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float aSwing;attribute float aPivot;attribute float aPhase;\nvoid main() {')
      .replace('#include <beginnormal_vertex>', `float swingA = sin(aPhase) * .62 * aSwing;
float swC = cos(swingA), swS = sin(swingA);
#include <beginnormal_vertex>
objectNormal = vec3(objectNormal.x * swC - objectNormal.y * swS, objectNormal.x * swS + objectNormal.y * swC, objectNormal.z);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float swDy = position.y - aPivot;
transformed = vec3(position.x * swC - swDy * swS, aPivot + position.x * swS + swDy * swC, position.z);`);
  };

  const sets = OUTFITS.map(o => {
    const geo = figure(THREE, mergeGeometries, o);
    const phase = new THREE.InstancedBufferAttribute(new Float32Array(maxPeople), 1);
    phase.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPhase', phase);
    const mesh = new THREE.InstancedMesh(geo, material, maxPeople);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.count = 0;
    scene.add(mesh);
    return { mesh, phase, n: 0 };
  });

  const lanes = [];
  const add = (pts, speed, spacing, closed = false) => {
    const lane = buildLane(pts, { closed });
    if (lane) { lane.speed = speed; lane.spacing = spacing; lanes.push(lane); }
  };
  const SIDEWALK = { primary: 38, secondary: 44, tertiary: 55, residential: 80, unclassified: 90 };
  for (const r of roads) {
    const sp = SIDEWALK[r.kind];
    if (!sp) continue;
    for (const side of [-1, 1]) {
      const off = side * (r.width / 2 + .5 + rand() * 1.0);
      const pts = offsetPolyline(r.points, off);
      add(pts, 1.1 + rand() * .4, sp);
      add(pts.slice().reverse(), 1.1 + rand() * .4, sp * 1.6);
    }
  }
  for (const c of circles || []) {
    add(c.points, 1.0 + rand() * .3, c.spacing, true);
    add(c.points.slice().reverse(), 1.0 + rand() * .3, c.spacing * 1.2, true);
  }

  const people = [];
  for (const lane of lanes) {
    const count = Math.max(1, Math.floor(lane.total / lane.spacing));
    for (let i = 0; i < count; i++) {
      people.push({ lane, s: rand() * lane.total, v: lane.speed * (.85 + rand() * .3), outfit: Math.floor(rand() * OUTFITS.length), ph: rand() * 6.28 });
    }
  }
  people.sort(() => rand() - .5);
  const kept = people.slice(0, maxPeople);
  const range2 = range * range;

  function update(dt, time, camera) {
    timeUniform.value = time;
    const cx = camera.position.x, cz = camera.position.z;
    for (const s of sets) s.n = 0;
    for (const p of kept) {
      const lane = p.lane;
      p.s += p.v * dt;
      if (p.s >= lane.total) p.s -= lane.total;
      const q = sampleLane(lane, p.s);
      const dx = q.x - cx, dz = q.z - cz;
      if (dx * dx + dz * dz > range2) continue;
      const set = sets[p.outfit], i = set.n++;
      const a = set.mesh.instanceMatrix.array, o = i * 16;
      const stride = p.s * 3.6 + p.ph, bob = Math.abs(Math.sin(stride)) * .025;
      a[o] = q.dx; a[o + 1] = 0; a[o + 2] = q.dz; a[o + 3] = 0;
      a[o + 4] = 0; a[o + 5] = 1; a[o + 6] = 0; a[o + 7] = 0;
      a[o + 8] = -q.dz; a[o + 9] = 0; a[o + 10] = q.dx; a[o + 11] = 0;
      a[o + 12] = q.x; a[o + 13] = groundY + bob; a[o + 14] = q.z; a[o + 15] = 1;
      set.phase.array[i] = stride;
    }
    for (const s of sets) { s.mesh.count = s.n; s.mesh.instanceMatrix.needsUpdate = true; s.phase.needsUpdate = true; }
  }
  return { update, count: kept.length };
}

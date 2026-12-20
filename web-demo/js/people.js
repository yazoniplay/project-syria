// Pedestrians: instanced articulated figures with a GPU walk cycle.
//
// Each figure has real proportions (about 7.5 heads tall), a face, hair or a
// headscarf, shirt/jacket/coat, trousers and shoes. Limbs are two-segment: the
// hip/shoulder swings and the knee/elbow flexes in the vertex shader, with the
// phase driven by the distance walked so the feet stay in step with the ground.
// A negative phase marks a standing person (no swing, relaxed arms).
import { buildLane, sampleLane, offsetPolyline } from './lanes.js';

const SKIN = [0xc79672, 0xb98562, 0xa9744f, 0xd3a37d, 0x946245];
const OUTFITS = [
  // men
  { kind: 'man', top: 0xeceae2, sleeves: 'long', bottom: 0x24272d, shoe: 0x1a1a1c, hair: 0x15110e, beard: true, belt: true, h: 1.77 },
  { kind: 'man', top: 0x3f78a8, sleeves: 'short', bottom: 0x35496b, shoe: 0xe6e4de, hair: 0x2a1d15, h: 1.74 },
  { kind: 'man', top: 0x4d5054, sleeves: 'long', bottom: 0x1c1d20, shoe: 0x111111, hair: 0x14100d, beard: true, jacket: true, h: 1.8 },
  { kind: 'man', top: 0x8a3a35, sleeves: 'short', bottom: 0xc4b497, shoe: 0x2b221e, hair: 0x241912, belt: true, h: 1.75 },
  { kind: 'man', top: 0x1d1f22, sleeves: 'long', bottom: 0x6c7076, shoe: 0x101010, hair: 0x3a2a1c, jacket: true, h: 1.78 },
  { kind: 'man', top: 0x9ebfd9, sleeves: 'long', bottom: 0x1e2b45, shoe: 0x201a17, hair: 0xb9b6ae, belt: true, h: 1.72 },
  // women
  { kind: 'coat', top: 0x2c302d, sleeves: 'long', bottom: 0x2c302d, shoe: 0x131313, scarf: 0xd7c9b2, h: 1.65 },
  { kind: 'coat', top: 0xb9a98d, sleeves: 'long', bottom: 0xb9a98d, shoe: 0x1b1b1b, scarf: 0x171717, h: 1.63 },
  { kind: 'tunic', top: 0xe8dfe0, sleeves: 'long', bottom: 0x3b4d6e, shoe: 0xdedbd5, scarf: 0xd89aa8, h: 1.66 },
  { kind: 'tunic', top: 0xf1efe8, sleeves: 'short', bottom: 0x2a3140, shoe: 0x3a2a22, hair: 0x4a2f1f, long: true, h: 1.68 },
  { kind: 'coat', top: 0x6b6f73, sleeves: 'long', bottom: 0x6b6f73, shoe: 0x161616, scarf: 0x1f2b4a, h: 1.64 },
  // children
  { kind: 'man', top: 0xd96a3c, sleeves: 'short', bottom: 0x3a4a63, shoe: 0xeeeeee, hair: 0x1c1410, h: 1.2, child: true },
  { kind: 'tunic', top: 0xd6558a, sleeves: 'short', bottom: 0x39425a, shoe: 0xf0f0f0, hair: 0x2a1b12, long: true, h: 1.15, child: true }
];

const ATTRS = ['aSwing', 'aPivot', 'aSub', 'aPivot2'];

export function createPeople(THREE, mergeGeometries, scene, { roads, circles, rand, groundY = .05, maxPeople = 600, range = 200 }) {
  const timeUniform = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, metalness: 0 });
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `attribute float aSwing;attribute float aPivot;attribute float aSub;attribute float aPivot2;attribute float aPhase;
vec2 rot2(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(v.x*c-v.y*s,v.x*s+v.y*c);}
void main() {
float walk=aPhase>=0.?1.:0.;float ph=abs(aPhase);
float hipA=sin(ph)*.62*aSwing*walk;
float flex=0.;
if(aSub>.5&&aSub<1.5)flex=-.85*max(0.,aSwing*cos(ph))*walk;
if(aSub>1.5)flex=.22+.5*max(0.,aSwing*cos(ph))*walk;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
if(aSub>.5){objectNormal.xy=rot2(objectNormal.xy,flex);}
objectNormal.xy=rot2(objectNormal.xy,hipA);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
if(aSub>.5){vec2 q=rot2(vec2(transformed.x,transformed.y-aPivot2),flex);transformed.x=q.x;transformed.y=aPivot2+q.y;}
{vec2 q=rot2(vec2(transformed.x,transformed.y-aPivot),hipA);transformed.x=q.x;transformed.y=aPivot+q.y;}`);
  };

  // ---------- geometry
  const C = c => new THREE.Color(c);
  function tag(g, color, o = {}) {
    const n = g.attributes.position.count, c = C(color);
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const f = (v) => new THREE.BufferAttribute(new Float32Array(n).fill(v), 1);
    g.setAttribute('aSwing', f(o.swing || 0));
    g.setAttribute('aPivot', f(o.pivot || 0));
    g.setAttribute('aSub', f(o.sub || 0));
    g.setAttribute('aPivot2', f(o.pivot2 || 0));
    return g;
  }
  // tapered limb/torso piece between two heights
  const tube = (rTop, rBot, y0, y1, x, z, color, o = {}, seg = 8, sx = 1, sz = 1) => {
    const g = new THREE.CylinderGeometry(rTop, rBot, y1 - y0, seg, 1);
    g.scale(sx, 1, sz); g.translate(x, (y0 + y1) / 2, z);
    return tag(g, color, o);
  };
  const blob = (r, x, y, z, color, sx = 1, sy = 1, sz = 1, o = {}, w = 8, h = 6) => {
    const g = new THREE.SphereGeometry(r, w, h);
    g.scale(sx, sy, sz); g.translate(x, y, z);
    return tag(g, color, o);
  };

  function figure(o, skin) {
    const P = [];
    const hip = .93, shoulderY = 1.43, kneeY = .49, elbowY = 1.13;
    const skirted = o.kind === 'coat' || o.kind === 'tunic';
    const sk = skin;
    // --- head
    P.push(blob(.1, .005, 1.66, 0, sk, .92, 1.16, .84, {}, 10, 8));
    P.push(blob(.022, .088, 1.645, 0, sk, 1, 1, .9, {}, 5, 4)); // nose
    for (const s of [-1, 1]) {
      P.push(blob(.008, .084, 1.675, s * .036, 0x1a1512, 1, 1, 1, {}, 4, 3)); // eyes
      P.push(blob(.022, 0, 1.655, s * .088, sk, .6, 1, .5, {}, 5, 4)); // ears
    }
    P.push(tube(.045, .05, 1.5, 1.58, 0, 0, sk, {}, 7)); // neck
    if (o.scarf) {
      P.push(blob(.122, -.012, 1.675, 0, o.scarf, .98, 1.12, .98, {}, 10, 8));
      P.push(tube(.1, .19, 1.4, 1.56, -.01, 0, o.scarf, {}, 10, .95, 1.1)); // draped over shoulders
    } else if (o.long) {
      P.push(blob(.108, -.02, 1.69, 0, o.hair, .98, 1.02, .96, {}, 10, 8));
      P.push(tube(.085, .06, 1.42, 1.68, -.075, 0, o.hair, {}, 8, .8, 1.2));
    } else {
      P.push(blob(.108, -.018, 1.695, 0, o.hair, .98, .92, .96, {}, 10, 8));
      if (o.beard) P.push(blob(.07, .045, 1.605, 0, o.hair, .85, .8, 1, {}, 8, 5));
    }
    // --- torso
    const chestW = skirted ? 1.2 : 1.32, torsoCol = o.top;
    P.push(tube(.18, .14, 1.0, 1.47, 0, 0, torsoCol, {}, 10, .66, chestW));
    P.push(blob(.1, 0, 1.43, 0, torsoCol, .8, .55, 2.0, {}, 10, 6)); // shoulders
    P.push(tube(.15, .17, .88, 1.02, 0, 0, o.kind === 'man' ? o.bottom : o.top, {}, 10, .7, 1.25)); // pelvis
    if (o.belt) P.push(tube(.152, .152, .97, 1.0, 0, 0, 0x16110e, {}, 10, .7, 1.25));
    if (o.jacket) P.push(tube(.145, .15, .8, 1.0, 0, 0, torsoCol, {}, 10, .72, 1.28));
    // --- arms (two-segment)
    for (const side of [-1, 1]) {
      const z = side * .205, sw = { swing: -side, pivot: shoulderY };
      const longSleeve = o.sleeves === 'long';
      const upperTop = o.sleeves === 'short' ? 1.25 : elbowY;
      P.push(tube(.05, .045, upperTop, shoulderY, 0, z, torsoCol, sw, 7));
      if (!longSleeve) P.push(tube(.045, .04, elbowY, upperTop, 0, z, sk, sw, 7));
      P.push(tube(.042, .034, .86, elbowY, 0, z, longSleeve ? torsoCol : sk, { ...sw, sub: 2, pivot2: elbowY }, 7));
      P.push(blob(.04, 0, .82, z, sk, .9, 1.25, .8, { ...sw, sub: 2, pivot2: elbowY }, 6, 5));
    }
    // --- legs / coat
    if (skirted) {
      const hem = o.kind === 'coat' ? .1 : .56;
      const len = hip + .06 - hem;
      P.push(tube(.165, o.kind === 'coat' ? .255 : .22, hem, hip + .06, 0, 0, o.top, {}, 12, .85, 1.05));
      if (o.kind === 'tunic') {
        for (const side of [-1, 1]) {
          const sw = { swing: side, pivot: hip };
          P.push(tube(.07, .056, kneeY, hem + .02, 0, side * .09, o.bottom, sw, 8));
          P.push(tube(.054, .04, .08, kneeY, 0, side * .09, o.bottom, { ...sw, sub: 1, pivot2: kneeY }, 8));
          const shoe = new THREE.BoxGeometry(.25, .08, .095); shoe.translate(.06, .04, side * .09);
          P.push(tag(shoe, o.shoe, { ...sw, sub: 1, pivot2: kneeY }));
        }
      } else {
        for (const side of [-1, 1]) {
          // legs are hidden under the coat; the shoes peek out and shuffle a short way
          const shoe = new THREE.BoxGeometry(.22, .075, .09); shoe.translate(.1, .0375, side * .09);
          P.push(tag(shoe, o.shoe, { swing: side * .55, pivot: .3 }));
        }
      }
    } else {
      for (const side of [-1, 1]) {
        const sw = { swing: side, pivot: hip };
        P.push(tube(.078, .058, kneeY, hip, 0, side * .092, o.bottom, sw, 8));
        P.push(tube(.056, .04, .09, kneeY, 0, side * .092, o.bottom, { ...sw, sub: 1, pivot2: kneeY }, 8));
        const shoe = new THREE.BoxGeometry(.27, .09, .105); shoe.translate(.065, .045, side * .092);
        P.push(tag(shoe, o.shoe, { ...sw, sub: 1, pivot2: kneeY }));
        P.push(blob(.058, 0, kneeY, side * .092, o.bottom, 1, 1, 1, { ...sw, sub: 1, pivot2: kneeY }, 6, 5));
      }
    }
    const merged = mergeGeometries(P.map(p => {
      const c = p.index ? p.toNonIndexed() : p;
      if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
      return c;
    }), false);
    const k = o.h / 1.78;
    merged.scale(k, k, k);
    for (const name of ['aPivot', 'aPivot2']) { const a = merged.attributes[name].array; for (let i = 0; i < a.length; i++) a[i] *= k; }
    return merged;
  }

  // one InstancedMesh per outfit x skin tone
  const sets = [];
  OUTFITS.forEach((o, oi) => {
    const tones = o.kind === 'man' ? SKIN : SKIN.slice(0, 4);
    [tones[oi % tones.length], tones[(oi + 2) % tones.length]].forEach(sk => {
      const geo = figure(o, sk);
      const phase = new THREE.InstancedBufferAttribute(new Float32Array(maxPeople), 1);
      phase.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aPhase', phase);
      const mesh = new THREE.InstancedMesh(geo, material, Math.ceil(maxPeople / 4));
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false; mesh.count = 0;
      scene.add(mesh);
      sets.push({ mesh, phase, n: 0, outfit: oi, cap: mesh.instanceMatrix.count });
    });
  });
  const setsByOutfit = OUTFITS.map((_, oi) => sets.filter(s => s.outfit === oi));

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
      add(pts, 1.15, sp);
      add(pts.slice().reverse(), 1.15, sp * 1.4);
    }
  }
  for (const c of circles || []) {
    add(c.points, 1.0, c.spacing, true);
    add(c.points.slice().reverse(), 1.0, c.spacing * 1.2, true);
  }

  const people = [];
  for (const lane of lanes) {
    const count = Math.max(1, Math.floor(lane.total / lane.spacing));
    for (let i = 0; i < count; i++) {
      const outfit = Math.floor(rand() * OUTFITS.length);
      const standing = rand() < .12;
      const mine = setsByOutfit[outfit];
      people.push({
        lane, s: rand() * lane.total, v: standing ? 0 : lane.speed * (.8 + rand() * .4),
        set: mine[rand() < .5 ? 0 : 1], ph: rand() * 6.28,
        scale: (OUTFITS[outfit].child ? 1 : .96 + rand() * .08)
      });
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
      const set = p.set;
      if (set.n >= set.cap) continue;
      const i = set.n++;
      const a = set.mesh.instanceMatrix.array, o = i * 16, k = p.scale;
      const standing = p.v === 0;
      const stride = p.s * 3.4 + p.ph, bob = standing ? 0 : Math.abs(Math.sin(stride)) * .022;
      a[o] = q.dx * k; a[o + 1] = 0; a[o + 2] = q.dz * k; a[o + 3] = 0;
      a[o + 4] = 0; a[o + 5] = k; a[o + 6] = 0; a[o + 7] = 0;
      a[o + 8] = -q.dz * k; a[o + 9] = 0; a[o + 10] = q.dx * k; a[o + 11] = 0;
      a[o + 12] = q.x; a[o + 13] = groundY + bob; a[o + 14] = q.z; a[o + 15] = 1;
      set.phase.array[i] = standing ? -1 : stride;
    }
    for (const s of sets) { s.mesh.count = s.n; s.mesh.instanceMatrix.needsUpdate = true; s.phase.needsUpdate = true; }
  }
  // peek(i): current position/heading of walker i (used for framing close-ups when debugging)
  const peek = i => { const p = kept[i % kept.length], q = sampleLane(p.lane, p.s); return { x: q.x, z: q.z, dx: q.dx, dz: q.dz, standing: p.v === 0 }; };
  return { update, count: kept.length, peek };
}

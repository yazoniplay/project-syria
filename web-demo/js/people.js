// Pedestrians: the exact Syrian Horizons Citizen Studio figures (js/citizens.js, all 10 archetypes), driven by the
// autonomous pedestrian brain in js/pedbrain.js.
//
// The brain owns behaviour: each person plans their own route over the pavement graph, waits at kerbs, crosses at zebra
// crossings when it is safe, stops to talk or wave, and steers round people, the player and cars. This module only draws
// what the brain says.
//
// People near the camera are the studio's full 50-part rigs playing its baked Idle / Walk / Jog / Talk / Wave clips.
// Further away they are instanced copies of the same figures frozen at the two extreme stride poses of the Walk clip
// (or the Idle pose when standing), swapped in step with the distance walked.
import { createCitizens } from './citizens.js';
import { createPedBrain } from './pedbrain.js';

const WALK_SPEED = 1.15;      // m/s the studio Walk clip is authored for
const JOG_SPEED = 2.65;       // m/s the studio Jog clip is authored for
const STRIDE_PER_M = 2 * Math.PI / (WALK_SPEED * 1.1);   // Walk clip is 1.1 s per cycle

export function createPeople(THREE, mergeGeometries, scene, {
  roads, circles, rand, renderer, net = null, terrain = null, groundY = .05, pois = [], getCars = () => [], getPlayer = () => null,
  maxPeople = 800, range = 140, nearMax = 6, nearRange = 16, spawnCentre = { x: 0, z: 0 }
}) {
  const citizens = createCitizens(THREE, renderer);
  const archs = citizens.ARCHETYPES;

  const crossings = net ? net.crossings.filter(c => c.arm.edge.tlen >= 9) : [];
  for (const cr of crossings) cr.peds = 0;

  const brain = createPedBrain({
    roads, circles: (circles || []).map(c => ({ points: c.points })), crossings, rand, pois, getCars, getPlayer,
    archCount: archs.length, maxAgents: maxPeople, activeRange: range + 15, spawnCentre
  });
  const agents = brain.agents;
  brain.warm(spawnCentre);

  // each person keeps their archetype for good, so the instance buffers can be sized exactly
  const archCount = archs.map(() => 0);
  for (const a of agents) archCount[a.arch]++;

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
        const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, archCount[ai]));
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
    if (!rig.actions[name]) name = 'Idle';
    if (rig.current === name) return;
    const next = rig.actions[name];
    if (rig.current) rig.actions[rig.current].fadeOut(.25);
    next.reset().fadeIn(.25).play();
    rig.current = name;
  }
  function releaseRig(a) { if (a.rig) { a.rig.busy = false; a.rig.root.visible = false; a.rig = null; } }

  function drawBaked(a, y) {
    const frames = getBaked(a.arch);
    const f = frames[a.standing ? 2 : (Math.sin(a.dist * STRIDE_PER_M + a.ph) >= 0 ? 0 : 1)];
    const i = f.n++;
    if (i >= archCount[a.arch]) { f.n--; return; }
    for (const mesh of f.parts) {
      const m = mesh.instanceMatrix.array, o = i * 16;
      m[o] = a.dz; m[o + 1] = 0; m[o + 2] = -a.dx; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = a.dx; m[o + 9] = 0; m[o + 10] = a.dz; m[o + 11] = 0;
      m[o + 12] = a.x; m[o + 13] = y; m[o + 14] = a.z; m[o + 15] = 1;
    }
  }

  const range2 = range * range, nearRange2 = nearRange * nearRange;
  const near = [];
  const groundAt = (x, z) => groundY + (terrain ? terrain(x, z) : 0);

  function update(dt, time, camera) {
    const cx = camera.position.x, cz = camera.position.z;
    brain.update(dt, camera.position);

    for (const ai in baked) for (const f of baked[ai]) f.n = 0;
    near.length = 0;
    for (const a of agents) {
      const ddx = a.x - cx, ddz = a.z - cz, d2 = ddx * ddx + ddz * ddz;
      a.d2 = d2;
      if (d2 > range2) { releaseRig(a); continue; }
      if (d2 < nearRange2) { near.push(a); continue; }
      releaseRig(a);
      drawBaked(a, groundAt(a.x, a.z));
    }
    // nearest people get the full animated rigs; extra ones close together fall back to the baked figure
    near.sort((p, q) => p.d2 - q.d2);
    for (let k = 0; k < near.length; k++) {
      const a = near[k];
      if (k >= nearMax) { releaseRig(a); drawBaked(a, groundAt(a.x, a.z)); continue; }
      if (!a.rig) {
        const pool = rigPool[a.arch];
        a.rig = pool.find(r => !r.busy) || (pool.push(makeRig(a.arch)), pool[pool.length - 1]);
        a.rig.busy = true; a.rig.current = null;
      }
      const rig = a.rig;
      rig.root.visible = true;
      rig.root.position.set(a.x, groundAt(a.x, a.z), a.z);
      rig.root.rotation.y = Math.atan2(a.dx, a.dz);
      playClip(rig, a.anim);
      const act = rig.actions[rig.current];
      act.timeScale = rig.current === 'Walk' ? Math.max(.5, Math.min(1.7, a.sp / WALK_SPEED))
        : rig.current === 'Jog' ? Math.max(.7, Math.min(1.4, a.sp / JOG_SPEED)) : 1;
      rig.mixer.update(dt);
    }
    for (const ai in baked) for (const f of baked[ai]) for (const mesh of f.parts) { mesh.count = f.n; mesh.instanceMatrix.needsUpdate = true; }
  }

  // Live pedestrian positions near a point (cinematic camera uses these to pick and follow real people).
  function targetsNear(x, z, limit = 8, maxDistance = 95) {
    const found = [], max2 = maxDistance * maxDistance;
    for (const a of agents) {
      const dx = a.x - x, dz = a.z - z, d2 = dx * dx + dz * dz;
      if (d2 <= max2) found.push({ x: a.x, z: a.z, dx: a.dx, dz: a.dz, distance: Math.sqrt(d2), standing: a.standing, crossing: a.state === 'cross' });
    }
    found.sort((p, q) => p.distance - q.distance);
    return found.slice(0, limit);
  }
  const peek = i => { const a = agents[i % agents.length]; return { x: a.x, z: a.z, dx: a.dx, dz: a.dz, standing: a.standing }; };
  return { update, count: agents.length, peek, targetsNear, brain };
}

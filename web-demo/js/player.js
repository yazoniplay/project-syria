// Player character: the Citizen Studio "Syrian Man (Street)" rig, posed procedurally every frame.
// Locomotion is phase-driven from real ground speed, so stride, arm swing, lean and bob always match
// how fast the player actually moves. States blend continuously: idle, walk, sprint, backpedal, strafe,
// crouch, jump, fall, landing, flying, wave. First person shows the body (head hidden), arms held in
// a ready pose, and drives camera bob, sway, roll, landing dip and breathing from the same state.
import { createCitizens } from './citizens.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, target, rate, dt) => lerp(cur, target, 1 - Math.exp(-rate * dt));
const angleDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export function createPlayerRig(THREE, renderer) {
  const citizens = createCitizens(THREE, renderer);
  const arch = citizens.ARCHETYPES.find(a => a.id === 'man_casual') || citizens.ARCHETYPES[1];
  const built = citizens.build(arch, citizens.look(arch));
  const root = built.root;
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.name === 'ContactShadow' ? false : true; o.frustumCulled = true; } });

  const bone = n => root.getObjectByName(n);
  const B = {};
  for (const n of ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'Shoulder_L', 'Forearm_L', 'Hand_L', 'Shoulder_R', 'Forearm_R', 'Hand_R',
    'Thigh_L', 'Shin_L', 'Foot_L', 'Thigh_R', 'Shin_R', 'Foot_R']) B[n] = bone(n);
  const standHipY = B.Hips.position.y;
  const L1 = B.Shin_L.position.length() || arch.height * 0.238;       // thigh length
  const L2 = arch.height * 0.215;                                      // shin length
  const contactShadow = bone('ContactShadow');
  if (contactShadow) contactShadow.visible = false;                    // the scene has real shadows

  // Everything above the neck is hidden in first person so the camera never sits inside the head.
  const headParts = [B.Head, B.Neck];

  const S = {
    phase: 0, speed: 0, fwd: 0, side: 0,            // smoothed local velocities (m/s), body frame
    air: 0, vy: 0, land: 0, crouch: 0, fly: 0, flyFwd: 0, flySide: 0,
    sprint: 0, moveAmt: 0, idleT: 0, wave: 0, waveT: 0,
    bodyYaw: 0, lean: 0, turn: 0, prevTarget: 0,
    wasGrounded: true, prevVy: 0, stepSide: 0, stepEvent: 0, landEvent: 0,
    bob: 0, sway: 0, roll: 0, dip: 0, kick: 0, breathe: 0, first: false
  };

  function crouchSolve(c) {
    // Fold the leg so the foot stays under the hip: exact two-bone solve, returns hip drop.
    const t1 = 1.0 * c;
    if (t1 < 1e-4) return { t1: 0, t2: 0, drop: 0 };
    const delta = Math.asin(clamp(L1 * Math.sin(t1) / L2, -1, 1));
    const drop = (L1 + L2) - (L1 * Math.cos(t1) + L2 * Math.cos(delta));
    return { t1, t2: t1 + delta, drop };
  }

  function setBone(name, x, y, z) { B[name].rotation.set(x, y, z); }

  /**
   * inp: { vx, vz, vy, grounded, sprinting, flying, crouching, wave, firstPerson, camYaw, moveYaw|null }
   * vx,vz are world-space horizontal velocity. Returns camera offsets for first person.
   */
  function update(dt, inp) {
    dt = Math.min(dt, 0.05);
    const first = !!inp.firstPerson;
    S.first = first;
    const hs = Math.hypot(inp.vx, inp.vz);

    // ---- body yaw. First person: face where the camera looks. Third: face movement direction.
    const camFace = inp.camYaw + Math.PI;
    let target = S.bodyYaw;
    if (first || inp.flying && hs < 0.5) target = camFace;
    else if (hs > 0.6) target = Math.atan2(inp.vx, inp.vz);
    else target = S.bodyYaw;
    const d = angleDiff(S.bodyYaw, target);
    const turnRate = first ? 9 : 13;
    const step = d * (1 - Math.exp(-turnRate * dt));
    S.bodyYaw += step;
    const turnVel = dt > 0 ? step / dt : 0;
    S.turn = damp(S.turn, clamp(turnVel, -6, 6), 10, dt);
    root.rotation.y = S.bodyYaw;

    // ---- local velocity in the body frame (+z forward, +x to the model's left)
    const sy = Math.sin(S.bodyYaw), cy = Math.cos(S.bodyYaw);
    const lf = inp.vx * sy + inp.vz * cy;        // forward
    const ls = inp.vx * cy - inp.vz * sy;        // toward model +x (the character's left)
    S.fwd = damp(S.fwd, lf, 14, dt);
    S.side = damp(S.side, ls, 14, dt);
    S.speed = damp(S.speed, hs, 14, dt);

    const grounded = !!inp.grounded && !inp.flying;
    S.air = damp(S.air, grounded ? 0 : 1, grounded ? 16 : 9, dt);
    S.vy = damp(S.vy, inp.vy || 0, 14, dt);
    S.fly = damp(S.fly, inp.flying ? 1 : 0, 6, dt);
    S.crouch = damp(S.crouch, inp.crouching && grounded ? 1 : 0, 11, dt);
    S.sprint = damp(S.sprint, inp.sprinting && hs > 4 ? 1 : 0, 7, dt);
    S.moveAmt = clamp(S.speed / 7.2, 0, 1.9);

    // landing impact
    S.landEvent = 0;
    if (grounded && !S.wasGrounded) {
      const impact = clamp((-S.prevVy - 3) / 12, 0, 1);
      S.land = Math.max(S.land, 0.18 + impact * 0.5);
      S.kick = -0.03 - impact * 0.06;
      S.landEvent = 0.3 + impact;
    }
    if (!grounded && S.wasGrounded && (inp.vy || 0) > 2) S.kick = 0.03;
    S.wasGrounded = grounded;
    S.land = damp(S.land, 0, 7.5, dt);
    S.kick = damp(S.kick, 0, 8, dt);

    // ---- stride phase: one full cycle = two steps. Frequency follows speed (stride length ~ constant).
    const strideHz = grounded ? lerp(0.75, 1.5, clamp(S.speed / 12.8, 0, 1)) * (S.crouch > .5 ? .8 : 1) : 0;
    const dir = S.fwd < -0.4 ? -1 : 1;
    const prevPhase = S.phase;
    if (S.speed > 0.35 && grounded) S.phase += dt * strideHz * Math.PI * 2 * dir * clamp(S.speed / 3, 0.35, 1.2) * 1.15;
    S.stepEvent = 0;
    // footfall each time sin crosses zero
    const prevS = Math.sin(prevPhase), curS = Math.sin(S.phase);
    if (grounded && S.speed > 1 && prevS * curS <= 0 && prevS !== curS) S.stepEvent = clamp(S.speed / 8, 0.3, 1.2);

    // ---- idle life
    S.idleT += dt;
    S.breathe += dt * (S.speed > 1 ? 4.4 : 1.9);
    if (S.speed > 0.5 || !grounded) S.idleT = 0;
    if (inp.wave && S.waveT <= 0) S.waveT = 2.1;
    S.waveT = Math.max(0, S.waveT - dt);
    S.wave = damp(S.wave, S.waveT > 0.15 && grounded && S.speed < 1.5 ? 1 : 0, 9, dt);

    // ================= pose =================
    const w = clamp(S.moveAmt, 0, 1);                    // walk weight
    const run = S.sprint;                                // sprint weight
    const gnd = 1 - S.air;
    const sinP = Math.sin(S.phase), cosP = Math.cos(S.phase);
    const fAmt = clamp(S.fwd / 7.2, -1, 1.8), sAmt = clamp(S.side / 7.2, -1, 1);
    const drive = Math.abs(fAmt) > Math.abs(sAmt) ? 1 : 0.5;

    const crouchT = clamp(S.crouch * 0.85 + S.land, 0, 1);
    const cs = crouchSolve(crouchT);

    // hips
    const bobAmp = lerp(0.016, 0.052, run) * w * gnd;
    const hipDrop = cs.drop;
    const hipY = standHipY - hipDrop + (Math.abs(sinP) - 0.5) * bobAmp;
    const breathe = Math.sin(S.breathe) * (1 - w) * 0.004;
    B.Hips.position.set(Math.sin(S.phase) * 0.012 * w * gnd, hipY + breathe, 0);

    // lean: into acceleration, forward with speed, banking in turns
    const leanF = clamp(fAmt, -0.4, 1.8) * (0.07 + run * 0.1) + S.crouch * 0.22 + S.land * 0.5;
    const leanS = clamp(-sAmt, -1, 1) * 0.07;
    S.lean = damp(S.lean, clamp(-S.turn * 0.025, -0.14, 0.14) * clamp(S.speed / 6, 0, 1), 8, dt);

    // legs. Positive thigh x swings the leg backward (model faces +z); positive shin x bends the knee.
    const swingA = lerp(0.46, 0.74, run) * (0.25 + 0.75 * clamp(w * 1.25, 0, 1)) * (S.speed > 0.35 ? 1 : 0);
    const kneeA = lerp(0.56, 0.95, run);
    const sideSwing = sAmt * 0.38;
    const legs = {};
    for (const side of ['L', 'R']) {
      const sg = side === 'L' ? 1 : -1;
      const ph = side === 'L' ? sinP : -sinP;      // +ph: this leg swings back
      const phc = side === 'L' ? cosP : -cosP;
      const moving = S.speed > 0.35 ? 1 : 0;
      let thigh = -ph * swingA * (0.35 + 0.65 * drive) - run * 0.06;
      let shin = moving ? Math.max(0.04 + run * 0.1, -phc * kneeA + 0.12 + run * 0.3) : 0.03;
      let thighZ = sg * 0.025 + sg * Math.abs(sideSwing) * 0.2 + (moving ? ph * sideSwing * 0.25 : 0);

      // crouch / landing fold (exact two-bone solve keeps the foot under the hip)
      thigh = lerp(thigh, -cs.t1, crouchT);
      shin = lerp(shin, cs.t2, crouchT);

      // airborne: knees tucked when rising, legs split and reaching when falling
      const up = clamp(S.vy / 8, 0, 1), down = clamp(-S.vy / 10, 0, 1);
      const tuck = side === 'L' ? 1 : 0.55;
      const airThigh = -(0.45 + up * 0.55) * tuck - (side === 'L' ? 0 : -0.25) + down * (side === 'L' ? 0.05 : 0.3);
      const airShin = 0.75 + up * 0.7 * tuck - down * 0.4;
      thigh = lerp(thigh, airThigh, S.air);
      shin = lerp(shin, airShin, S.air);

      // flight: legs trail behind, slightly apart, soft knee
      const flyMove = clamp(S.speed / 10, 0, 1);
      thigh = lerp(thigh, 0.12 + flyMove * 0.1 + sg * 0 + (side === 'L' ? 0.04 : -0.02), S.fly);
      shin = lerp(shin, 0.18 + flyMove * 0.28, S.fly);
      thighZ = lerp(thighZ, sg * 0.09, S.fly);

      const fit = lerp(1, 0, Math.max(S.air, S.fly));
      let foot = -(thigh + shin) * 0.9 * fit + (ph < 0 ? 0 : -0.0);
      foot = lerp(foot, 0.5 * (1 - S.fly) + S.fly * 0.5, Math.max(S.air, S.fly) * 0.9);
      legs[side] = { thigh, shin, thighZ, foot };
    }
    setBone('Thigh_L', legs.L.thigh, 0, legs.L.thighZ);
    setBone('Shin_L', legs.L.shin, 0, 0);
    setBone('Foot_L', legs.L.foot, 0, 0);
    setBone('Thigh_R', legs.R.thigh, 0, legs.R.thighZ);
    setBone('Shin_R', legs.R.shin, 0, 0);
    setBone('Foot_R', legs.R.foot, 0, 0);

    // hips pitch/roll/yaw
    const flyPitch = S.fly * (0.15 + clamp(S.fwd / 16, -0.3, 1) * 1.25);
    const flyRoll = S.fly * clamp(-S.side / 16, -1, 1) * 0.5 + S.fly * S.lean * 1.5;
    B.Hips.rotation.set(flyPitch, sinP * 0.08 * w * gnd, sinP * 0.02 * w * gnd + flyRoll + S.lean * 0.4);

    // spine & chest: counter-twist, lean, breathing, first-person turn lag
    const lag = first ? clamp(angleDiff(S.bodyYaw, camFace), -0.7, 0.7) : 0;
    const breatheC = Math.sin(S.breathe) * 0.014 * (1.2 - w);
    const sway = Math.sin(S.idleT * 0.7) * 0.012 * (1 - w);
    B.Spine.rotation.set(
      clamp(leanF, -0.2, 0.55) * 0.55 - S.fly * flyPitch * 0.25 + S.air * 0.04,
      lag * 0.45 - sinP * 0.05 * w * gnd,
      leanS * 0.7 + S.lean * 0.6 + sway
    );
    B.Chest.rotation.set(
      clamp(leanF, -0.2, 0.55) * 0.45 + 0.02 + breatheC,
      lag * 0.55 - sinP * 0.09 * w * gnd * (1 + run * 0.5),
      leanS * 0.5 + S.lean * 0.4
    );

    // arms
    const swing = lerp(0.36, 0.72, run) * w * gnd;
    const armSwing = sinP * swing * (dir < 0 ? -0.6 : 1);
    const idleSway = Math.sin(S.idleT * 1.1) * 0.02;
    const arms = {};
    for (const side of ['L', 'R']) {
      const sg = side === 'L' ? 1 : -1;
      const a = side === 'L' ? armSwing : -armSwing;
      let sx, sz, fx;
      if (first) {
        // ready pose: forearms raised in front of the chest so hands are visible at the bottom of the view
        const ready = 1 - S.fly * 0.4;
        sx = lerp(-0.18, -0.92, ready) + a * 0.42;
        sz = sg * lerp(0.13, 0.28, ready) + sg * idleSway;
        fx = lerp(-0.2, -1.12, ready) - run * 0.35 - Math.max(0, -a) * 0.25;
      } else {
        sx = a + idleSway;
        sz = sg * (0.09 + idleSway * 2 + run * 0.1);
        fx = -(0.2 + run * 0.95 + Math.max(0, -a) * 0.3);
      }
      // crouching / landing: arms forward for balance
      sx = lerp(sx, sx - 0.55, crouchT * 0.8);
      // jump: arms swing up; fall: flail out
      const up = clamp(S.vy / 8, 0, 1), down = clamp(-S.vy / 10, 0, 1);
      sx = lerp(sx, -1.5 * up - 0.5 + down * 0.4, S.air * (first ? 0.6 : 1));
      sz = lerp(sz, sg * (0.5 + down * 0.9 + up * 0.3), S.air);
      fx = lerp(fx, -0.35 - up * 0.2, S.air);
      // flight: Superman reach forward
      sx = lerp(sx, -2.55 + (first ? 0.9 : 0), S.fly);
      sz = lerp(sz, sg * 0.12, S.fly);
      fx = lerp(fx, -0.08, S.fly);
      arms[side] = { sx, sz, fx };
    }
    setBone('Shoulder_L', arms.L.sx, 0, arms.L.sz);
    setBone('Forearm_L', arms.L.fx, 0, 0);
    setBone('Shoulder_R', arms.R.sx, 0, arms.R.sz);
    setBone('Forearm_R', arms.R.fx, 0, 0);
    setBone('Hand_L', -0.1 * run, 0, 0.05);
    setBone('Hand_R', -0.1 * run, 0, -0.05);

    // wave overrides the right arm
    if (S.wave > 0.01) {
      const t = performance.now() / 1000;
      const sh = B.Shoulder_R.rotation, fa = B.Forearm_R.rotation;
      sh.set(lerp(sh.x, -0.35, S.wave), 0, lerp(sh.z, -2.35, S.wave));
      fa.set(lerp(fa.x, -0.24, S.wave), 0, Math.sin(t * 12) * 0.38 * S.wave);
    }

    // head: counter-rotates the lean so the gaze stays level, idle glances, flight look-ahead
    const glance = Math.sin(S.idleT * 0.45) * Math.sin(S.idleT * 0.17 + 1) * clamp((S.idleT - 3) / 3, 0, 1) * 0.5;
    B.Neck.rotation.set(-clamp(leanF, -0.2, 0.55) * 0.35 + S.fly * flyPitch * -0.35, 0, 0);
    B.Head.rotation.set(-clamp(leanF, -0.2, 0.55) * 0.35 + (first ? 0 : 0.03) + S.fly * -flyPitch * 0.35, glance * (first ? 0 : 1) - lag * 0.4 + S.lean * 0.5, -0.05 * S.wave);

    // first person: hide head & neck
    for (const p of headParts) p.visible = !first;

    // ---- camera offsets for first person
    const bobAmpY = (0.021 + run * 0.025) * clamp(S.speed / 7.2, 0, 1.4) * gnd * (1 - S.crouch * 0.4);
    const out = {
      eyeY: lerp(1.62, 1.08, S.crouch) - S.land * 0.3,
      x: Math.cos(S.phase) * bobAmpY * 0.9,
      y: -Math.abs(Math.sin(S.phase)) * bobAmpY * 1.6 + Math.sin(S.breathe) * 0.0035 * (1 - w) + S.kick,
      roll: Math.cos(S.phase) * 0.0045 * clamp(S.speed / 7.2, 0, 1.4) * gnd - clamp(S.side / 12.8, -1, 1) * 0.022 + S.lean * 0.12,
      pitch: -S.land * 0.05 + S.kick * 0.5 + Math.sin(S.phase * 2) * 0.0025 * w * gnd,
      fovAdd: run * 9 * S.sprint + clamp(S.speed / 16, 0, 1) * S.fly * 8 + S.air * clamp(-S.vy / 25, 0, 1) * 5,
      forward: 0.1,
      step: S.stepEvent, landing: S.landEvent
    };
    S.prevVy = inp.vy || 0;
    return out;
  }

  // ================= seated driving =================
  // The rig is parented into the car's cabin. Legs and arms are solved with two-bone IK so the feet stay
  // on the pedals and the hands stay on the steering wheel rim as it turns.
  const V = () => new THREE.Vector3();
  const v0 = V(), v1 = V(), v2 = V(), v3 = V(), v4 = V(), pole = V();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();
  const DOWN = new THREE.Vector3(0, -1, 0);
  const len = (bn) => bn.position.length();
  const limbLen = {
    armL: [len(B.Forearm_L), len(B.Hand_L)], armR: [len(B.Forearm_R), len(B.Hand_R)],
    legL: [len(B.Shin_L), len(B.Foot_L)], legR: [len(B.Shin_R), len(B.Foot_R)]
  };
  function aim(b, target) {
    b.parent.updateWorldMatrix(true, false);
    b.getWorldPosition(v0);
    b.parent.getWorldQuaternion(qa).invert();
    v1.copy(target).sub(v0).applyQuaternion(qa).normalize();
    b.quaternion.setFromUnitVectors(DOWN, v1);
    b.updateMatrixWorld(true);
  }
  function solveLimb(upper, lower, lengths, target, poleDir) {
    const [a, b] = lengths;
    upper.updateWorldMatrix(true, false);
    upper.getWorldPosition(v2);                                  // limb origin
    v3.copy(target).sub(v2);
    const dist = clamp(v3.length(), 0.05, a + b - 0.002);
    v3.normalize();
    const x = (a * a - b * b + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(a * a - x * x, 0));
    pole.copy(poleDir).addScaledVector(v3, -poleDir.dot(v3)).normalize();
    v4.copy(v2).addScaledVector(v3, x).addScaledVector(pole, h);   // joint (elbow/knee)
    aim(upper, v4);
    aim(lower, v2.copy(v2).addScaledVector(v3, dist));
  }
  const worldQuatTo = (b, q) => { b.parent.getWorldQuaternion(qb).invert(); b.quaternion.copy(qb.multiply(q)); b.updateMatrixWorld(true); };
  const driver = { car: null, seated: false, lookYaw: 0, lookPitch: 0, lean: 0, accel: 0, prevSpeed: 0 };

  function sit(car, cabin) {
    car.add(root);
    driver.car = car; driver.seated = true; driver.cabin = cabin;
    root.position.set(cabin.seatX, cabin.floorY, cabin.seatZ - 0.03);
    root.rotation.set(0, 0, 0);
    driver.accel = 0; driver.prevSpeed = 0; driver.lean = 0;
  }
  function stand(parent) {
    parent.add(root);
    root.position.set(0, 0, 0);
    driver.seated = false; driver.car = null;
  }

  /** c: { steer, speed, throttle, wheel, firstPerson, lookYaw, lookPitch }. Returns { eye:Vector3 } for first person. */
  function drive(dt, c) {
    dt = Math.min(dt, 0.05);
    const car = driver.car, cab = driver.cabin;
    car.updateMatrixWorld(true);
    const first = !!c.firstPerson;
    const steer = c.steer || 0, speed = c.speed || 0;
    driver.accel = damp(driver.accel, dt > 0 ? (speed - driver.prevSpeed) / dt : 0, 6, dt);
    driver.prevSpeed = speed;
    driver.lean = damp(driver.lean, clamp(-steer * speed * 0.035, -0.25, 0.25), 5, dt);
    driver.lookYaw = damp(driver.lookYaw, clamp(c.lookYaw || 0, -2.4, 2.4), 14, dt);
    driver.lookPitch = damp(driver.lookPitch, clamp(c.lookPitch || 0, -1.0, 1.0), 14, dt);
    const ly = driver.lookYaw, lp = driver.lookPitch;
    S.breathe += dt * 1.9;

    B.Hips.position.set(0, cab.seatTopY - cab.floorY + 0.085, -0.04);
    B.Hips.rotation.set(0, 0, 0);
    const accelLean = clamp(driver.accel * 0.006, -0.08, 0.08);
    B.Spine.rotation.set(-0.12 + accelLean + Math.sin(S.breathe) * 0.006, steer * 0.07 + ly * 0.2, driver.lean * 0.5);
    B.Chest.rotation.set(-0.03 + Math.sin(S.breathe) * 0.01, ly * 0.25, driver.lean * 0.35);
    B.Neck.rotation.set(0.03, ly * 0.2, -driver.lean * 0.2);
    B.Head.rotation.set(-lp * 0.8 + 0.05, ly * 0.6, -driver.lean * 0.25);
    for (const p of headParts) p.visible = !first;
    root.updateMatrixWorld(true);

    const carQ = car.getWorldQuaternion(qc);
    const toWorldDir = (x, y, z, out) => out.set(x, y, z).applyQuaternion(carQ);
    const toWorldPt = (x, y, z, out) => car.localToWorld(out.set(x, y, z));
    const tgt = V(), pl = V();
    // legs: ankles to the pedals (driver's right foot works the throttle/brake, left rests)
    for (const side of ['L', 'R']) {
      const sx = B['Thigh_' + side].position.x >= 0 ? 1 : -1;
      toWorldPt(cab.seatX + sx * 0.11, cab.floorY + 0.115 + (sx < 0 ? clamp(c.throttle || 0, 0, 1) * -0.02 : 0), cab.seatZ + 0.52, tgt);
      toWorldDir(sx * 0.12, 1, 0.35, pl);
      solveLimb(B['Thigh_' + side], B['Shin_' + side], limbLen['leg' + side], tgt, pl);
      worldQuatTo(B['Foot_' + side], qa.copy(carQ).multiply(qb.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.32 + (sx < 0 ? (c.throttle || 0) * 0.12 : 0))));
    }
    // arms: wrists on the rim at "ten and two", following the wheel as it turns
    const wheel = c.wheel;
    for (const side of ['L', 'R']) {
      const sx = B['Shoulder_' + side].position.x >= 0 ? 1 : -1;
      if (wheel) {
        wheel.updateWorldMatrix(true, false);
        wheel.localToWorld(tgt.set(sx * 0.135, 0.07, 0.0));
      } else toWorldPt(cab.seatX + sx * 0.13, cab.beltY - 0.02, cab.seatZ + 0.3, tgt);
      toWorldDir(sx * 0.55, -0.8, -0.3, pl);
      solveLimb(B['Shoulder_' + side], B['Forearm_' + side], limbLen['arm' + side], tgt, pl);
    }
    root.updateMatrixWorld(true);
    // eye = the studio face's eye line, nudged forward so the near plane never clips the head
    const eye = built.meta.eyeGroup.getWorldPosition(new THREE.Vector3()).add(toWorldDir(0, 0.01, 0.07, v4));
    return { eye };
  }

  function snapTo(yawFace) { S.bodyYaw = yawFace; root.rotation.y = yawFace; }
  return { root, update, snapTo, sit, stand, drive, state: S, bones: B, eyeHeight: 1.62 };
}

// ---- small synthesized foot-fall / landing sounds (no assets). Starts only after the first user gesture.
export function createFootsteps() {
  let ctx = null, master = null, noise = null;
  const ensure = () => {
    if (ctx) return ctx.state !== 'closed';
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.55; master.connect(ctx.destination);
      const len = ctx.sampleRate * 0.25, buf = ctx.createBuffer(1, len, ctx.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      noise = buf;
    } catch (e) { ctx = null; return false; }
    return true;
  };
  const resume = () => { if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {}); };
  addEventListener('pointerdown', resume, { passive: true });
  addEventListener('keydown', resume, { passive: true });
  function thud(strength, tone, dur, vol) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = noise;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = tone * (0.85 + Math.random() * 0.3); lp.Q.value = 0.7;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * strength, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(lp); lp.connect(g); g.connect(master); src.start(t, Math.random() * 0.05); src.stop(t + dur + 0.02);
  }
  return {
    step(strength, surface) { thud(strength, surface === 'road' ? 1400 : 950, 0.09, 0.16); },
    land(strength) { thud(strength, 420, 0.22, 0.34); }
  };
}

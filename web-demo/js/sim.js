// Traffic simulation on the junction network (pure logic, no THREE).
//
// * Car following: Intelligent Driver Model against the car ahead, which may be on the next lane of the route.
// * Junctions: a car reserves its connector before entering; a connector whose path crosses a reserved one makes it wait.
// * Signals, stop signs, give-way at the roundabout and pedestrian crossings are stop lines the IDM brakes for.
// * Lanes hand over through connectors, so heading is continuous and cars really turn.
import { sampleLane, buildLane, offsetPolyline } from './lanes.js';

const A_MAX = 1.7, B_COMF = 2.6, T_GAP = 1.15, S0 = 1.8, WB_DEFAULT = 2.6;
const LOOKAHEAD = 45;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function createSim(net, { rand, models, paints, density = .58, maxCars = 700, parked = true }) {
  const { lanes, conns, nodes, crossings, ring } = net;
  const modelKeys = Object.keys(models);
  const WEIGHTS = modelKeys.map(k => [k, 1]);
  const PAINT = (paints || [0xc8cdd4, 0xf1f2ef, 0x1c1e24, 0xe8b116, 0x731d26, 0x1d4ed8, 0xbfa888, 0x4f5a44]).map(c => [c, 1]);
  const pickWeighted = list => { let t = rand() * list.reduce((a, w) => a + w[1], 0); for (const w of list) { t -= w[1]; if (t <= 0) return w[0]; } return list[0][0]; };

  const roadLanes = lanes.filter(l => !l.closed && !l.isConn);
  let time = 0;

  // ---- signal clusters: signalised nodes that touch share one controller so a dual carriageway behaves as one junction
  const sigNodes = nodes.filter(n => n.control === 'signal');
  const clusters = [];
  for (const n of sigNodes) {
    let c = clusters.find(c => c.nodes.some(m => Math.hypot(m.x - n.x, m.z - n.z) < 38));
    if (!c) clusters.push(c = { nodes: [], sig: n.sig, ref: null });
    c.nodes.push(n); n.cluster = c;
    if (c.ref === null) { const m = n.arms.filter(a => a.rank === Math.max(...n.arms.map(b => b.rank)))[0]; c.ref = m.ang; }
  }
  for (const n of sigNodes) {
    for (const a of n.arms) a.phase = Math.abs(Math.cos(a.ang - n.cluster.ref)) >= .6 ? 0 : 1;
    if (!n.arms.some(a => a.phase === 1)) n.arms[n.arms.length - 1].phase = 1;
  }
  // 0 red, 1 yellow, 2 green; `into` is seconds since the state began, `left` seconds until it ends
  function signal(arm, out = {}) {
    const s = arm.node.cluster.sig, half = s.green + s.yellow + s.allred, cyc = half * 2;
    const t = (time + s.off) % cyc, p = t < half ? 0 : 1, local = t - p * half;
    if (arm.phase !== p) { out.state = 0; out.sinceRed = s.allred + local; out.untilGreen = half - local; }
    else if (local < s.green) { out.state = 2; out.sinceRed = 0; out.untilGreen = 0; }
    else if (local < s.green + s.yellow) { out.state = 1; out.sinceRed = 0; out.untilGreen = cyc - local; }
    else { out.state = 0; out.sinceRed = local - s.green - s.yellow; out.untilGreen = cyc - local; }
    return out;
  }
  const sigTmp = {};

  // ---- cars
  const cars = [];
  let nextId = 0;
  function newCar(lane, s, opts = {}) {
    const model = pickWeighted(WEIGHTS);
    const m = models[model];
    const color = pickWeighted(PAINT);
    const car = { id: nextId++, model, color, lane, s, v: lane.speed * .7, fo: m.fo, bo: m.bo, wb: m.wb || WB_DEFAULT, hw: m.hw || .95, queue: [], prev: null, entryS: 0,
      pers: .93 + rand() * .14, th: undefined, x: 0, z: 0, steer: 0, hold: false, grant: false, res: null, stopT: 0, stuckT: 0, exit: null, visible: false, reason: '', hero: null };
    return car;
  }
  function planNext(car) {
    const lane = car.lane;
    car.queue = []; car.grant = false; car.stopT = 0;
    if (lane.ring) { car.exit = chooseExit(car); return; }
    const outs = lane.outs;
    if (!outs || !outs.length) return;
    let c = outs[0];
    if (outs.length > 1) {
      let t = rand() * outs.reduce((a, o) => a + (o.turn === 'straight' ? 1 : o.turn === 'right' ? .55 : .4), 0);
      for (const o of outs) { t -= o.turn === 'straight' ? 1 : o.turn === 'right' ? .55 : .4; if (t <= 0) { c = o; break; } }
    }
    car.queue = [c, c.to];
    if (c.merge) car.entryS = c.merge.s;
  }
  function chooseExit(car) {
    const ps = ring.outer.portals, total = ring.outer.total;
    if (car.lane !== ring.outer || !ps.length) return null;
    const ahead = ps.map(p => ({ p, d: ((p.s - car.s) % total + total) % total })).filter(o => o.d > 12).sort((a, b) => a.d - b.d);
    const ok = ahead.filter(o => !(car.cameFrom && o.p.out.edge === car.cameFrom));
    const list = (ok.length ? ok : ahead).slice(0, 4);
    if (!list.length) return null;
    const w = [.34, .3, .22, .14];
    let t = rand() * list.reduce((a, _, i) => a + w[i], 0);
    for (let i = 0; i < list.length; i++) { t -= w[i]; if (t <= 0) return list[i].p; }
    return list[0].p;
  }

  // initial population
  for (const lane of roadLanes) {
    if (lane.total < 22) continue;
    const spacing = lane.spacing / density;
    const usable = lane.total - 16;
    const count = Math.floor(usable / spacing + rand());
    const phase = rand() * spacing;
    for (let i = 0; i < count; i++) {
      const s = 9 + (phase + i * spacing + (rand() - .5) * spacing * .3) % usable;
      const car = newCar(lane, s);
      cars.push(car);
    }
  }
  if (ring) for (const l of ring.lanes) {
    const spacing = l === ring.outer ? 24 : 30, count = Math.floor(l.total / spacing), phase = rand() * spacing;
    for (let i = 0; i < count; i++) {
      cars.push(newCar(l, (phase + i * spacing + (rand() - .5) * 4) % l.total));
    }
  }
  // thin to the cap, keeping the roundabout fully populated
  if (cars.length > maxCars) {
    const pinned = cars.filter(c => c.lane.ring), rest = cars.filter(c => !c.lane.ring).sort(() => rand() - .5);
    cars.length = 0; cars.push(...pinned, ...rest.slice(0, Math.max(0, maxCars - pinned.length)));
  }
  for (const car of cars) { planNext(car); car.v = Math.min(car.lane.speed, 6) * .6; }

  // ---- parked cars: fixed poses on the kerb of ordinary streets
  const parkedCars = [];
  if (parked) {
    for (const e of net.edges) {
      const r = e.road;
      if (!e.T || r.rank > 2 || r.width < 6.3 || e.tlen < 24) continue;
      for (const side of [-1, 1]) {
        const lane = buildLane(offsetPolyline(e.T, side * (r.width / 2 + .35)), { minLength: 12 });
        if (!lane) continue;
        for (let d = 8 + rand() * 6; d < lane.total - 8; d += 6.4 + rand() * 7) {
          if (rand() > .3) continue;
          const color = pickWeighted(PAINT);
          const p = sampleLane(lane, d);
          const model = pickWeighted(WEIGHTS);
          const m = models[model];
          let dx = p.dx, dz = p.dz;
          if (side < 0) { dx = -dx; dz = -dz; }
          parkedCars.push({ id: nextId++, parked: true, model, color, x: p.x + (rand() - .5) * .2, z: p.z + (rand() - .5) * .2, th: Math.atan2(dz, dx) + (rand() - .5) * .06, fo: m.fo, bo: m.bo });
        }
      }
    }
  }

  // ---- per-frame helpers
  function sortLane(l) { const a = l.cars; for (let i = 1; i < a.length; i++) { const c = a[i]; let j = i - 1; while (j >= 0 && a[j].s > c.s) { a[j + 1] = a[j]; j--; } a[j + 1] = c; } for (let i = 0; i < a.length; i++) a[i].li = i; }
  const allLanes = lanes.concat(conns);
  const ghosts = []; let ghostN = 0;

  // nearest obstacle ahead of `car` along its route: out.gap (front bumper to the other car's rear), out.v
  function leader(car, out) {
    out.gap = Infinity; out.v = 0;
    let lane = car.lane;
    const here = lane.cars;
    // same lane
    const li = car.li;
    let D = lane.total - car.s - car.fo;
    if (li + 1 < here.length) { const l = here[li + 1]; out.gap = l.s - l.bo - car.s - car.fo; out.v = l.v; return out; }
    if (lane.closed && here.length > 1) {
      const l = here[0]; if (l !== car) { out.gap = D + l.s - l.bo; out.v = l.v; return out; }
    }
    if (lane.closed) return out;
    // following lanes of the route
    let q = 0, cur = lane;
    while (D < LOOKAHEAD && q < car.queue.length) {
      const nl = car.queue[q++];
      const start = nl.ring ? car.entryS : 0;
      if (nl.ring) {
        const tot = nl.total;
        for (const r of nl.cars) {
          if (r.ghostOf === car) continue;
          let rel = r.s - r.bo - start; rel = ((rel + tot / 2) % tot + tot) % tot - tot / 2;
          const g = D + rel;
          if (g >= -.5 && g < out.gap) { out.gap = g; out.v = r.v; }
        }
        if (out.gap < Infinity) return out;
        break;
      }
      // cars on sibling connectors that leave the same lane end are just as much "ahead" as those on our own
      const cands = (q === 1 && !cur.isConn && cur.outs && nl.isConn) ? cur.outs : [nl];
      for (const cn of cands) {
        const l = cn.cars[0];
        if (l && l !== car) { const g = D + l.s - l.bo; if (g < out.gap) { out.gap = g; out.v = l.v; } }
      }
      if (out.gap < Infinity) return out;
      D += nl.total - start;
      cur = nl;
    }
    return out;
  }

  // Ring traffic has priority. A car may enter when no ring car would reach the merge point around the time it does.
  function ringGapOK(car, c) {
    const o = c.merge.lane, sM = c.merge.s, total = o.total;
    const dLine = Math.max(0, car.lane.stopS - car.s - car.fo) + 4.2 + c.total;   // front to merge point
    const v0 = Math.max(car.v, 0);
    const tB = (-v0 + Math.sqrt(v0 * v0 + 2 * A_MAX * .8 * dLine)) / (A_MAX * .8);   // time to cover dLine from speed v0
    for (const r of o.cars) {
      if (r === car || r.ghostOf === car) continue;
      const u = ((sM - r.s) % total + total) % total;           // distance the ring car still has to travel to the merge point
      if (u > total - (r.bo + car.fo + 3)) return false;         // it is sitting on the merge point right now
      if (u > 90) continue;
      const tr = u / Math.max(r.v, 2.5);
      if (tr > tB - 1.3 && tr < tB + 2.2) return false;
    }
    return true;
  }
  function tryGrant(car, c, atStop) {
    const out = c.to;
    // room on the far side so cars never block the junction
    if (!out.ring) {
      const tail = out.cars[0];
      if (tail && tail.s - tail.bo < car.fo + car.bo + 2.5) return false;
    }
    for (const c2 of c.conflicts) {
      if (c2.res.size) { let own = false; for (const r of c2.res) if (r === car) own = true; if (!own) return false; }
      if (c2.ringExit && c2.cars.length) return false;
    }
    if (c.ringEntry && !ringGapOK(car, c)) return false;
    if (atStop) {
      for (const c2 of c.conflicts) {
        const a2 = c2.from;
        if (!a2 || a2.isConn || a2.ring) continue;
        for (const o of a2.cars) { const dist = a2.total - o.s - o.fo; if (dist > -2 && dist / Math.max(o.v, 2) < 4.2) return false; }
      }
    }
    c.res.add(car); car.res = c;
    return true;
  }
  function release(car) { if (car.res) { car.res.res.delete(car); car.res = null; } }

  // desired action at the end of the current lane: returns the distance from the car's front to a stop line (or Infinity)
  function control(car, dt) {
    const lane = car.lane;
    car.reason = '';
    if (lane.isConn || lane.ring) return Infinity;
    const c = car.queue[0];
    const dEnd = lane.total - car.s - car.fo;
    if (!c) {
      // dead end: wait at the very end
      if (lane.to === null || !(lane.outs && lane.outs.length)) { car.reason = 'dead'; return dEnd - .6; }
      return Infinity;
    }
    if (!lane.arm) return Infinity;
    const arm = lane.arm, node = arm.node;
    const dStop = lane.stopS - car.s - car.fo;
    if (dStop < -1.2) return Infinity;
    const v = car.v, brake = v * v / (2 * 6);
    const canStop = dStop > brake - .4;
    const DD = Math.max(9, v * 2.4 + 6);
    // pedestrians on the crossing
    const cr = arm.crossing;
    if (cr && cr.peds > 0 && canStop) { car.reason = 'ped'; return dStop; }
    if (node.control === 'signal') {
      const st = signal(arm, sigTmp).state;
      if (st === 0 && canStop) { car.reason = 'red'; return dStop; }
      if (st === 1 && dStop > v * v / (2 * 3.2) && canStop) { car.reason = 'amber'; return dStop; }
    } else if (arm.stop) {
      if (!car.stopDone) {
        if (v < .35 && dStop < 2.6) car.stopT += dt; else if (v >= .35) car.stopT = 0;
        if (car.stopT >= 1.1) car.stopDone = true; else { car.reason = 'stop'; return dStop; }
      }
    }
    if (c.conflicts.length || c.ringEntry) {
      if (!car.grant && dStop <= DD) {
        if (canStop) car.grant = tryGrant(car, c, !!arm.stop);
        else { c.res.add(car); car.res = c; car.grant = true; }   // too late to brake: commit
      }
      if (!car.grant && dStop <= DD * 1.5) { car.reason = node.control === 'ring' ? 'yield' : 'wait'; return dStop; }
    }
    return Infinity;
  }

  const lead = { gap: Infinity, v: 0 };
  function accel(car, dt) {
    const lane = car.lane;
    let v0 = lane.speed * car.pers;
    const c = car.queue[0];
    if (c && !lane.isConn && !lane.ring) { const dEnd = Math.max(0, lane.total - car.s - car.fo); v0 = Math.min(v0, c.speed + .4 * dEnd); }
    if (lane.isConn) v0 = Math.min(v0, lane.speed);
    if (car.v > 0 && v0 < .5) v0 = .5;
    let acc = A_MAX * (1 - Math.pow(car.v / Math.max(v0, .1), 4));
    leader(car, lead);
    const interact = (gap, vl, s0) => {
      const star = s0 + Math.max(0, car.v * T_GAP + car.v * (car.v - vl) / (2 * Math.sqrt(A_MAX * B_COMF)));
      return -A_MAX * (star / Math.max(gap, .05)) ** 2;
    };
    if (lead.gap < LOOKAHEAD) acc += interact(lead.gap, lead.v, S0) + 0;
    const stopD = control(car, dt);
    if (stopD < LOOKAHEAD) acc = Math.min(acc, A_MAX * (1 - Math.pow(car.v / Math.max(v0, .1), 4)) + interact(stopD + .3, 0, 1.0));
    car.lead = lead.gap;
    return Math.max(acc, -9);
  }

  function respawn(car, cam) {
    for (let t = 0; t < 10; t++) {
      const l = roadLanes[Math.floor(rand() * roadLanes.length)];
      if (l.total < 22 || !(l.outs && l.outs.length)) continue;
      if (cam && Math.hypot(l.xz[0] - cam.x, l.xz[1] - cam.z) < 100) continue;
      if (l.cars.length && l.cars[0].s - l.cars[0].bo < car.fo + car.bo + 8) continue;
      release(car);
      car.respT = time; car.lane = l; car.s = car.fo + 2; car.v = l.speed * .6; car.prev = null; car.th = undefined; car.stopDone = false; car.hold = false; car.cameFrom = null;
      planNext(car);
      l.cars.unshift(car); sortLane(l);
      return true;
    }
    return false;
  }

  function advance(car, dt, cam) {
    const lane = car.lane;
    const s0 = car.s;
    car.s += car.v * dt;
    if (lane.closed) {
      const total = lane.total;
      if (car.exit && lane === ring.outer) {
        const d0 = ((car.exit.s - s0) % total + total) % total, d1 = ((car.exit.s - car.s) % total + total) % total;
        if (d0 < 10 && d1 > d0) {
          const p = car.exit;
          car.prev = { lane, end: p.s }; car.lane = p.conn; car.s = 0; car.queue = [p.out]; car.exit = null; car.cameFrom = null;
          return;
        }
      }
      if (car.s >= total) car.s -= total;
      return;
    }
    while (car.s > car.lane.total) {
      const l = car.lane, over = car.s - l.total;
      const nxt = car.queue[0];
      if (!nxt) { car.s = l.total; car.v = 0; car.hold = true; return; }
      car.undo = { prev: car.prev, lane: l, s: car.s - over, nxt, cameFrom: car.cameFrom, stopDone: car.stopDone };
      car.queue.shift();
      car.prev = { lane: l, end: l.total };
      if (l.isConn && car.res === l) { /* keep reservation until the rear clears */ }
      car.lane = nxt;
      car.s = (nxt.ring ? car.entryS : 0) + over;
      car.hold = false;
      if (!nxt.isConn) { if (l.isConn && l.ringEntry) car.cameFrom = l.from.edge; else if (l.isConn && l.ringExit) car.cameFrom = null; car.stopDone = false; if (!(nxt.ring)) planNext(car); else { car.queue = []; car.exit = chooseExit(car); } car.grant = false; }
    }
  }

  function pose(car, ds) {
    let lane = car.lane;
    if (ds < 0) {
      const p = car.prev;
      if (p) { lane = p.lane; ds = p.end + ds; if (ds < 0) ds += lane.total; } else ds = 0;
    } else if (ds > lane.total) {
      if (lane.closed) ds -= lane.total;
      else { const n = car.queue[0]; if (n) { ds = (n.ring ? car.entryS : 0) + ds - lane.total; lane = n; } else ds = lane.total; }
    }
    return sampleLane(lane, Math.min(ds, lane.total));
  }


  const colGrid = new Map(), colList = [];
  function collide(dt, cam) {
    colGrid.clear(); colList.length = 0;
    const R2 = cam ? (cam.range + 20) * (cam.range + 20) : Infinity;
    for (const car of cars) {
      const lane = car.lane, ss = Math.min(car.s, lane.total);
      const m = sampleLane(lane, ss);
      if (cam && (m.x - cam.x) ** 2 + (m.z - cam.z) ** 2 > R2) { car.col = 0; continue; }
      // body centre between the axles' own reference: front offset minus rear offset
      const mid = (car.fo - car.bo) / 2;
      car.cx = m.x + m.dx * mid; car.cz = m.z + m.dz * mid; car.fx = m.dx; car.fz = m.dz;
      car.half = (car.fo + car.bo) / 2;
      colList.push(car);
      const k = Math.floor(car.cx / 8) * 65536 + Math.floor(car.cz / 8);
      (colGrid.get(k) || colGrid.set(k, []).get(k)).push(car);
    }
    const overlap = (a, b) => {
      // separating-axis test of two oriented rectangles (length along the heading, width across it)
      const axes = [[a.fx, a.fz], [-a.fz, a.fx], [b.fx, b.fz], [-b.fz, b.fx]];
      const dx = b.cx - a.cx, dz = b.cz - a.cz;
      for (const [ax, az] of axes) {
        const ra = Math.abs(a.fx * ax + a.fz * az) * a.half + Math.abs(-a.fz * ax + a.fx * az) * (a.hw + .06);
        const rb = Math.abs(b.fx * ax + b.fz * az) * b.half + Math.abs(-b.fz * ax + b.fx * az) * (b.hw + .06);
        if (Math.abs(dx * ax + dz * az) > ra + rb) return false;
      }
      return true;
    };
    for (const car of colList) car.hit = false;
    for (const a of colList) {
      const gx = Math.floor(a.cx / 8), gz = Math.floor(a.cz / 8);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        for (const b of colGrid.get((gx + ox) * 65536 + gz + oz) || []) {
          if (b.id <= a.id) continue;
          if (Math.abs(a.cx - b.cx) > 9 || Math.abs(a.cz - b.cz) > 9 || !overlap(a, b)) continue;
          // who yields: the one behind along the other's heading; if side by side, the later car
          const lon = (a.cx - b.cx) * b.fx + (a.cz - b.cz) * b.fz;
          const lonB = (b.cx - a.cx) * a.fx + (b.cz - a.cz) * a.fz;
          let loser = lon < -.3 && lonB > -.3 ? a : lonB < -.3 && lon > -.3 ? b : (a.id > b.id ? a : b);
          const winner = loser === a ? b : a;
          if (loser.ghostT > 3.5) loser = winner;     // locked too long: let the other one through
          if (loser.ghostT > 3.5) continue;
          loser.hit = true;
          if (loser.l0 === loser.lane && loser.s0 !== undefined && loser.s0 < loser.s) loser.s = loser.s0;
          else if (loser.undo && loser.lane === loser.undo.nxt && !loser.lane.ring) {
            // it just rolled onto the next lane into another car: put it back at the end of the lane it came from
            const u = loser.undo;
            loser.queue.unshift(loser.lane); loser.lane = u.lane; loser.s = u.s; loser.prev = u.prev; loser.cameFrom = u.cameFrom; loser.stopDone = u.stopDone; loser.undo = null;
          }
          loser.v = 0; loser.reason = loser.reason || 'car';
        }
      }
    }
    for (const car of colList) car.ghostT = car.hit ? (car.ghostT || 0) + dt : 0;
  }

  function step(dt, cam) {
    dt = Math.min(dt, .05);
    time += dt;
    for (const l of allLanes) l.cars.length = 0;
    for (const car of cars) car.lane.cars.push(car);
    // cars that are merging onto, or peeling off, the ring still occupy ring space: show them there as ghosts
    ghostN = 0;
    if (ring) for (const car of cars) {
      const l = car.lane;
      if (!l.isConn) continue;
      let sRing = null;
      if (l.ringEntry && car.grant && l.total - car.s < 22) sRing = l.merge.s - (l.total - car.s);
      else if (l.ringExit && car.s < 12) sRing = l.portalS + car.s;
      if (sRing === null) continue;
      const g = ghosts[ghostN] || (ghosts[ghostN] = { ghost: true });
      ghostN++;
      g.s = ((sRing % ring.outer.total) + ring.outer.total) % ring.outer.total; g.bo = car.bo; g.fo = car.fo; g.v = car.v; g.ghostOf = car; g.lane = ring.outer;
      ring.outer.cars.push(g);
    }
    for (const l of allLanes) if (l.cars.length) sortLane(l);
    // acceleration pass
    for (const car of cars) { car.acc = car.hold ? 0 : accel(car, dt); }
    // integrate
    for (const car of cars) {
      car.v = Math.max(0, car.v + car.acc * dt);
      if (car.lead < .15 && car.v > 0) car.v = Math.min(car.v, 0.5);
      if (car.hold) car.v = 0;
      car.l0 = car.lane; car.s0 = car.s; car.undo = null;
      advance(car, dt, cam);
      // reservation is released once the rear has left the connector
      if (car.res && car.lane !== car.res && (car.lane !== car.res.to || car.s - car.bo > .6)) release(car);
      if (car.lane.isConn && car.res !== car.lane && car.queue.length && !car.res && false) { /* no-op */ }
      if (car.v < .15) car.stuckT += dt; else car.stuckT = 0;
      if (car.hold || car.stuckT > 70 || (car.reason === 'dead' && car.stuckT > 2.5)) {
        const far = !cam || Math.hypot(car.x - cam.x, car.z - cam.z) > 100;
        if (far) { respawn(car, cam); car.stuckT = 0; }
      }
    }
    // crossings: are cars close enough that a pedestrian should wait?
    for (const cr of crossings) {
      let busy = false;
      const arm = cr.arm;
      for (const l of arm.inLanes) for (const c of l.cars) { const d = l.total - c.s - c.fo; if (d > -4 && d < 6 + c.v * 2.4 && (c.v > .6 || d < 3)) busy = true; }
      for (const l of arm.outLanes) for (const c of l.cars) if (c.s - c.bo < 9) busy = true;
      for (const c of conns) if (c.to && c.to.armOut === arm && c.cars.length) busy = true;
      cr.busy = busy;
      if (cr.arm.node.control === 'signal') {
        const sg = signal(arm, sigTmp);
        cr.walkOK = sg.state === 0 && sg.sinceRed > 1.2 && sg.untilGreen > 7;
      } else cr.walkOK = true;
    }

    // hard collision pass: no two bodies may overlap. The car that is behind (or, side by side, the later one) gives way by
    // rolling back to where it was last step. A pair that stays locked for several seconds is released so nothing deadlocks.
    collide(dt, cam);
    // poses (only where somebody can see them)
    const R2 = cam ? cam.range * cam.range : Infinity;
    for (const car of cars) {
      const lane = car.lane;
      const m = sampleLane(lane, Math.min(car.s, lane.total));
      car.x = m.x; car.z = m.z;
      const dx = m.x - (cam ? cam.x : 0), dz = m.z - (cam ? cam.z : 0);
      car.visible = dx * dx + dz * dz <= R2;
      if (!car.visible) { car.th = undefined; continue; }
      const half = car.wb / 2;
      const r = pose(car, car.s - half); const rx = r.x, rz = r.z;
      const f = pose(car, car.s + half); const fx = f.x, fz = f.z, fdx = f.dx, fdz = f.dz;
      let hx = fx - rx, hz = fz - rz; const hl = Math.hypot(hx, hz);
      if (hl > .3) { hx /= hl; hz /= hl; } else { hx = m.dx; hz = m.dz; }
      const target = Math.atan2(hz, hx);
      car.th = car.th === undefined ? target : car.th + wrap(target - car.th) * (1 - Math.exp(-dt * 30));
      car.x = (rx + fx) / 2; car.z = (rz + fz) / 2;
      car.steer = clamp(wrap(Math.atan2(fdz, fdx) - car.th), -.6, .6);
    }
  }

  // pose for far-away consumers (parked cars have fixed poses already)
  function metrics() {
    let moving = 0, stopped = 0, overlaps = 0;
    const reasons = {};
    for (const c of cars) { if (c.v > .3) moving++; else { stopped++; reasons[c.reason || (c.hold ? 'hold' : 'queue')] = (reasons[c.reason || (c.hold ? 'hold' : 'queue')] || 0) + 1; } }
    return { cars: cars.length, moving, stopped, reasons };
  }

  function remove(car) {
    if (car.parked) { const i = parkedCars.indexOf(car); if (i >= 0) parkedCars.splice(i, 1); return; }
    release(car);
    const i = cars.indexOf(car); if (i >= 0) cars.splice(i, 1);
  }

  return { cars, parkedCars, step, remove, signal: arm => signal(arm, {}), metrics, get time() { return time; }, clusters };
}

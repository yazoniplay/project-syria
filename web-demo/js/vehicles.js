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

  // Smooth, lane-width-aware cubic connectors replace the old sideways position
  // blending. Vehicles now physically follow a curved path through each turn.
  const connectorCache = new WeakMap();
  function turnConnector(from,to) {
    let map=connectorCache.get(from);if(!map)connectorCache.set(from,map=new WeakMap());
    let cached=map.get(to);if(cached)return cached;
    const ax=from.xz[(from.n-1)*2],az=from.xz[(from.n-1)*2+1];
    const bx=to.xz[0],bz=to.xz[1];
    const gap=Math.hypot(bx-ax,bz-az);
    if(gap<.15)return null;
    const [atx,atz]=from.t1,[btx,btz]=to.t0;
    const handle=Math.max(2.2,Math.min(9,gap*.48));
    const p0={x:ax,z:az},p1={x:ax+atx*handle,z:az+atz*handle};
    const p3={x:bx,z:bz},p2={x:bx-btx*handle,z:bz-btz*handle};
    const points=[];
    const steps=Math.max(8,Math.min(28,Math.ceil(gap/1.1)));
    for(let i=0;i<=steps;i++){
      const t=i/steps,u=1-t;
      points.push({x:u*u*u*p0.x+3*u*u*t*p1.x+3*u*t*t*p2.x+t*t*t*p3.x,
                   z:u*u*u*p0.z+3*u*u*t*p1.z+3*u*t*t*p2.z+t*t*t*p3.z});
    }
    const connector=buildLane(points);
    if(!connector)return null;
    connector.speed=Math.min(from.speed,to.speed);
    connector.spacing=Math.max(from.spacing,to.spacing);
    connector.connector=true;connector.targetLane=to;
    map.set(to,connector);return connector;
  }

  // Controls are anchored to actual junction geometry, not scattered at arbitrary
  // road endpoints. Every roundabout approach gets a yield sign and a crossing;
  // mapped multi-arm intersections get controls on each incoming approach.
  let trafficTime = 0;
  const signalLamps = [];
  const stopMat = new THREE.MeshStandardMaterial({ color: 0xc9222a, roughness: .68 });
  const signWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .8 });
  const signalHousing = new THREE.MeshStandardMaterial({ color: 0x20272b, roughness: .62, metalness: .25 });
  const signalRed = new THREE.MeshStandardMaterial({ color: 0xe3262e, emissive: 0x6d080b });
  const signalAmber = new THREE.MeshStandardMaterial({ color: 0xffb21c, emissive: 0x684000 });
  const signalGreen = new THREE.MeshStandardMaterial({ color: 0x20c568, emissive: 0x07552a });
  const signalOff = new THREE.MeshStandardMaterial({ color: 0x171b1e, emissive: 0x050505 });
  const stopCanvas = document.createElement('canvas'); stopCanvas.width=256; stopCanvas.height=256;
  const stopCtx = stopCanvas.getContext('2d'); stopCtx.fillStyle='#ffffff'; stopCtx.font='900 72px Arial'; stopCtx.textAlign='center'; stopCtx.textBaseline='middle'; stopCtx.fillText('STOP',128,128);
  const stopTexture = new THREE.CanvasTexture(stopCanvas); stopTexture.colorSpace=THREE.SRGBColorSpace;
  const stopFaceMat = new THREE.MeshBasicMaterial({ map: stopTexture, transparent:true, side:THREE.DoubleSide });
  const addPole = (x,z,height=3.1) => { const p=new THREE.Mesh(new THREE.CylinderGeometry(.075,.095,height,7),signalHousing);p.position.set(x,height/2,z);scene.add(p);return p; };
  const addCrossing = (x,z,tx,tz,width=8) => {
    // tx/tz is the direction of travel; stripes run across the carriageway.
    const yaw=Math.atan2(-tz,tx);
    for(let i=0;i<8;i++){
      const stripe=new THREE.Mesh(new THREE.BoxGeometry(.38,.045,width),signWhite);
      stripe.position.set(x+tx*(i-3.5)*.62,.105,z+tz*(i-3.5)*.62);
      stripe.rotation.y=yaw;scene.add(stripe);
    }
  };
  const addStopSign = (x,z,tx,tz,label='STOP') => {
    const sideX=-tz,sideZ=tx,sx=x+sideX*4.3,sz=z+sideZ*4.3;
    addPole(sx,sz,2.7);
    const plate=new THREE.Mesh(new THREE.CylinderGeometry(.57,.57,.12,8),stopMat);
    plate.rotation.x=Math.PI/2;plate.rotation.z=Math.PI/8;plate.position.set(sx,2.7,sz);scene.add(plate);
    const face=new THREE.Mesh(new THREE.PlaneGeometry(.86,.64),stopFaceMat);
    face.position.set(sx,2.7,sz+.075);scene.add(face);
  };
  const addYieldSign = (x,z,tx,tz) => {
    const sideX=-tz,sideZ=tx,sx=x+sideX*4.1,sz=z+sideZ*4.1;
    addPole(sx,sz,2.65);
    const tri=new THREE.Mesh(new THREE.ConeGeometry(.67,.78,3),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.65}));
    tri.rotation.set(Math.PI/2,0,Math.PI);tri.position.set(sx,2.75,sz+.04);scene.add(tri);
    const redBorder=new THREE.Mesh(new THREE.ConeGeometry(.75,.86,3),stopMat);
    redBorder.rotation.copy(tri.rotation);redBorder.position.set(sx,2.75,sz);scene.add(redBorder);
  };
  const addSignal = (x,z,tx,tz,lane) => {
    const sideX=-tz,sideZ=tx,sx=x+sideX*4.8,sz=z+sideZ*4.8;
    addPole(sx,sz,3.2);
    const head=new THREE.Mesh(new THREE.BoxGeometry(.5,1.3,.42),signalHousing);
    head.position.set(sx,3.55,sz);scene.add(head);
    const bulbs=[];
    for(let i=0;i<3;i++){const bulb=new THREE.Mesh(new THREE.SphereGeometry(.15,10,8),signalOff);bulb.position.set(sx,3.96-i*.4,sz+.225);scene.add(bulb);bulbs.push(bulb);}
    signalLamps.push({lane,bulbs});
  };

  // Roundabout entries are the actual lane ends already matched to the ring.
  // Place yield signs and zebra crossings immediately before the give-way line.
  const ringApproaches = lanes.filter(l=>!l.keep&&l.ringEntry);
  for(const lane of ringApproaches){
    const p=sampleLane(lane,Math.max(0,lane.total-3));
    const cross=sampleLane(lane,Math.max(0,lane.total-12));
    addYieldSign(p.x,p.z,lane.t1[0],lane.t1[1]);
    addCrossing(cross.x,cross.z,lane.t1[0],lane.t1[1],7.5);
    lane.control={type:'yield',phase:0};
  }

  // Build junction clusters from mapped road endpoints. A junction is only accepted
  // when three or more independent approaches meet within the same small area.
  const ends=[];
  for(const lane of lanes){
    if(lane.keep||lane.ringEntry)continue;
    ends.push({lane,x:lane.xz[0],z:lane.xz[1],incoming:false});
    ends.push({lane,x:lane.xz[(lane.n-1)*2],z:lane.xz[(lane.n-1)*2+1],incoming:true});
  }
  const clusters=[];
  for(const e of ends){
    let c=clusters.find(q=>Math.hypot(q.x-e.x,q.z-e.z)<7);
    if(!c){c={x:e.x,z:e.z,ends:[]};clusters.push(c);}
    c.ends.push(e);c.x+=(e.x-c.x)/(c.ends.length);c.z+=(e.z-c.z)/(c.ends.length);
  }
  for(const c of clusters){
    const approaches=c.ends.filter(e=>e.incoming);
    const distinct=new Set(c.ends.map(e=>e.lane));
    if(distinct.size<3||approaches.length<2)continue;
    // Avoid duplicating a control if multiple lane offsets belong to the same road arm.
    const arms=[];
    for(const e of approaches){
      const t=e.lane.t1,angle=Math.atan2(t[1],t[0]);
      if(arms.some(a=>Math.abs(Math.atan2(Math.sin(a.angle-angle),Math.cos(a.angle-angle)))<.24))continue;
      arms.push({lane:e.lane,angle});
    }
    const major=arms.length>=3&&arms.some(a=>a.lane.speed>=10);
    for(const arm of arms){
      const lane=arm.lane;
      const p=sampleLane(lane,Math.max(0,lane.total-8));
      const cross=sampleLane(lane,Math.max(0,lane.total-14));
      if(major){lane.control={type:'signal',phase:Math.abs(lane.t1[0])>Math.abs(lane.t1[1])?0:9};addSignal(p.x,p.z,lane.t1[0],lane.t1[1],lane);}
      else{lane.control={type:'stop',phase:0};addStopSign(p.x,p.z,lane.t1[0],lane.t1[1]);}
      addCrossing(cross.x,cross.z,lane.t1[0],lane.t1[1],Math.max(6,Math.min(11,lane.roadWidth||8)));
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
          } else if (lane.control.type === 'yield') {
            // Yield at the roundabout entry when circulating traffic is close.
            const ring=lane.ringEntry?.lane;
            const busy=ring&&allCars.some(other=>other!==car&&other.lane===ring&&Math.abs(other.s-lane.ringEntry.s)<22);
            if(busy&&remaining<15)velocity=Math.min(velocity,Math.max(0,(remaining-5)*1.15));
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
          } else if (lane.connector) {
            const nxt=lane.targetLane;
            car.lane=lane=nxt;car.s=over;car.stopServed=false;
          } else {
            const nxt = pickNext(lane);
            const curve=nxt&&turnConnector(lane,nxt);
            if (curve) { car.lane=lane=curve;car.s=over;car.stopServed=false; }
            else if(nxt){car.lane=lane=nxt;car.s=over;car.stopServed=false;}
            else { car.s = over % lane.total; car.stopServed = false; }
          }
        } else if (car.lane === lane) car.s += velocity * dt;
        // Connector geometry carries the complete turn; no lateral teleport or
        // exponential snap-back is applied to the vehicle position.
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
      const x = mx, z = mz;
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

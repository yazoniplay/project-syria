// Traffic: the junction network (network.js) is driven by the car-following simulation (sim.js).
// Every car is the exact Syrian Horizons Fleet Studio model. Cars near the camera are full animated rigs
// (separate wheels and steering pivots); the rest are instanced copies of the same baked geometry.
import { createFleet } from './fleet.js';
import { buildNetwork } from './network.js';
import { createSim } from './sim.js';

// Exact eight paint swatches from the supplied Syrian Horizons Fleet Studio.
const PAINT = [0xc8cdd4, 0xf1f2ef, 0x1c1e24, 0xe8b116, 0x731d26, 0x1d4ed8, 0xbfa888, 0x4f5a44];
const MODEL_KEYS = ['sedan', 'pickup', 'rio', 'cerato', 'picanto', 'tucson', 'porter', 'h1'];

export function createTraffic(THREE, mergeGeometries, scene, { roads, roundabout, rand, terrain = null, groundY = .05, maxCars = 700, density = .58, range = 420 }) {
  const fleet = createFleet(THREE, mergeGeometries);
  const net = buildNetwork(roads, roundabout ? roundabout.points : null, { rand });
  const models = {};
  for (const key of MODEL_KEYS) {
    const spec = fleet.SPECS[key];
    models[key] = { fo: spec.L / 2, bo: spec.L / 2, wb: spec.frontWheelZ - spec.rearWheelZ, hw: spec.W / 2 };
  }
  const sim = createSim(net, { rand, models, paints: PAINT, density, maxCars, parked: true });

  const capacity = {};
  for (const key of MODEL_KEYS) capacity[key] = 8;
  for (const c of sim.cars) capacity[c.model]++;
  for (const c of sim.parkedCars) capacity[c.model]++;
  const types = Object.create(null);
  const getType = key => types[key] || (types[key] = { parts: fleet.trafficParts(key, capacity[key], scene), n: 0 });
  const transform = new THREE.Object3D();
  const tint = new THREE.Color();
  const carCount = () => sim.cars.length + sim.parkedCars.length;
  console.info('Traffic network:', net.stats(), 'cars', sim.cars.length, 'parked', sim.parkedCars.length);

  // ---- near-camera cars use the full Fleet Studio rigs; everything further away stays instanced
  const heroGroup = new THREE.Group(); scene.add(heroGroup);
  const heroPool = {}, HERO_MAX = 6, HERO_RANGE = 30, HERO_RANGE2 = HERO_RANGE * HERO_RANGE;
  const hex = c => '#' + c.toString(16).padStart(6, '0');
  const acquire = (car, taken) => {
    const list = heroPool[car.model] || (heroPool[car.model] = []);
    let e = car.hero && car.hero.model === car.model && !taken.has(car.hero) ? car.hero : null;
    if (!e) e = list.find(x => !x.busy && !taken.has(x));
    if (!e) {
      const inst = fleet.instantiate(car.model, hex(car.color));
      heroGroup.add(inst.obj);
      e = { inst, model: car.model, busy: false, car: null };
      list.push(e);
    }
    if (e.car !== car) { fleet.recolor(e.inst, hex(car.color)); e.car = car; }
    taken.add(e);
    return e;
  };
  let warm = 0;
  const warmKeys = Object.keys(fleet.SPECS);
  const warmNext = () => { if (warm < warmKeys.length) { try { fleet.template(warmKeys[warm++]); } catch (e) { console.warn('fleet warm-up', e); } setTimeout(warmNext, 60); } };
  setTimeout(warmNext, 1500);

  const cand = [];
  const camInfo = { x: 0, z: 0, range };
  function update(dt, camera) {
    const cx = camera.position.x, cz = camera.position.z;
    camInfo.x = cx; camInfo.z = cz;
    sim.step(dt, camInfo);
    for (const t of Object.values(types)) t.n = 0;
    cand.length = 0;
    const consider = car => {
      const dx = car.x - cx, dz = car.z - cz, d2 = dx * dx + dz * dz;
      const item = { car, x: car.x, z: car.z, th: car.th, d2 };
      if (d2 < HERO_RANGE2) cand.push(item); else writeInstance(item);
    };
    for (const car of sim.cars) if (car.visible && car.th !== undefined) consider(car);
    const r2 = range * range;
    for (const car of sim.parkedCars) { const dx = car.x - cx, dz = car.z - cz; if (dx * dx + dz * dz <= r2) consider(car); }
    cand.sort((a, b) => a.d2 - b.d2);
    const taken = new Set();
    for (const list of Object.values(heroPool)) for (const e of list) e.busy = false;
    for (let k = 0; k < cand.length; k++) {
      const it = cand[k], car = it.car;
      if (k >= HERO_MAX) { car.hero = null; writeInstance(it); continue; }
      const e = acquire(car, taken); e.busy = true; car.hero = e;
      const o = e.inst.obj;
      o.visible = true;
      const ps = pose(car, it.x, it.z, it.th);
      o.position.set(it.x, groundY + ps.y, it.z);
      o.rotation.order = 'YXZ';
      o.rotation.set(-ps.pitch, Math.PI / 2 - it.th, 0);
      if (!car.parked) {
        const want = -car.steer;
        e.steer = (e.steer || 0) + (want - (e.steer || 0)) * (1 - Math.exp(-dt * 12));
        for (const w of e.inst.wheels) w.rotation.x += car.v * dt / e.inst.wheelR;
      } else e.steer = 0;
      for (const st of e.inst.steers) st.rotation.y = e.steer;
    }
    for (const list of Object.values(heroPool)) for (const e of list) if (!e.busy) e.inst.obj.visible = false;
    for (const t of Object.values(types)) for (const part of t.parts) {
      part.mesh.count = t.n;
      part.mesh.instanceMatrix.needsUpdate = true;
      if (part.paint && part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
    }
  }

  // Ground under a point for this car: flat on the surface, following the underpass profile on the tunnel carriageways.
  const levelAt = (car, x, z) => (terrain && terrain.h ? terrain.h(x, z) : 0) + ((car.lane && car.lane.under && terrain && terrain.under) ? -terrain.under(x, z) : 0);
  const pose = (car, x, z, th) => {
    const half = (car.wb || 2.6) / 2, fx = Math.cos(th) * half, fz = Math.sin(th) * half;
    const yf = levelAt(car, x + fx, z + fz), yr = levelAt(car, x - fx, z - fz);
    poseOut.y = (yf + yr) / 2; poseOut.pitch = Math.atan2(yf - yr, half * 2);
    return poseOut;
  };
  const poseOut = { y: 0, pitch: 0 };

  function writeInstance(it) {
    const car = it.car, t = getType(car.model), i = t.n++;
    if (i >= capacity[car.model]) { t.n--; return; }
    const ps = pose(car, it.x, it.z, it.th);
    transform.position.set(it.x, groundY + ps.y, it.z);
    transform.rotation.order = 'YXZ';
    transform.rotation.set(-ps.pitch, Math.PI / 2 - it.th, 0);
    transform.scale.set(1, 1, 1);
    transform.updateMatrix();
    tint.setHex(car.color);
    for (const part of t.parts) {
      part.mesh.setMatrixAt(i, transform.matrix);
      if (part.paint && part.mesh.instanceColor) {
        const a = part.mesh.instanceColor.array, o = i * 3;
        a[o] = tint.r; a[o + 1] = tint.g; a[o + 2] = tint.b;
      }
    }
  }

  // Use the same world-space vehicle centre as the renderer. Include moving
  // traffic as well as parked vehicles so the interaction matches what players see.
  const vehicleAt = car => ({ x: car.x, z: car.z, heading: car.th === undefined ? 0 : car.th });
  const everyCar = () => sim.cars.concat(sim.parkedCars);
  function findNearbyParked(x,z,radius=9.5) {
    let best=null,bestD=radius;
    for(const car of everyCar()){
      if(car.th===undefined)continue;
      const p=vehicleAt(car),d=Math.hypot(p.x-x,p.z-z);
      if(d<bestD){bestD=d;best={...p,d,model:car.model};}
    }
    return best;
  }
  function enterNearestParked(x,z,radius=9.5) {
    let best=null,bestD=radius;
    for(const car of everyCar()){
      if(car.th===undefined)continue;
      const p=vehicleAt(car),d=Math.hypot(p.x-x,p.z-z);
      if(d<bestD){bestD=d;best={car,p};}
    }
    if(!best)return null;
    const car=best.car;sim.remove(car);if(car.hero){car.hero.inst.obj.visible=false;car.hero=null;}
    const inst=fleet.instantiate(car.model,hex(car.color));
    const obj=inst.obj;heroGroup.add(obj);obj.position.set(best.p.x,groundY+(terrain&&terrain.h?terrain.h(best.p.x,best.p.z):0),best.p.z);
    const heading=best.p.heading;
    obj.rotation.y=Math.PI/2-heading;
    const doors=[];
    obj.traverse(n=>{if(n.name&&/Door_(FL|FR)_Pivot$/.test(n.name))doors.push(n);});
    const driverDoor=doors.find(n=>/Door_FL/.test(n.name))||doors[0];
    let doorOpen=false;
    const setDoor=open=>{doorOpen=!!open;for(const d of doors){const side=/FR/.test(d.name)?-1:1;d.userData.target=doorOpen?side*.95:0;}};
    return {car,inst,obj,doors,driverDoor,wheel:obj.getObjectByName('SteeringWheel'),cabin:obj.userData.cabin,heading,speed:0,steer:0,x:best.p.x,z:best.p.z,width:inst.width||2,length:inst.length||4,setDoor,doorOpen};
  }
  function updateDrivenVehicle(v,dt,{throttle=0,steering=0,blocked=()=>false}={}) {
    if(!v)return;
    const accel=throttle>=0?13:18;
    if(Math.abs(throttle)>.03)v.speed+=throttle*accel*dt;else v.speed*=Math.exp(-1.25*dt);
    v.speed=THREE.MathUtils.clamp(v.speed,-9,31);
    // Softer steering: reduce input authority and yaw rate so small joystick
    // movements do not whip the vehicle around at speed.
    const targetSteer=steering*.48*Math.min(1,Math.abs(v.speed)/5);
    v.steer+=(targetSteer-v.steer)*(1-Math.exp(-dt*4.8));
    v.heading+=v.steer*(v.speed/Math.max(2.4,v.length*.72))*.62*dt;
    const nx=v.x+Math.cos(v.heading)*v.speed*dt,nz=v.z+Math.sin(v.heading)*v.speed*dt;
    if(blocked(nx,nz,v.width*.72)){v.speed=0;}
    else if(hitsOtherCar(v,nx,nz)){
      // Car against car: no pass-through; rebound with a little of the impact speed.
      v.speed=-v.speed*.3;v.hitTime=performance.now();
    }else{v.x=nx;v.z=nz;}
    // Vertical motion: the body rides on the terrain under its axles, pitches with the slope, and leaves the ground
    // when the road falls away faster than gravity pulls it down (crests), landing with a speed penalty if hard.
    const groundAt=(x,z)=>terrain&&terrain.h?terrain.h(x,z):0;
    const half=Math.max(1.2,v.length*.3),fx=Math.cos(v.heading)*half,fz=Math.sin(v.heading)*half;
    const yf=groundAt(v.x+fx,v.z+fz),yr=groundAt(v.x-fx,v.z-fz),ground=(yf+yr)/2;
    if(v.y===undefined){v.y=ground;v.vy=0;v.lastGround=ground;v.pitch=0;}
    let airborne=v.y>ground+.04;
    if(!airborne){v.vy=Math.max(-12,Math.min(12,(ground-v.lastGround)/Math.max(dt,1e-3)));}
    v.vy-=9.81*dt;v.y+=v.vy*dt;
    if(v.y<=ground){if(airborne&&v.vy<-5)v.speed*=.75;v.y=ground;v.vy=0;airborne=false;}
    v.lastGround=ground;
    const pitchTarget=airborne?v.pitch:Math.atan2(yf-yr,half*2);
    v.pitch+=(pitchTarget-v.pitch)*(1-Math.exp(-dt*(airborne?1:12)));
    v.obj.position.set(v.x,groundY+v.y,v.z);v.obj.rotation.order='YXZ';v.obj.rotation.set(-v.pitch,Math.PI/2-v.heading,0);
    const ds=Math.abs(v.speed)*dt;
    for(const w of v.inst.wheels)w.rotation.x+=ds/v.inst.wheelR*(v.speed<0?-1:1);
    for(const st of v.inst.steers)st.rotation.y=-v.steer*.48;
    if(v.wheel)v.wheel.rotation.z=-v.steer*4.2;   // ~3/4 turn lock to lock, hands follow the rim
    for(const door of v.doors){const target=door.userData.target||0;door.rotation.y+=(target-door.rotation.y)*(1-Math.exp(-dt*7));}
  }
  // Oriented-rectangle test of the driven car against every other car (moving or parked).
  function hitsOtherCar(v,nx,nz){
    const a={cx:nx,cz:nz,fx:Math.cos(v.heading),fz:Math.sin(v.heading),half:v.length/2,hw:v.width/2};
    for(const car of everyCar()){
      if(car.th===undefined||car===v.car)continue;
      const dx=car.x-nx,dz=car.z-nz;if(dx*dx+dz*dz>64)continue;
      const b={cx:car.x,cz:car.z,fx:Math.cos(car.th),fz:Math.sin(car.th),half:car.fo!==undefined&&car.bo!==undefined?(car.fo+car.bo)/2:2.2,hw:car.hw||.95};
      if(rectsOverlap(a,b))return true;
    }
    return false;
  }
  function rectsOverlap(a,b){
    const axes=[[a.fx,a.fz],[-a.fz,a.fx],[b.fx,b.fz],[-b.fz,b.fx]],dx=b.cx-a.cx,dz=b.cz-a.cz;
    for(const[ax,az]of axes){
      const ra=Math.abs(a.fx*ax+a.fz*az)*a.half+Math.abs(-a.fz*ax+a.fx*az)*a.hw,rb=Math.abs(b.fx*ax+b.fz*az)*b.half+Math.abs(-b.fz*ax+b.fx*az)*b.hw;
      if(Math.abs(dx*ax+dz*az)>ra+rb)return false;
    }
    return true;
  }
  // A walking player (circle) against every car.
  function hitsCircle(x,z,r){
    for(const car of everyCar()){
      if(car.th===undefined)continue;
      const dx=x-car.x,dz=z-car.z;if(dx*dx+dz*dz>49)continue;
      const c=Math.cos(car.th),s=Math.sin(car.th),lx=dx*c+dz*s,lz=-dx*s+dz*c;
      const half=car.fo!==undefined&&car.bo!==undefined?(car.fo+car.bo)/2:2.2,hw=car.hw||.95;
      const qx=Math.max(-half,Math.min(half,lx)),qz=Math.max(-hw,Math.min(hw,lz));
      if(Math.hypot(lx-qx,lz-qz)<r)return true;
    }
    return false;
  }
  function releaseDrivenVehicle(v){if(!v)return;v.setDoor(false);return{x:v.x,z:v.z,heading:v.heading};}

  function setNight(on) { fleet.setNight(on); }

  return { update, setNight, findNearbyParked, enterNearestParked, updateDrivenVehicle, releaseDrivenVehicle, hitsCircle, get carCount() { return carCount(); }, laneCount: net.lanes.length, net, sim };
}

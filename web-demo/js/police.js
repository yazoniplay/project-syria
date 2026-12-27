// Police dispatch and pursuit gameplay for Project Syria.
import { createFleet } from './fleet.js';

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

function makeLivery(THREE,variant){
  const c=document.createElement('canvas');c.width=512;c.height=128;
  const x=c.getContext('2d');
  x.fillStyle=variant==='cid'?'#111827':'#12345b';x.fillRect(0,0,512,128);
  x.fillStyle='#f8fafc';x.fillRect(0,0,512,12);x.fillRect(0,116,512,12);
  x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';
  x.font='900 48px Cairo, Arial';x.fillText(variant==='cid'?'المباحث الجنائية':'الشرطة',256,53);
  x.font='800 23px Arial';x.fillText(variant==='cid'?'CRIMINAL INVESTIGATION':'SYRIAN POLICE',256,91);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}

export function createPoliceDispatch(THREE,mergeGeometries,scene,{groundHeight=()=>0}={}){
  const fleet=createFleet(THREE,mergeGeometries),units=[];
  const lightMat=(color)=>new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:0.2,roughness:.22});
  const blue=lightMat('#1769ff'),red=lightMat('#ef233c');
  function makeUnit(variant,index){
    const inst=fleet.instantiate('tucson','#f1f2ef'),root=inst.obj;
    const decalMat=new THREE.MeshBasicMaterial({map:makeLivery(THREE,variant),transparent:false,side:THREE.DoubleSide,depthWrite:true});
    for(const side of [-1,1]){
      const decal=new THREE.Mesh(new THREE.PlaneGeometry(1.78,.38),decalMat);
      decal.rotation.y=side*Math.PI/2;decal.position.set(side*.947,1.02,-.05);root.add(decal);
    }
    const bar=new THREE.Group();bar.position.set(0,1.76,-.28);root.add(bar);
    const base=new THREE.Mesh(new THREE.BoxGeometry(1.12,.09,.28),new THREE.MeshStandardMaterial({color:'#101820',metalness:.35,roughness:.35}));bar.add(base);
    const b=new THREE.Mesh(new THREE.BoxGeometry(.43,.17,.27),blue),r=new THREE.Mesh(new THREE.BoxGeometry(.43,.17,.27),red);
    b.position.x=-.31;r.position.x=.31;bar.add(b,r);
    const bl=new THREE.PointLight('#1769ff',0,8,2),rl=new THREE.PointLight('#ef233c',0,8,2);
    bl.position.set(-.35,.35,0);rl.position.set(.35,.35,0);bar.add(bl,rl);
    const siren=variant==='cid'?'CID':'POLICE';
    const u={inst,root,variant,index,bar,b,r,bl,rl,phase:Math.random()*6.28,x:0,z:0,heading:0,speed:0,active:false,mode:'off',siren};
    root.visible=false;scene.add(root);units.push(u);return u;
  }
  makeUnit('police',0);makeUnit('cid',1);makeUnit('police',2);
  const state={heat:0,points:0,lastOffence:0,quiet:0,dispatch:0,toastUntil:0,message:'',arrestLock:0};
  const hud=document.createElement('div');
  hud.id='wantedHud';hud.style.cssText='position:fixed;z-index:18;top:calc(12px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);padding:9px 14px;border:1px solid #ffffff30;border-radius:12px;background:#101820e8;color:#fff;font:800 12px system-ui;letter-spacing:.08em;display:none;pointer-events:none;text-align:center;min-width:170px;box-shadow:0 6px 24px #0006';
  document.body.appendChild(hud);
  function announce(msg){state.message=msg;state.toastUntil=performance.now()+2800;hud.style.display='block';}
  function offence(label,points=1){
    const now=performance.now()/1000;if(now-state.lastOffence<5.5)return;
    state.lastOffence=now;state.heat=clamp(state.heat+points,0,5);state.points+=points*100;state.quiet=0;
    announce(label+' · DISPATCH ALERTED');
    state.dispatch=Math.max(state.dispatch,state.heat);
  }
  function nearestSpeedLimit(net,x,z){
    let best=null,bd=Infinity;
    for(const l of net?.lanes||[]){if(l.closed||l.isConn||!l.xz)continue;
      for(let i=0;i<l.n;i+=Math.max(1,Math.floor(l.n/10))){const dx=l.xz[i*2]-x,dz=l.xz[i*2+1]-z,d=dx*dx+dz*dz;if(d<bd){bd=d;best=l;}}
    }
    return best&&bd<18*18?best.speed:11;
  }
  function checkViolations(dt,p,traffic,people){
    if(!p.driving||!traffic)return;
    const v=Math.abs(p.speed||0),limit=nearestSpeedLimit(traffic.net,p.x,p.z);
    if(v>limit*1.35&&v>9){state.speedT=(state.speedT||0)+dt;if(state.speedT>2.2){offence('SPEEDING',1);state.speedT=0;}}
    else state.speedT=0;
    let redNear=false;
    for(const n of traffic.net.nodes||[]){if(n.control!=='signal')continue;const d=Math.hypot(n.x-p.x,n.z-p.z);if(d<7.5&&v>1.8){const arms=n.arms||[];let approach=null,angle=Infinity;for(const arm of arms){const a=Math.abs(wrap((arm.ang??p.heading)-p.heading));if(a<angle){angle=a;approach=arm;}}if(approach&&traffic.sim.signal(approach).state===0)redNear=true;}if(redNear)break;}
    if(redNear&&!state.redLatch){offence('RED LIGHT VIOLATION',1);state.redLatch=true;}if(!redNear)state.redLatch=false;
    const hitCar=(traffic.sim.cars||[]).some(c=>!c.parked&&Math.hypot(c.x-p.x,c.z-p.z)<3.05&&v>4&&Math.abs(c.v||0)>1.5);
    if(hitCar&&!state.carLatch){offence('VEHICLE COLLISION',1);state.carLatch=true;}if(!hitCar)state.carLatch=false;
    const walkers=people?.targetsNear?.(p.x,p.z,24,8)||[];
    const hitPed=walkers.some(w=>w.distance<1.55&&v>2.5);
    if(hitPed&&!state.pedLatch){offence('PEDESTRIAN COLLISION',2);state.pedLatch=true;}if(!hitPed)state.pedLatch=false;
  }
  function dispatch(p){
    const wanted=Math.ceil(state.heat);
    if(!wanted||!p.driving)return;
    const count=Math.min(3,Math.max(1,Math.ceil(wanted/2)));
    for(let i=0;i<count;i++){
      const u=units[i];if(u.active)continue;
      const back=24+i*12,side=(i%2?1:-1)*(5+i*2);
      u.x=p.x-Math.cos(p.heading)*back-Math.sin(p.heading)*side;
      u.z=p.z-Math.sin(p.heading)*back+Math.cos(p.heading)*side;
      u.heading=p.heading;u.speed=0;u.active=true;u.root.visible=true;u.mode='code3';
      u.root.position.set(u.x,groundHeight(u.x,u.z)+.05,u.z);
      announce('POLICE DISPATCH · '+count+' UNIT'+(count>1?'S':'')+' RESPONDING');
    }
  }
  function update(dt,player,traffic,people){
    const p=player;
    if(p.driving)checkViolations(dt,p,traffic,people);
    if(state.heat>0&&performance.now()/1000-state.lastOffence>18){
      state.quiet+=dt;if(state.quiet>12){state.heat=Math.max(0,state.heat-1);state.quiet=0;announce('WANTED LEVEL REDUCED');}
    }else state.quiet=0;
    if(state.heat>0)dispatch(p);
    let active=0,nearest=Infinity;
    for(const u of units){
      if(!u.active)continue;active++;
      const dx=p.x-u.x,dz=p.z-u.z,d=Math.hypot(dx,dz);nearest=Math.min(nearest,d);
      const desired=Math.atan2(dz,dx),delta=wrap(desired-u.heading);
      const turn=clamp(delta,-1.7*dt,1.7*dt);u.heading+=turn;
      const cap=state.heat>=4?23:state.heat>=2?20:17;
      const target= d>9?cap:clamp(d*1.15,0,cap);
      u.speed+=(target-u.speed)*(1-Math.exp(-dt*(target>u.speed?1.8:3.8)));
      u.x+=Math.cos(u.heading)*u.speed*dt;u.z+=Math.sin(u.heading)*u.speed*dt;
      u.root.position.set(u.x,groundHeight(u.x,u.z)+.05,u.z);
      u.root.rotation.set(0,Math.PI/2-u.heading,0);
      u.inst.wheels.forEach(w=>w.rotation.x+=u.speed*dt/(u.inst.wheelR||.37));
      u.inst.steers.forEach(w=>w.rotation.y=clamp(delta,-.48,.48));
      u.phase+=dt*13;const pulse=Math.sin(u.phase)>0;
      u.b.material= pulse?blue:red;u.r.material=pulse?red:blue;
      u.bl.intensity=pulse?2.8:.15;u.rl.intensity=pulse? .15:2.8;
      if(u.inst.wheels.length)u.inst.wheels.forEach(()=>{});
      if(d<3.6&&(u.speed>1.5||v<2.2)&&state.arrestLock<=0){
        state.arrestLock=8;state.heat=0;state.quiet=0;state.dispatch=0;
        for(const x of units){x.active=false;x.root.visible=false;x.speed=0;}
        if(p.vehicle)p.vehicle.speed=0;
        announce('BUSTED · VEHICLE IMPOUNDED');state.toastUntil=performance.now()+4500;
      }
    }
    state.arrestLock=Math.max(0,state.arrestLock-dt);
    if(state.heat===0&&performance.now()/1000-state.lastOffence>5){for(const u of units){u.active=false;u.root.visible=false;u.speed=0;}}
    if(state.toastUntil>performance.now()){
      const stars='★'.repeat(Math.ceil(state.heat))+'☆'.repeat(5-Math.ceil(state.heat));
      hud.innerHTML='<div style="font-size:17px;letter-spacing:4px;color:#ffd45a">'+stars+'</div><div style="margin-top:3px">'+(state.message||'POLICE ALERT')+'</div><div style="margin-top:4px;font-size:10px;color:#b9c9d2">WANTED '+Math.ceil(state.heat)+'/5 · '+(active?active+' UNIT(S) PURSUING':'DISPATCH WATCHING')+'</div>';
      hud.style.display='block';
    }else if(state.heat===0)hud.style.display='none';
  }
  return {update,get wanted(){return Math.ceil(state.heat);},get points(){return state.points;}};
}

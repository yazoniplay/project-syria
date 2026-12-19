// Procedural trees for Umayyad Square: plane tree, olive and Italian cypress.
//
// Each tree is a tapered, branching trunk plus a few hundred alpha-cut leaf cards drawn from a
// canvas leaf atlas. Cards face outward from the crown, and their lighting normals point away
// from the crown centre, so a crown shades as one soft volume instead of hundreds of flat
// squares. There are no network dependencies, so the trees render the same everywhere.
//
// createTreeModels(THREE) returns { plane, olive, cypress }, each an array of
// { geometry, material, foliage } parts that share one local origin (base of the trunk).

function rng(seed){
  let s=seed>>>0;
  return ()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
}

// ---------------------------------------------------------------- textures

function leafAtlas(THREE,kind,seed){
  const r=rng(seed),CELL=256,c=document.createElement('canvas');c.width=c.height=CELL*2;
  const g=c.getContext('2d');
  const palettes={
    plane:['#4f7a2e','#5d8a34','#6c9a3c','#3f6a27','#799f45'],
    olive:['#7c8f62','#8ea06f','#6f8458','#9aab7c','#677b50'],
    cypress:['#233f26','#2c4b2b','#1f3722','#35572f','#2a4528'],
    shrub:['#2d5a2b','#3a6b30','#244b25','#46783a','#335f2e'],
    shrubRed:['#5a1f2e','#6e2638','#4a1a2a','#7c2f3f','#3d1d2c']
  }[kind];
  for(let cell=0;cell<4;cell++){
    g.save();g.translate((cell%2)*CELL,Math.floor(cell/2)*CELL);
    g.beginPath();g.rect(0,0,CELL,CELL);g.clip();
    if(kind==='plane'){
      // Large palmate leaves: a lobed star shape with a pale central vein.
      for(let i=0;i<11;i++){
        const x=30+r()*(CELL-60),y=30+r()*(CELL-60),size=34+r()*26,rot=r()*Math.PI*2;
        g.save();g.translate(x,y);g.rotate(rot);
        const col=palettes[Math.floor(r()*palettes.length)];
        g.fillStyle=col;g.strokeStyle='rgba(20,40,10,.55)';g.lineWidth=1.5;
        g.beginPath();
        for(let k=0;k<10;k++){
          const a=k*Math.PI/5,rad=k%2?size*.55:size;
          k?g.lineTo(Math.cos(a)*rad,Math.sin(a)*rad):g.moveTo(Math.cos(a)*rad,Math.sin(a)*rad);
        }
        g.closePath();g.fill();g.stroke();
        g.strokeStyle='rgba(225,235,170,.55)';g.lineWidth=1.2;
        for(let k=0;k<5;k++){const a=k*Math.PI*2/5;g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(a)*size*.8,Math.sin(a)*size*.8);g.stroke();}
        g.restore();
      }
    }else if(kind==='olive'){
      // Narrow lanceolate leaves along thin twigs, silver on one side.
      for(let t=0;t<7;t++){
        const x0=20+r()*(CELL-40),y0=CELL-10,ang=-Math.PI/2+(r()-.5)*1.1,len=100+r()*110;
        g.strokeStyle='#5a4f3a';g.lineWidth=2;g.beginPath();g.moveTo(x0,y0);
        const ex=x0+Math.cos(ang)*len,ey=y0+Math.sin(ang)*len;g.lineTo(ex,ey);g.stroke();
        for(let i=0;i<12;i++){
          const u=.12+i/12*.88,px=x0+(ex-x0)*u,py=y0+(ey-y0)*u;
          for(const side of [-1,1]){
            const a=ang+side*(.8+r()*.4),l=26+r()*14;
            g.save();g.translate(px,py);g.rotate(a);
            g.fillStyle=palettes[Math.floor(r()*palettes.length)];
            g.beginPath();g.ellipse(l/2,0,l/2,4.2,0,0,Math.PI*2);g.fill();
            g.strokeStyle='rgba(210,220,190,.55)';g.lineWidth=1;g.beginPath();g.moveTo(0,0);g.lineTo(l,0);g.stroke();
            g.restore();
          }
        }
      }
    }else if(kind==='shrub'||kind==='shrubRed'){
      // Small round leaves packed into an irregular disc; the red form carries a few blossoms.
      for(let i=0;i<190;i++){
        const a=r()*Math.PI*2,rad=Math.sqrt(r())*(CELL*.42),x=CELL/2+Math.cos(a)*rad,y=CELL/2+Math.sin(a)*rad;
        const l=15+r()*13;g.save();g.translate(x,y);g.rotate(r()*Math.PI*2);
        g.fillStyle=palettes[Math.floor(r()*palettes.length)];g.strokeStyle='rgba(10,25,10,.45)';g.lineWidth=1;
        g.beginPath();g.ellipse(0,0,l,l*.62,0,0,Math.PI*2);g.fill();g.stroke();g.restore();
      }
      if(kind==='shrubRed'){
        for(let i=0;i<26;i++){
          const a=r()*Math.PI*2,rad=Math.sqrt(r())*(CELL*.38),x=CELL/2+Math.cos(a)*rad,y=CELL/2+Math.sin(a)*rad;
          g.fillStyle=['#e8588a','#f2a0bc','#f7e4ea'][i%3];g.beginPath();g.arc(x,y,4+r()*4,0,Math.PI*2);g.fill();
        }
      }
    }else{
      // Cypress: dense scale foliage, drawn as overlapping short feathery sprigs.
      for(let i=0;i<150;i++){
        const x=r()*CELL,y=r()*CELL,l=16+r()*26,a=r()*Math.PI*2;
        g.save();g.translate(x,y);g.rotate(a);
        g.fillStyle=palettes[Math.floor(r()*palettes.length)];
        g.beginPath();g.ellipse(0,0,l,5+r()*4,0,0,Math.PI*2);g.fill();
        g.restore();
      }
    }
    g.restore();
  }
  const tex=new THREE.CanvasTexture(c);
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;tex.generateMipmaps=true;
  return tex;
}

function barkTexture(THREE,kind,seed){
  const r=rng(seed),W=128,H=256,c=document.createElement('canvas');c.width=W;c.height=H;
  const g=c.getContext('2d');
  const base={plane:'#a89d86',olive:'#7a6c58',cypress:'#6b5a49'}[kind];
  g.fillStyle=base;g.fillRect(0,0,W,H);
  if(kind==='plane'){
    // Plane bark flakes off in cream and olive-green patches.
    for(let i=0;i<70;i++){
      g.fillStyle=['rgba(222,214,184,.55)','rgba(120,128,92,.45)','rgba(90,78,62,.35)'][i%3];
      g.beginPath();g.ellipse(r()*W,r()*H,6+r()*14,10+r()*24,r()*.4,0,Math.PI*2);g.fill();
    }
  }
  for(let i=0;i<90;i++){
    g.strokeStyle=`rgba(${r()<.5?'30,24,18':'230,220,200'},${.08+r()*.16})`;g.lineWidth=1+r()*2;
    const x=r()*W,y=r()*H;g.beginPath();g.moveTo(x,y);g.lineTo(x+(r()-.5)*6,y+20+r()*70);g.stroke();
  }
  const tex=new THREE.CanvasTexture(c);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

// ---------------------------------------------------------------- geometry builder

class Builder{
  constructor(THREE){
    this.T=THREE;this.pos=[];this.nor=[];this.uv=[];this.col=[];this.idx=[];
  }
  vertex(p,n,u,v,c=[1,1,1]){
    this.pos.push(p.x,p.y,p.z);this.nor.push(n.x,n.y,n.z);this.uv.push(u,v);this.col.push(c[0],c[1],c[2]);
    return this.pos.length/3-1;
  }
  // Tapered tube between two points; seg sides, open ends.
  tube(a,b,r0,r1,seg=6){
    const T=this.T,dir=new T.Vector3().subVectors(b,a),len=dir.length();dir.normalize();
    const ref=Math.abs(dir.y)>.95?new T.Vector3(1,0,0):new T.Vector3(0,1,0);
    const u=new T.Vector3().crossVectors(dir,ref).normalize(),v=new T.Vector3().crossVectors(dir,u).normalize();
    const base=this.pos.length/3;
    for(let ring=0;ring<2;ring++){
      const p=ring?b:a,rad=ring?r1:r0;
      for(let i=0;i<=seg;i++){
        const ang=i/seg*Math.PI*2,n=new T.Vector3().addScaledVector(u,Math.cos(ang)).addScaledVector(v,Math.sin(ang));
        const pos=new T.Vector3().copy(p).addScaledVector(n,rad);
        this.vertex(pos,n,i/seg*2,ring*len*.5);
      }
    }
    for(let i=0;i<seg;i++){
      const a0=base+i,a1=base+i+1,b0=base+seg+1+i,b1=base+seg+2+i;
      this.idx.push(a0,b0,a1,a1,b0,b1);
    }
  }
  // Leaf card: centre, two in-plane axes (already scaled), lighting normal, atlas cell, tint.
  card(center,axisX,axisY,normal,cell,tint){
    const T=this.T,ox=(cell%2)*.5,oy=Math.floor(cell/2)*.5;
    const base=this.pos.length/3,corners=[[-1,-1,0,0],[1,-1,1,0],[1,1,1,1],[-1,1,0,1]];
    for(const [sx,sy,u,v] of corners){
      const p=new T.Vector3().copy(center).addScaledVector(axisX,sx).addScaledVector(axisY,sy);
      this.vertex(p,normal,ox+u*.5,oy+v*.5,tint);
    }
    this.idx.push(base,base+1,base+2,base,base+2,base+3);
  }
  build(){
    const T=this.T,g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.nor,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(this.col,3));
    g.setIndex(this.idx);g.computeBoundingSphere();return g;
  }
}

// Scatter cards around a point. `crown` is the crown centre, used for the lighting normal.
function scatterCards(THREE,builder,rand,{at,count,radius,size,crown,squash=1,sizeVar=.4,upBias=.35}){
  const T=THREE;
  for(let i=0;i<count;i++){
    const off=new T.Vector3(rand()-.5,(rand()-.5)*squash,rand()-.5).normalize().multiplyScalar(radius*Math.cbrt(rand()));
    const center=new T.Vector3().copy(at).add(off);
    const radial=new T.Vector3().subVectors(center,crown);
    const dist=radial.length()||1;radial.divideScalar(dist);
    const light=new T.Vector3().copy(radial);light.y+=upBias;light.normalize();
    // The card plane is tilted randomly around the radial direction so crowns look layered.
    const planeN=new T.Vector3(radial.x+(rand()-.5)*1.4,radial.y+(rand()-.5)*1.4,radial.z+(rand()-.5)*1.4).normalize();
    const t=new T.Vector3().crossVectors(new T.Vector3(0,1,0),planeN);
    if(t.lengthSq()<1e-4)t.set(1,0,0);t.normalize();
    const b=new T.Vector3().crossVectors(planeN,t).normalize();
    const rot=rand()*Math.PI*2,cs=Math.cos(rot),sn=Math.sin(rot);
    const s=size*(1-sizeVar/2+rand()*sizeVar);
    const ax=new T.Vector3().copy(t).multiplyScalar(cs*s).addScaledVector(b,sn*s);
    const ay=new T.Vector3().copy(b).multiplyScalar(cs*s).addScaledVector(t,-sn*s);
    // Darker inside the crown, lighter on the outer surface.
    const shade=.62+.38*Math.min(1,dist/(radius*2.8+1.2))+(rand()-.5)*.12;
    builder.card(center,ax,ay,light,Math.floor(rand()*4),[shade,shade,shade*.97]);
  }
}

// ---------------------------------------------------------------- species

function planeTree(THREE,seed){
  const T=THREE,r=rng(seed),trunk=new Builder(T),leaves=new Builder(T);
  const lean=new T.Vector3((r()-.5)*.35,0,(r()-.5)*.35);
  const top=new T.Vector3(lean.x,3.7,lean.z);
  trunk.tube(new T.Vector3(0,-.1,0),new T.Vector3(lean.x*.4,1.9,lean.z*.4),.40,.31,8);
  trunk.tube(new T.Vector3(lean.x*.4,1.9,lean.z*.4),top,.31,.27,8);
  const crown=new T.Vector3(lean.x,7.4,lean.z);
  const limbs=5+Math.floor(r()*2);
  for(let i=0;i<limbs;i++){
    const a=i/limbs*Math.PI*2+r()*.5,out=2.2+r()*1.6,up=2.2+r()*1.6;
    const end=new T.Vector3(top.x+Math.cos(a)*out,top.y+up,top.z+Math.sin(a)*out);
    trunk.tube(top,end,.2,.09,6);
    for(let s=0;s<3;s++){
      const sa=a+(s-1)*.9+(r()-.5)*.4,sub=new T.Vector3(end.x+Math.cos(sa)*(1.2+r()*1.2),end.y+.6+r()*1.4,end.z+Math.sin(sa)*(1.2+r()*1.2));
      trunk.tube(end,sub,.09,.035,5);
      scatterCards(T,leaves,r,{at:sub,count:9,radius:1.55,size:1.05,crown,squash:.8});
    }
    scatterCards(T,leaves,r,{at:new T.Vector3((top.x+end.x)/2+Math.cos(a)*.9,end.y+.2,(top.z+end.z)/2+Math.sin(a)*.9),count:6,radius:1.7,size:1.05,crown,squash:.8});
  }
  scatterCards(T,leaves,r,{at:crown.clone().add(new T.Vector3(0,.6,0)),count:20,radius:2.6,size:1.1,crown,squash:.7});
  return {trunk:trunk.build(),leaves:leaves.build()};
}

function oliveTree(THREE,seed){
  const T=THREE,r=rng(seed),trunk=new Builder(T),leaves=new Builder(T);
  const stems=2+Math.floor(r()*2),crown=new T.Vector3(0,3.5,0);
  for(let i=0;i<stems;i++){
    const a=i/stems*Math.PI*2+r(),lean=.5+r()*.7;
    const mid=new T.Vector3(Math.cos(a)*lean*.5,1.1,Math.sin(a)*lean*.5);
    const end=new T.Vector3(Math.cos(a+.5)*lean*1.5,2.5+r()*.6,Math.sin(a+.5)*lean*1.5);
    trunk.tube(new T.Vector3(0,-.1,0),mid,.26,.19,7);
    trunk.tube(mid,end,.19,.1,7);
    for(let s=0;s<4;s++){
      const sa=a+s*1.57+r(),tip=new T.Vector3(end.x+Math.cos(sa)*1.4,end.y+.8+r()*1.0,end.z+Math.sin(sa)*1.4);
      trunk.tube(end,tip,.09,.03,5);
      scatterCards(T,leaves,r,{at:tip,count:11,radius:1.35,size:1.0,crown,squash:.9,upBias:.25});
    }
  }
  scatterCards(T,leaves,r,{at:crown,count:26,radius:2.0,size:1.0,crown,squash:.85,upBias:.25});
  return {trunk:trunk.build(),leaves:leaves.build()};
}

function cypressTree(THREE,seed){
  const T=THREE,r=rng(seed),trunk=new Builder(T),leaves=new Builder(T),H=9.5;
  trunk.tube(new T.Vector3(0,-.1,0),new T.Vector3(0,2.4,0),.17,.1,6);
  const crown=new T.Vector3(0,H*.45,0);
  // A flame-shaped column: radius rises quickly, holds, then tapers to the tip.
  for(let i=0;i<150;i++){
    const h=.6+Math.pow(r(),.85)*(H-.6),u=h/H,rad=(.25+1.05*Math.sin(Math.PI*Math.pow(u,.62)))*.9;
    const a=r()*Math.PI*2,rr=rad*Math.sqrt(r());
    const center=new T.Vector3(Math.cos(a)*rr,h,Math.sin(a)*rr);
    scatterCards(T,leaves,r,{at:center,count:1,radius:.05,size:.85+rad*.3,crown:new T.Vector3(0,h,0),squash:.2,sizeVar:.5,upBias:.2});
  }
  return {trunk:trunk.build(),leaves:leaves.build()};
}

function shrubModel(THREE,seed){
  const T=THREE,r=rng(seed),leaves=new Builder(T),crown=new T.Vector3(0,-.2,0);
  scatterCards(T,leaves,r,{at:new T.Vector3(0,.36,0),count:64,radius:.5,size:.36,crown,squash:.5,sizeVar:.5,upBias:.55});
  scatterCards(T,leaves,r,{at:new T.Vector3(0,.25,0),count:18,radius:.3,size:.32,crown,squash:.5,sizeVar:.4,upBias:.5});
  return leaves.build();
}

// ---------------------------------------------------------------- public API

export function createTreeModels(THREE){
  const mk=(kind,variants,seed)=>{
    const atlas=leafAtlas(THREE,kind,seed*7+3),bark=barkTexture(THREE,kind,seed*5+1);
    const trunkMat=new THREE.MeshStandardMaterial({map:bark,roughness:1,color:0xffffff});
    const leafMat=new THREE.MeshStandardMaterial({
      map:atlas,vertexColors:true,alphaTest:.45,side:THREE.DoubleSide,roughness:.88,metalness:0
    });
    const make={plane:planeTree,olive:oliveTree,cypress:cypressTree}[kind];
    const out=[];
    for(let v=0;v<variants;v++){
      const m=make(THREE,seed+v*131);
      out.push([
        {geometry:m.trunk,material:trunkMat,foliage:false},
        {geometry:m.leaves,material:leafMat,foliage:true}
      ]);
    }
    return out;
  };
  return {
    plane:mk('plane',3,41),
    olive:mk('olive',2,77),
    cypress:mk('cypress',2,113)
  };
}

// Low clipped shrubs for the garden rings: createShrubModels(THREE) -> { green, plum }, each an
// array of variants; a variant is [{ geometry, material, foliage:true }].
export function createShrubModels(THREE){
  const mk=(kind,seed)=>{
    const atlas=leafAtlas(THREE,kind,seed*7+3);
    const material=new THREE.MeshStandardMaterial({map:atlas,vertexColors:true,alphaTest:.45,side:THREE.DoubleSide,roughness:.9});
    return [0,1,2].map(v=>[{geometry:shrubModel(THREE,seed+v*57),material,foliage:true}]);
  };
  return {green:mk('shrub',211),plum:mk('shrubRed',307)};
}

// Project Syria: original Damascus-inspired score, layered street ambience and spatial vehicle audio.
export function createAudioSystem() {
  const AC=window.AudioContext||window.webkitAudioContext;
  let ctx=null,master=null,ambience=null,music=null,sfx=null;
  let engineGain,engineFilter,engineA,engineB,engineC,engineNoiseGain;
  let trafficGain,trafficOsc,trafficFilter,trafficPan,passGain;
  let noiseBuffer=null,started=false,starting=null,enabled=true;
  const levels={master:.9,music:.88,ambience:.96,effects:.9};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const rand=(a,b)=>a+Math.random()*(b-a);
  const gain=(v,d)=>{const g=ctx.createGain();g.gain.value=v;g.connect(d);return g;};
  function ensure(){
    if(ctx)return true;if(!AC)return false;
    try{
      ctx=new AC();
      master=gain(levels.master,ctx.destination);ambience=gain(levels.ambience,master);
      music=gain(levels.music,master);sfx=gain(levels.effects,master);
      noiseBuffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
      const d=noiseBuffer.getChannelData(0);let last=0;
      for(let i=0;i<d.length;i++){last=last*.82+(Math.random()*2-1)*.18;d[i]=last;}
      return true;
    }catch(e){ctx=null;return false;}
  }
  function noiseLayer(dest,hz,q,vol,type='bandpass'){
    const src=ctx.createBufferSource();src.buffer=noiseBuffer;src.loop=true;
    const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;
    const g=gain(vol,dest);src.connect(f);f.connect(g);src.start();return{src,filter:f,gain:g};
  }
  function envelope(g,t,peak,duration,attack=.025){
    g.gain.cancelScheduledValues(t);g.gain.setValueAtTime(.0001,t);
    g.gain.exponentialRampToValueAtTime(Math.max(.0002,peak),t+attack);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  }
  function tone(freq,duration,vol,dest=music,wave='sine',end=null,when=null){
    if(!ctx||ctx.state!=='running'||!enabled)return;
    const t=when??ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();
    o.type=wave;o.frequency.setValueAtTime(freq,t);
    if(end)o.frequency.exponentialRampToValueAtTime(Math.max(1,end),t+duration);
    envelope(g,t,vol,duration,.018);o.connect(g);g.connect(dest);o.start(t);o.stop(t+duration+.04);
  }
  function pluck(freq,t,vol=.09){
    const o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();
    o.type='triangle';o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*.997,t+.32);
    f.type='lowpass';f.frequency.setValueAtTime(2400,t);f.frequency.exponentialRampToValueAtTime(520,t+.42);f.Q.value=.7;
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+.72);
    o.connect(f);f.connect(g);g.connect(music);o.start(t);o.stop(t+.75);
    tone(freq*2.01,.22,vol*.19,music,'sine',freq*1.98,t+.012);
  }
  // Original instrumental motif: warm plucked strings, a breathy reed line and a restrained hand-drum pulse.
  const maqam=[[146.83,164.81,196,220,246.94,293.66,329.63],[130.81,146.83,174.61,196,220,261.63,293.66],[116.54,130.81,155.56,174.61,196,233.08,261.63],[138.59,155.56,174.61,207.65,233.08,277.18,311.13]];
  let bar=0;
  function musicBar(t){
    const scale=maqam[bar%maqam.length],root=scale[0]/2;
    tone(root,7.6,.12,music,'sine',null,t);
    tone(root*1.5,7.3,.055,music,'triangle',null,t);
    const seq=[0,2,3,2,4,3,2,1,3,4,5,4,3,2,1,0];
    seq.forEach((n,i)=>{if(i%4!==3||bar%2===0)pluck(scale[n],t+i*.46+(i%4===2?.12:0),i%4===0?.105:.073);});
    // A soft ney-like lead made from a rounded triangle tone with a gentle pitch bend.
    [2,4,5,4,3,2].forEach((n,i)=>tone(scale[n]*2,.62,.034,music,'triangle',scale[n]*2*(i%2?.985:1.012),t+1.1+i*1.02));
    bar++;
  }
  function drum(t,low=false){
    const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';
    o.frequency.setValueAtTime(low?105:190,t);o.frequency.exponentialRampToValueAtTime(low?48:85,t+.12);
    envelope(g,t,low?.22:.105,.16,.004);o.connect(g);g.connect(music);o.start(t);o.stop(t+.18);
    if(!low){const src=ctx.createBufferSource(),f=ctx.createBiquadFilter(),ng=ctx.createGain();src.buffer=noiseBuffer;f.type='highpass';f.frequency.value=2400;ng.gain.setValueAtTime(.0001,t);ng.gain.exponentialRampToValueAtTime(.045,t+.003);ng.gain.exponentialRampToValueAtTime(.0001,t+.055);src.connect(f);f.connect(ng);ng.connect(music);src.start(t);src.stop(t+.06);}
  }
  function bird(at,kind=0){
    const patterns=kind%3===0?[[2250,.13,1.28],[2820,.11,.84],[2480,.2,.76]]:kind%3===1?[[3050,.075,.86],[3650,.09,1.12],[3180,.12,.9],[3480,.16,.8]]:[[1650,.2,1.3],[2070,.16,.8],[1840,.19,1.12]];
    let cursor=at;
    for(const [hz,d,m] of patterns){
      const o=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();o.type='sine';
      o.frequency.setValueAtTime(hz,cursor);o.frequency.exponentialRampToValueAtTime(hz*m,cursor+d);
      f.type='highpass';f.frequency.value=1000;g.gain.setValueAtTime(.0001,cursor);g.gain.exponentialRampToValueAtTime(.22,cursor+.012);g.gain.exponentialRampToValueAtTime(.0001,cursor+d);
      o.connect(f);f.connect(g);g.connect(ambience);o.start(cursor);o.stop(cursor+d+.02);cursor+=d+.055;
    }
  }
  // Formant-shaped synthetic distant conversation; several moving voices overlap so it reads as a public square.
  function voice(at,panValue=0){
    const dur=rand(1.7,3.2),fund=rand(105,205),out=ctx.createGain(),pan=ctx.createStereoPanner();
    const f1=ctx.createBiquadFilter(),f2=ctx.createBiquadFilter(),f3=ctx.createBiquadFilter();
    f1.type=f2.type=f3.type='bandpass';f1.frequency.value=rand(430,760);f1.Q.value=3.5;f2.frequency.value=rand(1050,1650);f2.Q.value=4;f3.frequency.value=rand(2200,2900);f3.Q.value=5;
    pan.pan.value=panValue;out.gain.setValueAtTime(.0001,at);out.gain.linearRampToValueAtTime(rand(.11,.18),at+.16);out.gain.setTargetAtTime(.0001,at+dur-.35,.16);
    for(const [filter,level] of [[f1,.62],[f2,.3],[f3,.12]]){
      const osc=ctx.createOscillator(),g=ctx.createGain();osc.type='sawtooth';osc.frequency.setValueAtTime(fund,at);
      osc.frequency.setValueAtTime(fund*rand(.92,1.08),at+dur*.35);osc.frequency.setValueAtTime(fund*rand(.9,1.1),at+dur*.68);
      g.gain.value=level;osc.connect(filter);filter.connect(g);g.connect(out);osc.start(at);osc.stop(at+dur);
    }
    out.connect(pan);pan.connect(ambience);
  }
  function crowd(at){voice(at,rand(-.85,.85));if(Math.random()>.3)voice(at+rand(.35,.8),rand(-.9,.9));if(Math.random()>.72)voice(at+rand(.9,1.4),rand(-1,1));}
  function distantHorn(at){
    const o=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();o.type='sawtooth';
    o.frequency.setValueAtTime(rand(330,390),at);o.frequency.setValueAtTime(rand(390,455),at+.28);o.frequency.setValueAtTime(rand(330,390),at+.72);
    f.type='lowpass';f.frequency.value=950;g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(.075,at+.08);g.gain.setValueAtTime(.075,at+.82);g.gain.exponentialRampToValueAtTime(.0001,at+1.05);
    o.connect(f);f.connect(g);g.connect(ambience);o.start(at);o.stop(at+1.08);
  }
  function startEngine(){
    engineGain=gain(0,sfx);engineFilter=ctx.createBiquadFilter();engineFilter.type='lowpass';engineFilter.frequency.value=420;engineFilter.connect(engineGain);
    engineA=ctx.createOscillator();engineA.type='sawtooth';engineA.frequency.value=38;engineA.connect(engineFilter);engineA.start();
    engineB=ctx.createOscillator();engineB.type='sine';engineB.frequency.value=76;engineB.connect(engineFilter);engineB.start();
    engineC=ctx.createOscillator();engineC.type='sine';engineC.frequency.value=114;engineC.connect(engineFilter);engineC.start();
    engineNoiseGain=noiseLayer(engineGain,620,.22,.025,'lowpass').gain;
    trafficGain=gain(0,ambience);trafficFilter=ctx.createBiquadFilter();trafficFilter.type='lowpass';trafficFilter.frequency.value=600;
    trafficPan=ctx.createStereoPanner();trafficOsc=ctx.createOscillator();trafficOsc.type='sawtooth';trafficOsc.frequency.value=65;
    trafficOsc.connect(trafficFilter);trafficFilter.connect(trafficPan);trafficPan.connect(trafficGain);trafficOsc.start();
    const pass=noiseLayer(ambience,850,.3,.0001,'lowpass');passGain=pass.gain;
  }
  let musicTimer=null,birdTimer=null,crowdTimer=null,beatTimer=null,hornTimer=null;
  function stopLoops(){
    for(const timer of [musicTimer,birdTimer,crowdTimer,beatTimer,hornTimer])if(timer!==null)clearInterval(timer);
    musicTimer=birdTimer=crowdTimer=beatTimer=hornTimer=null;
  }
  function startLoops(){
    stopLoops();
    if(!ctx||ctx.state!=='running'||!enabled)return;
    musicTimer=setInterval(()=>{if(started&&enabled&&ctx?.state==='running')musicBar(ctx.currentTime+.04);},7700);
    birdTimer=setInterval(()=>{if(!started||!enabled||ctx?.state!=='running')return;const t=ctx.currentTime;bird(t+.02,Math.floor(Math.random()*3));if(Math.random()>.48)bird(t+.8,Math.floor(Math.random()*3));},6500);
    crowdTimer=setInterval(()=>{if(started&&enabled&&ctx?.state==='running')crowd(ctx.currentTime+.02);},3200);
    beatTimer=setInterval(()=>{if(started&&enabled&&ctx?.state==='running'){const t=ctx.currentTime,phase=Math.floor(t*2)%16;if(phase%4===0)drum(t+.01,true);else if(phase%2===0)drum(t+.01,false);}},500);
    hornTimer=setInterval(()=>{if(started&&enabled&&ctx?.state==='running')distantHorn(ctx.currentTime+.02);},30000);
  }
  async function start(){
    if(!enabled)return false;if(!ensure())return false;if(started){startLoops();return true;}
    if(starting){await starting;return started;}
    starting=(async()=>{
      try{if(ctx.state!=='running')await ctx.resume();}catch(e){return false;}
      if(!enabled||ctx.state!=='running')return false;
      started=true;
      noiseLayer(ambience,260,.3,.12,'lowpass');
      noiseLayer(ambience,620,.35,.075,'bandpass');
      noiseLayer(ambience,1450,.6,.035,'bandpass');
      noiseLayer(ambience,3200,.8,.012,'highpass');
      const wind=noiseLayer(ambience,240,.18,.025,'lowpass'),lfo=ctx.createOscillator(),lg=ctx.createGain();
      lfo.frequency.value=.065;lg.gain.value=.012;lfo.connect(lg);lg.connect(wind.gain.gain);lfo.start();
      startEngine();const now=ctx.currentTime;
      musicBar(now+.08);bird(now+.5,0);crowd(now+.9);startLoops();return true;
    })();
    const ok=await starting;starting=null;return ok;
  }
  const resume=()=>{start();};
  addEventListener('pointerdown',resume,{passive:true});addEventListener('keydown',resume,{passive:true});
  addEventListener('visibilitychange',()=>{if(!document.hidden&&started&&ctx?.state==='suspended'&&enabled)ctx.resume().catch(()=>{});});
  function door(opening=true){
    if(!ctx||ctx.state!=='running'||!enabled)return;const t=ctx.currentTime,src=ctx.createBufferSource();src.buffer=noiseBuffer;
    const f=ctx.createBiquadFilter(),g=ctx.createGain();f.type='lowpass';f.frequency.value=opening?680:920;
    envelope(g,t,.22,.24,.015);src.connect(f);f.connect(g);g.connect(sfx);src.start(t,Math.random()*.25);src.stop(t+.26);
    tone(opening?170:130,.16,.15,sfx,'triangle',opening?95:68,t);tone(opening?780:1080,.045,.045,sfx,'square',420,t+.17);
  }

  function update({driving=false,speed=0,throttle=0,night=false,dt=.016,listener=null,trafficCars=[],crowd=0}={}){
    if(!enabled||!ctx||ctx.state!=='running'||!started)return;const t=ctx.currentTime,v=Math.abs(speed);
    if(engineGain){
      const load=driving?clamp(.035+v/125+Math.max(0,throttle)*.055,.025,.25):0;
      const rpm=driving?34+v*3.1+Math.max(0,throttle)*13:30;
      engineGain.gain.setTargetAtTime(load,t,.13);engineA.frequency.setTargetAtTime(rpm,t,.1);
      engineB.frequency.setTargetAtTime(rpm*2.03,t,.1);engineC.frequency.setTargetAtTime(rpm*3.01,t,.1);
      engineFilter.frequency.setTargetAtTime(230+v*10+Math.max(0,throttle)*160,t,.2);
      engineNoiseGain.setTargetAtTime(driving?.018+v/260:.0001,t,.22);
    }
    if(listener&&trafficCars?.length){
      let nearest=null,best=72*72;
      for(const car of trafficCars){if(!car.visible||!Number.isFinite(car.x)||!Number.isFinite(car.z))continue;const dx=car.x-listener.x,dz=car.z-listener.z,d2=dx*dx+dz*dz;if(d2<best){best=d2;nearest={car,dx,dz,d:Math.sqrt(d2)};}}
      if(nearest){const c=nearest.car,level=(1-nearest.d/72)**1.5*(.035+Math.min(1,c.v/8)*.11);
        trafficGain.gain.setTargetAtTime(level,t,.2);trafficPan.pan.setTargetAtTime(clamp(nearest.dx/30,-1,1),t,.18);
        trafficOsc.frequency.setTargetAtTime(42+Math.max(0,c.v||0)*6,t,.2);trafficFilter.frequency.setTargetAtTime(260+Math.max(0,c.v||0)*115,t,.2);
      }else trafficGain.gain.setTargetAtTime(.0001,t,.6);
    }
    if(passGain&&Math.random()<.018){passGain.gain.cancelScheduledValues(t);passGain.gain.setValueAtTime(.0001,t);passGain.gain.linearRampToValueAtTime(rand(.025,.055),t+1.8);passGain.gain.setTargetAtTime(.0001,t+3.5,1.1);}
  }
  function setLevel(kind,value){
    if(!(kind in levels))return;levels[kind]=clamp(Number(value),0,1);
    const node=kind==='master'?master:kind==='music'?music:kind==='ambience'?ambience:sfx;
    if(node&&ctx)node.gain.setTargetAtTime(levels[kind],ctx.currentTime,.05);
  }
  function setEnabled(value){enabled=!!value;if(master&&ctx)master.gain.setTargetAtTime(enabled?levels.master:0,ctx.currentTime,.05);if(enabled)start();else stopLoops();}
  return{start,update,door,setLevel,setEnabled,get state(){return ctx?.state||'unavailable';},get levels(){return{...levels};}};
}

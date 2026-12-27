// Project Syria procedural soundscape: original synth music, layered city ambience and spatial vehicle audio.
export function createAudioSystem() {
  const AC=window.AudioContext||window.webkitAudioContext;
  let ctx=null,master=null,ambience=null,music=null,sfx=null;
  let engineGain,engineFilter,engineA,engineB,engineC,engineNoiseGain;
  let trafficGain,trafficOsc,trafficFilter,trafficPan;
  let noiseBuffer=null,started=false,starting=false,enabled=true;
  const levels={master:.78,music:.82,ambience:.9,effects:.78};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const gain=(v,d)=>{const g=ctx.createGain();g.gain.value=v;g.connect(d);return g;};
  function ensure(){
    if(ctx)return true;if(!AC)return false;
    try{ctx=new AC();master=gain(levels.master,ctx.destination);ambience=gain(levels.ambience,master);music=gain(levels.music,master);sfx=gain(levels.effects,master);
      noiseBuffer=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);const d=noiseBuffer.getChannelData(0);let last=0;
      for(let i=0;i<d.length;i++){last=last*.82+(Math.random()*2-1)*.18;d[i]=last;}return true;
    }catch(e){ctx=null;return false;}
  }
  function noiseLayer(dest,hz,q,vol,type='bandpass'){
    const src=ctx.createBufferSource();src.buffer=noiseBuffer;src.loop=true;
    const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;
    const g=gain(vol,dest);src.connect(f);f.connect(g);src.start();return{src,filter:f,gain:g};
  }
  function tone(freq,duration,vol,dest=music,wave='sine',end=null,when=null){
    if(!ctx||ctx.state!=='running'||!enabled)return;
    const t=when??ctx.currentTime,o=ctx.createOscillator(),g=ctx.createGain();o.type=wave;o.frequency.setValueAtTime(freq,t);
    if(end)o.frequency.exponentialRampToValueAtTime(Math.max(1,end),t+duration);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(Math.max(.0002,vol),t+.035);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    o.connect(g);g.connect(dest);o.start(t);o.stop(t+duration+.03);
  }
  function startEngine(){
    engineGain=gain(0,sfx);engineFilter=ctx.createBiquadFilter();engineFilter.type='lowpass';engineFilter.frequency.value=420;engineFilter.connect(engineGain);
    engineA=ctx.createOscillator();engineA.type='triangle';engineA.frequency.value=38;engineA.connect(engineFilter);engineA.start();
    engineB=ctx.createOscillator();engineB.type='sine';engineB.frequency.value=76;engineB.connect(engineFilter);engineB.start();
    engineC=ctx.createOscillator();engineC.type='sine';engineC.frequency.value=114;engineC.connect(engineFilter);engineC.start();
    engineNoiseGain=noiseLayer(engineGain,520,.22,.035,'lowpass').gain;
    trafficGain=gain(0,ambience);trafficFilter=ctx.createBiquadFilter();trafficFilter.type='lowpass';trafficFilter.frequency.value=480;trafficPan=ctx.createStereoPanner();trafficOsc=ctx.createOscillator();trafficOsc.type='sawtooth';trafficOsc.frequency.value=65;
    trafficOsc.connect(trafficFilter);trafficFilter.connect(trafficPan);trafficPan.connect(trafficGain);trafficOsc.start();
  }
  // Bird calls use several distinct pitch contours rather than one repeated beep.
  function bird(at,kind=0){
    const patterns=kind%3===0?[[2350,.10,1.22],[2780,.09,.83],[2480,.16,.72]]:kind%3===1?[[3200,.055,.82],[3650,.07,1.16],[3000,.08,.91],[3420,.12,.76]]:[[1650,.18,1.32],[2050,.13,.78]];
    let cursor=at;
    for(const [hz,d,m] of patterns){const o=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();o.type='sine';o.frequency.setValueAtTime(hz,cursor);o.frequency.exponentialRampToValueAtTime(hz*m,cursor+d);
      f.type='highpass';f.frequency.value=1100;g.gain.setValueAtTime(.0001,cursor);g.gain.exponentialRampToValueAtTime(.13,cursor+.012);g.gain.exponentialRampToValueAtTime(.0001,cursor+d);
      o.connect(f);f.connect(g);g.connect(ambience);o.start(cursor);o.stop(cursor+d+.02);cursor+=d+.045;}
  }
  // Distant, unintelligible human crowd murmur: soft formant-like vowel layers, not synthetic announcements.
  function chatter(at){
    const dur=1.6+Math.random()*1.5,base=115+Math.random()*55;
    const src=ctx.createBufferSource();src.buffer=noiseBuffer;src.playbackRate.value=.7+Math.random()*.5;
    const formants=[{f:base*7.5,q:3,g:.13},{f:base*14,q:4,g:.095},{f:base*22,q:5,g:.065}];
    const sum=ctx.createGain();sum.gain.setValueAtTime(.0001,at);sum.gain.linearRampToValueAtTime(.9,at+.18);sum.gain.setTargetAtTime(.0001,at+dur-.25,.12);
    for(const x of formants){const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=x.f;f.Q.value=x.q;const g=gain(x.g, sum);src.connect(f);f.connect(g);}
    sum.connect(ambience);src.start(at);src.stop(at+dur);
  }
  let birdClock=0,birdWait=2.2,chatterClock=0,chatterWait=3.5,musicClock=0,bar=0;
  const chords=[[73.42,110,146.83,174.61],[65.41,98,130.81,164.81],[58.27,87.31,116.54,146.83],[69.3,103.83,138.59,164.81]];
  function musicBar(t){
    const chord=chords[bar%chords.length];
    chord.forEach((hz,i)=>tone(hz,7.7,i===0?.19:.105,music,i%2?'triangle':'sine',null,t));
    // Sparse original high-register motif, changing with each chord.
    const scale=[chord[2]*2,chord[3]*2,chord[1]*3,chord[2]*2.5];
    [0,.8,1.65,2.7,3.55,4.35,5.25,6.1,6.85].forEach((offset,i)=>tone(scale[(i+bar)%scale.length]*2,.9,.045,music,'sine',scale[(i+bar)%scale.length]*1.98,t+offset));
    bar++;
  }
  async function start(){
    if(!enabled)return false;if(!ensure())return false;if(started)return true;if(starting){await new Promise(r=>setTimeout(r,120));return started;}starting=true;
    try{if(ctx.state!=='running')await ctx.resume();}catch(e){starting=false;return false;}
    if(!enabled||ctx.state!=='running'){starting=false;return false;}started=true;starting=false;
    noiseLayer(ambience,420,.25,.24,'lowpass');noiseLayer(ambience,1450,.6,.055,'bandpass');noiseLayer(ambience,2600,.8,.018,'highpass');
    // Soft air/wind swell.
    const wind=noiseLayer(ambience,260,.18,.035,'lowpass');const lfo=ctx.createOscillator(),lg=ctx.createGain();lfo.frequency.value=.07;lg.gain.value=.018;lfo.connect(lg);lg.connect(wind.gain.gain);lfo.start();
    musicBar(ctx.currentTime+.08);musicClock=0;startEngine();return true;
  }
  const resume=()=>start();addEventListener('pointerdown',resume,{passive:true});addEventListener('keydown',resume,{passive:true});
  function door(opening=true){
    if(!ctx||ctx.state!=='running'||!enabled)return;const t=ctx.currentTime,src=ctx.createBufferSource();src.buffer=noiseBuffer;
    const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=opening?680:920;const g=ctx.createGain();
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.22,t+.015);g.gain.exponentialRampToValueAtTime(.0001,t+.24);
    src.connect(f);f.connect(g);g.connect(sfx);src.start(t,Math.random()*.25);src.stop(t+.26);
    tone(opening?170:130,.16,.15,sfx,'triangle',opening?95:68,t);tone(opening?780:1080,.045,.045,sfx,'square',420,t+.17);
  }
  function update({driving=false,speed=0,throttle=0,night=false,dt=.016,listener=null,trafficCars=[],crowd=0}={}){
    if(!enabled||!ctx||ctx.state!=='running'||!started)return;const t=ctx.currentTime,v=Math.abs(speed);
    if(engineGain){
      const load=driving?clamp(.035+v/125+Math.max(0,throttle)*.055,.025,.22):0;
      const rpm=driving?34+v*3.1+Math.max(0,throttle)*13:30;
      engineGain.gain.setTargetAtTime(load,t,.13);
      engineA.frequency.setTargetAtTime(rpm,t,.1);engineB.frequency.setTargetAtTime(rpm*2.03,t,.1);engineC.frequency.setTargetAtTime(rpm*3.01,t,.1);
      engineFilter.frequency.setTargetAtTime(210+v*11+Math.max(0,throttle)*150,t,.2);
      engineNoiseGain.setTargetAtTime(driving?.018+v/260:.0001,t,.22);
    }
    // Pick the closest moving traffic car and pan/attenuate it around the listener.
    if(listener&&trafficCars?.length){
      let nearest=null,best=58*58;
      for(const car of trafficCars){if(!car.visible||!Number.isFinite(car.x)||!Number.isFinite(car.z))continue;const dx=car.x-listener.x,dz=car.z-listener.z,d2=dx*dx+dz*dz;if(d2<best){best=d2;nearest={car,dx,dz,d:Math.sqrt(d2)};}}
      if(nearest){const c=nearest.car,level=(1-nearest.d/58)**1.7*(.025+Math.min(1,c.v/8)*.075);trafficGain.gain.setTargetAtTime(level,t,.22);
        trafficPan.pan.setTargetAtTime(clamp(nearest.dx/28,-1,1),t,.18);trafficOsc.frequency.setTargetAtTime(42+Math.max(0,c.v||0)*5.4,t,.2);trafficFilter.frequency.setTargetAtTime(240+Math.max(0,c.v||0)*100,t,.2);
      }else trafficGain.gain.setTargetAtTime(.0001,t,.5);
    }
    birdClock+=dt;if(birdClock>birdWait){birdClock=0;birdWait=1.8+Math.random()*3.2;if(!night||Math.random()>.25){bird(t+.02,Math.floor(Math.random()*3));if(Math.random()>.62)bird(t+.7,Math.floor(Math.random()*3));}}
    chatterClock+=dt;if(chatterClock>chatterWait){chatterClock=0;chatterWait=3.5+Math.random()*4.5;chatter(t+.03);}
    musicClock+=dt;if(musicClock>8){musicClock=0;musicBar(t+.04);}
  }
  function setLevel(kind,value){if(!(kind in levels))return;levels[kind]=clamp(Number(value),0,1);const node=kind==='master'?master:kind==='music'?music:kind==='ambience'?ambience:sfx;if(node&&ctx)node.gain.setTargetAtTime(levels[kind],ctx.currentTime,.05);}
  function setEnabled(value){enabled=!!value;if(master&&ctx)master.gain.setTargetAtTime(enabled?levels.master:0,ctx.currentTime,.05);}
  return{start,update,door,setLevel,setEnabled,get state(){return ctx?.state||'unavailable';},get levels(){return{...levels};}};
}

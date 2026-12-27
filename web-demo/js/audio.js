// Procedural audio for Project Syria. No external audio files or network requests.
export function createAudioSystem() {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master = null, ambience = null, music = null, sfx = null;
  let engineGain = null, engineFilter = null, engineA = null, engineB = null, engineNoiseGain = null;
  let noiseBuffer = null, started = false, enabled = true;
  const levels = { master: 0.72, music: 0.34, ambience: 0.48, effects: 0.72 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const makeNoise = () => {
    const b = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = last * .82 + w * .18; d[i] = last; }
    return b;
  };
  const gain = (value, destination) => { const g = ctx.createGain(); g.gain.value = value; g.connect(destination); return g; };
  function ensure() {
    if (ctx) return true;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = gain(levels.master, ctx.destination);
      ambience = gain(levels.ambience, master);
      music = gain(levels.music, master);
      sfx = gain(levels.effects, master);
      noiseBuffer = makeNoise();
      return true;
    } catch (e) { ctx = null; return false; }
  }
  function noiseLayer(destination, frequency, q, volume, type = 'bandpass') {
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = type; filter.frequency.value = frequency; filter.Q.value = q;
    const g = gain(volume, destination); src.connect(filter); filter.connect(g); src.start();
    return { src, filter, gain: g };
  }
  function startEngine() {
    if (engineGain) return;
    engineGain = gain(0, sfx);
    engineFilter = ctx.createBiquadFilter(); engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420; engineFilter.connect(engineGain);
    engineA = ctx.createOscillator(); engineA.type = 'sawtooth'; engineA.frequency.value = 42; engineA.connect(engineFilter); engineA.start();
    engineB = ctx.createOscillator(); engineB.type = 'triangle'; engineB.frequency.value = 84; engineB.connect(engineFilter); engineB.start();
    const road = noiseLayer(engineGain, 650, .35, .22, 'lowpass'); engineNoiseGain = road.gain;
  }
  function chirp(at, frequency, duration, volume) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(frequency, at); o.frequency.exponentialRampToValueAtTime(frequency * 1.55, at + duration * .55); o.frequency.exponentialRampToValueAtTime(frequency * .8, at + duration);
    g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(volume, at + .018); g.gain.exponentialRampToValueAtTime(.0001, at + duration);
    o.connect(g); g.connect(ambience); o.start(at); o.stop(at + duration + .02);
  }
  let birdClock = 0, birdWait = 5;
  function start() {
    if (!enabled || !ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (started) return;
    started = true;
    // Soft, filtered city air and distant road wash.
    noiseLayer(ambience, 380, .28, .34, 'lowpass');
    noiseLayer(ambience, 1150, .45, .11, 'bandpass');
    // Original, slowly shifting ambient pad: restrained D-minor / suspended voicing.
    const notes = [73.42, 110, 146.83, 164.81];
    notes.forEach((hz, i) => {
      const o = ctx.createOscillator(), g = gain(i === 0 ? .12 : .055, music), f = ctx.createBiquadFilter();
      o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = hz; o.detune.value = (i - 1.5) * 3;
      f.type = 'lowpass'; f.frequency.value = 520; o.connect(f); f.connect(g); o.start();
      const lfo = ctx.createOscillator(), depth = ctx.createGain(); lfo.frequency.value = .035 + i * .009; depth.gain.value = 2 + i * .35; lfo.connect(depth); depth.connect(o.detune); lfo.start();
    });
    startEngine();
  }
  function resume() { start(); }
  addEventListener('pointerdown', resume, { passive: true });
  addEventListener('keydown', resume, { passive: true });
  function oneShot(freq, duration, volume, wave = 'sine', endFreq = null) {
    if (!ctx || ctx.state !== 'running' || !enabled) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = wave; o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t + duration);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + duration);
    o.connect(g); g.connect(sfx); o.start(t); o.stop(t + duration + .025);
  }
  function door(opening = true) {
    if (!ctx || ctx.state !== 'running' || !enabled) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = noiseBuffer;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opening ? 520 : 760;
    const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.19, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .19);
    src.connect(f); f.connect(g); g.connect(sfx); src.start(t, Math.random() * .2); src.stop(t + .22);
    oneShot(opening ? 185 : 145, .12, .12, 'triangle', opening ? 105 : 82);
    setTimeout(() => oneShot(900, .035, .035, 'square', 500), 115);
  }
  function update({ driving = false, speed = 0, throttle = 0, night = false, dt = .016 } = {}) {
    if (!enabled || !ctx || ctx.state !== 'running' || !started) return;
    const t = ctx.currentTime, v = Math.abs(speed), load = driving ? clamp(.16 + v / 38 + Math.max(0, throttle) * .17, .12, .78) : 0;
    if (engineGain) {
      engineGain.gain.setTargetAtTime(load, t, .16);
      const rpm = 38 + v * 3.9 + (driving ? Math.max(0, throttle) * 19 : 0);
      engineA.frequency.setTargetAtTime(rpm, t, .12); engineB.frequency.setTargetAtTime(rpm * 2.01, t, .12);
      engineFilter.frequency.setTargetAtTime(260 + v * 28 + Math.max(0, throttle) * 500, t, .18);
      engineNoiseGain.gain.setTargetAtTime(driving ? .12 + v / 95 : .001, t, .2);
    }
    birdClock += dt;
    if (birdClock > birdWait) {
      birdClock = 0; birdWait = 7 + Math.random() * 12;
      if (!night || Math.random() > .35) {
        const f = 1900 + Math.random() * 900;
        chirp(t + .02, f, .12 + Math.random() * .12, .018);
        if (Math.random() > .45) chirp(t + .18, f * 1.12, .1, .014);
      }
    }
  }
  function setLevel(kind, value) {
    if (!(kind in levels)) return;
    levels[kind] = clamp(Number(value), 0, 1);
    const node = kind === 'master' ? master : kind === 'music' ? music : kind === 'ambience' ? ambience : sfx;
    if (node && ctx) node.gain.setTargetAtTime(levels[kind], ctx.currentTime, .04);
  }
  function setEnabled(value) {
    enabled = !!value;
    if (!enabled && master && ctx) master.gain.setTargetAtTime(0, ctx.currentTime, .04);
    else if (enabled && master && ctx) master.gain.setTargetAtTime(levels.master, ctx.currentTime, .04);
  }
  return { start, update, door, oneShot, setLevel, setEnabled, get levels() { return { ...levels }; } };
}

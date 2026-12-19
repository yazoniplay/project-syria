// GPU water spray for the Umayyad Square fountains.
//
// Every droplet follows a ballistic arc computed in the vertex shader from its launch position and
// velocity, so thousands of droplets cost nothing per frame on the CPU. A jet is a bundle of droplets
// launched from one nozzle with a small spread, which is what gives the tall, slightly feathered
// plumes of the real fountain (the central jet throws well over ten metres).
const GRAVITY = 9.81;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSpray(THREE, { fogColor, fogNear, fogFar }) {
  const rand = mulberry32(20481);
  const origin = [], velocity = [], phase = [], size = [], rate = [];

  // height: apex height in metres. count: droplets in the bundle. spread: launch half-angle in
  // radians. tilt/azimuth lean the whole jet. size: droplet diameter in metres.
  function addJet({ x, y = .2, z, height, count, spread = .03, tilt = 0, azimuth = 0, size: dropSize = .24 }) {
    const vy = Math.sqrt(2 * GRAVITY * height), flight = 2 * vy / GRAVITY;
    for (let i = 0; i < count; i++) {
      // Most droplets stay in a tight core; a minority spray wider, which feathers the plume.
      const wide = rand() < .28 ? 2.6 : 1;
      const a = (rand() + rand() + rand() - 1.5) * spread * wide * 1.6;
      const b = rand() * Math.PI * 2;
      const speed = vy * (.965 + rand() * .07);
      const lean = tilt + a;
      const horizontal = speed * Math.sin(lean), vertical = speed * Math.cos(lean);
      const dir = azimuth + b * (tilt ? .12 : 1);
      origin.push(x, y, z);
      velocity.push(Math.cos(dir) * horizontal, vertical, Math.sin(dir) * horizontal);
      phase.push(rand());
      size.push(dropSize * 1.4 * (.7 + rand() * .6));
      rate.push((1 / flight) * (.97 + rand() * .06));
    }
  }

  const uniforms = {
    uTime: { value: 0 },
    uScale: { value: 800 },
    uColor: { value: new THREE.Color(0xeaf6fb) },
    uOpacity: { value: .85 },
    uFogColor: { value: new THREE.Color(fogColor) },
    uFogNear: { value: fogNear },
    uFogFar: { value: fogFar },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float uTime, uScale;
      attribute vec3 aOrigin, aVelocity;
      attribute float aPhase, aSize, aRate;
      varying float vAlpha, vDepth;
      void main() {
        float flight = 2.0 * aVelocity.y / ${GRAVITY.toFixed(2)};
        float life = fract(uTime * aRate + aPhase);
        float t = life * flight;
        vec3 p = aOrigin + aVelocity * t;
        p.y -= 0.5 * ${GRAVITY.toFixed(2)} * t * t;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = max(1.0, aSize * uScale / -mv.z);
        vAlpha = smoothstep(0.0, 0.05, life) * (1.0 - smoothstep(0.86, 1.0, life));
        vDepth = -mv.z;
      }`,
    fragmentShader: `
      uniform vec3 uColor, uFogColor;
      uniform float uOpacity, uFogNear, uFogFar;
      varying float vAlpha, vDepth;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.12, d) * vAlpha * uOpacity;
        if (a < 0.01) discard;
        float fog = smoothstep(uFogNear, uFogFar, vDepth);
        gl_FragColor = vec4(mix(uColor, uFogColor, fog), a * (1.0 - fog * .6));
      }`,
  });

  let points = null;
  function build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(origin.length), 3));
    geo.setAttribute('aOrigin', new THREE.Float32BufferAttribute(origin, 3));
    geo.setAttribute('aVelocity', new THREE.Float32BufferAttribute(velocity, 3));
    geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    geo.setAttribute('aRate', new THREE.Float32BufferAttribute(rate, 1));
    points = new THREE.Points(geo, material);
    points.frustumCulled = false;
    points.renderOrder = 5;
    return points;
  }

  // At night the plumes are lit from below, so they read as bright and slightly warm.
  function setNight(enabled) {
    uniforms.uColor.value.set(enabled ? 0xfff0cf : 0xeaf6fb);
    uniforms.uOpacity.value = enabled ? .95 : .85;
    uniforms.uFogColor.value.set(enabled ? 0x111a28 : fogColor);
    material.blending = enabled ? THREE.AdditiveBlending : THREE.NormalBlending;
    material.needsUpdate = true;
  }

  // Droplet size is given in metres, so convert to pixels from the drawing-buffer height and field of view.
  function update(time, renderer, camera) {
    uniforms.uTime.value = time;
    uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  }

  return { addJet, build, setNight, update, get count() { return origin.length / 3; } };
}

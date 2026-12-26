// Adaptive post-processing: scene -> colour target -> [ambient occlusion] [bloom] -> grade -> FXAA -> screen.
// The scene target is flagged as an XR target so three still tone-maps and sRGB-encodes inside every material exactly as it does
// on screen. The passes therefore work on display-referred colour and every custom shader keeps its original look.
//
// Quality tiers (the game can step itself down when frames get slow):
//   0 off       straight to the screen, exactly as before
//   1 balanced  grade, tone map, FXAA (+ 4x MSAA on desktop)
//   2 high      + bloom on genuinely bright things (fountain spray, lamps, night windows)
//   3 ultra     + screen-space ambient occlusion from the depth buffer (contact shadows under cars, eaves, kerbs)
//
// The scene is rendered once. AO reads the depth texture of that same render, so nothing is drawn twice.

const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const AO_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDepth;
uniform vec2 uRes;
uniform float uNear, uFar, uProjY, uAspect, uRadius;
float linZ(float d){ float z = d * 2.0 - 1.0; return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear)); }
float lz(vec2 uv){ return linZ(texture2D(tDepth, uv).x); }
vec3 vpos(vec2 uv, float z){ vec2 n = uv * 2.0 - 1.0; return vec3(n.x * z * uAspect / uProjY, n.y * z / uProjY, -z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  float d0 = texture2D(tDepth, vUv).x;
  float z0 = linZ(d0);
  if (d0 >= 0.99999 || z0 > 140.0) { gl_FragColor = vec4(1.0); return; }
  vec2 px = 1.0 / uRes;
  vec3 P = vpos(vUv, z0);
  vec3 Pr = vpos(vUv + vec2(px.x, 0.0), lz(vUv + vec2(px.x, 0.0)));
  vec3 Pl = vpos(vUv - vec2(px.x, 0.0), lz(vUv - vec2(px.x, 0.0)));
  vec3 Pu = vpos(vUv + vec2(0.0, px.y), lz(vUv + vec2(0.0, px.y)));
  vec3 Pd = vpos(vUv - vec2(0.0, px.y), lz(vUv - vec2(0.0, px.y)));
  vec3 dx = abs(Pr.z - P.z) < abs(P.z - Pl.z) ? Pr - P : P - Pl;
  vec3 dy = abs(Pu.z - P.z) < abs(P.z - Pd.z) ? Pu - P : P - Pd;
  vec3 cr = cross(dx, dy);
  // thin silhouettes (poles, branches) give a meaningless normal from neighbour depths: skip occlusion there
  if (dot(cr, cr) < 1e-10 || max(abs(Pr.z - P.z), max(abs(Pl.z - P.z), max(abs(Pu.z - P.z), abs(Pd.z - P.z)))) > 0.35 * z0 + 0.6) { gl_FragColor = vec4(1.0); return; }
  vec3 N = normalize(cr);
  if (dot(N, P) > 0.0) N = -N;
  float rot = ign(gl_FragCoord.xy) * 6.2831853;
  float radiusPx = clamp(uRadius * uProjY * 0.5 * uRes.y / z0, 3.0, 64.0);
  float occ = 0.0;
  const int STEPS = 12;
  for (int i = 0; i < STEPS; i++) {
    float r = (float(i) + 0.5) / float(STEPS);
    float a = rot + float(i) * 2.399963;
    vec2 off = vec2(cos(a), sin(a)) * (r * r * 0.85 + 0.15) * radiusPx;
    vec2 uv2 = vUv + off * px;
    float z2 = lz(uv2);
    vec3 V = vpos(uv2, z2) - P;
    float len = length(V) + 1e-4;
    float horizon = max(dot(N, V) / len - 0.12, 0.0);
    float range = smoothstep(uRadius * 3.0, uRadius * 0.6, abs(z2 - z0));
    occ += horizon * range / (1.0 + len * len / (uRadius * uRadius));
  }
  float ao = 1.0 - clamp(occ / float(STEPS) * 2.6, 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(40.0, 140.0, z0));
  gl_FragColor = vec4(vec3(ao), 1.0);
}`;

const BRIGHT_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform vec2 uTexel;
uniform float uThreshold;
void main(){
  vec3 c = vec3(0.0);
  c += texture2D(tScene, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture2D(tScene, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  c += texture2D(tScene, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  c += texture2D(tScene, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  float k = max(l - uThreshold, 0.0);
  k = k * k / (k + 0.6);
  gl_FragColor = vec4(c * (k / max(l, 1e-4)), 1.0);
}`;

const BLUR_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uDir;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270;
  c += texture2D(tSrc, vUv + uDir * 1.3846153).rgb * 0.3162162;
  c += texture2D(tSrc, vUv - uDir * 1.3846153).rgb * 0.3162162;
  c += texture2D(tSrc, vUv + uDir * 3.2307692).rgb * 0.0702702;
  c += texture2D(tSrc, vUv - uDir * 3.2307692).rgb * 0.0702702;
  gl_FragColor = vec4(c, 1.0);
}`;

const COMPOSITE_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene, tAO, tBloom, tDepth;
uniform float uBloom, uAO, uVignette, uSaturation, uContrast;
uniform float uNear, uFar;
uniform vec2 uAOTexel;
uniform vec2 uGrain;
float linZ(float d){ float z = d * 2.0 - 1.0; return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec3 c = texture2D(tScene, vUv).rgb;
  #ifdef USE_AO
    // depth-aware 5-tap blur of the noisy occlusion term
    float z0 = linZ(texture2D(tDepth, vUv).x);
    float acc = texture2D(tAO, vUv).r, wsum = 1.0;
    vec2 o[4]; o[0] = vec2(1.5, 0.5); o[1] = vec2(-1.5, -0.5); o[2] = vec2(-0.5, 1.5); o[3] = vec2(0.5, -1.5);
    for (int i = 0; i < 4; i++) {
      vec2 uv2 = vUv + o[i] * uAOTexel * 1.6;
      float w = exp(-abs(linZ(texture2D(tDepth, uv2).x) - z0) * 2.5 / max(z0, 1.0) * 6.0);
      acc += texture2D(tAO, uv2).r * w; wsum += w;
    }
    c *= mix(1.0, acc / wsum, uAO);
  #endif
  #ifdef USE_BLOOM
    c += texture2D(tBloom, vUv).rgb * uBloom;
  #endif
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSaturation);
  vec2 q = vUv - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.25, 0.85, dot(q, q) * 2.0);
  c = (max(c, 0.0) - 0.5) * uContrast + 0.5;
  c = clamp(c, 0.0, 1.0);
  c += (hash(gl_FragCoord.xy + uGrain) - 0.5) / 255.0;   // dither, hides banding in the sky gradient
  gl_FragColor = vec4(c, 1.0);
}`;

const FXAA_FRAG = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform vec2 uRcp;
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
  vec3 nw = texture2D(tColor, vUv + vec2(-1.0, -1.0) * uRcp).rgb;
  vec3 ne = texture2D(tColor, vUv + vec2( 1.0, -1.0) * uRcp).rgb;
  vec3 sw = texture2D(tColor, vUv + vec2(-1.0,  1.0) * uRcp).rgb;
  vec3 se = texture2D(tColor, vUv + vec2( 1.0,  1.0) * uRcp).rgb;
  vec3 m  = texture2D(tColor, vUv).rgb;
  float lNW = luma(nw), lNE = luma(ne), lSW = luma(sw), lSE = luma(se), lM = luma(m);
  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));
  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
  float reduce = max((lNW + lNE + lSW + lSE) * 0.25 * 0.125, 1.0 / 128.0);
  float rcpMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + reduce);
  dir = clamp(dir * rcpMin, vec2(-8.0), vec2(8.0)) * uRcp;
  vec3 a = 0.5 * (texture2D(tColor, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tColor, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tColor, vUv + dir * -0.5).rgb + texture2D(tColor, vUv + dir * 0.5).rgb);
  float lB = luma(b);
  gl_FragColor = vec4((lB < lMin || lB > lMax) ? a : b, 1.0);
}`;

export function createPostFX(THREE, renderer, camera, { mobile = false, onChange = () => {} } = {}) {
  // One oversized triangle covering the screen; no external helper module needed.
  const quadGeo = new THREE.BufferGeometry();
  quadGeo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  quadGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quadMesh = new THREE.Mesh(quadGeo);
  quadMesh.frustumCulled = false;
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quadScene.add(quadMesh);
  const quad = { set material(m) { quadMesh.material = m; }, render(r) { r.render(quadScene, quadCam); } };
  const mat = (frag, uniforms, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false });
  const size = new THREE.Vector2();
  const half = THREE.HalfFloatType;

  const U = {
    ao: { tDepth: { value: null }, uRes: { value: new THREE.Vector2() }, uNear: { value: camera.near }, uFar: { value: camera.far }, uProjY: { value: 1 }, uAspect: { value: 1 }, uRadius: { value: 1.1 } },
    bright: { tScene: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.9 } },
    blur: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } },
    comp: { tScene: { value: null }, tAO: { value: null }, tBloom: { value: null }, tDepth: { value: null }, uBloom: { value: .5 }, uAO: { value: .85 },
      uVignette: { value: .22 }, uSaturation: { value: 1.07 }, uContrast: { value: 1.03 }, uNear: { value: camera.near }, uFar: { value: camera.far }, uAOTexel: { value: new THREE.Vector2() }, uGrain: { value: new THREE.Vector2() } },
    fxaa: { tColor: { value: null }, uRcp: { value: new THREE.Vector2() } },
  };
  const aoMat = mat(AO_FRAG, U.ao), brightMat = mat(BRIGHT_FRAG, U.bright), blurMat = mat(BLUR_FRAG, U.blur), fxaaMat = mat(FXAA_FRAG, U.fxaa);
  const compMats = {};
  const compFor = (ao, bloom) => {
    const k = (ao ? 'a' : '') + (bloom ? 'b' : '');
    return compMats[k] || (compMats[k] = mat(COMPOSITE_FRAG, U.comp, { ...(ao ? { USE_AO: '' } : {}), ...(bloom ? { USE_BLOOM: '' } : {}) }));
  };

  let tier = 0, targets = null, w = 0, h = 0;

  function dispose() { if (targets) for (const t of Object.values(targets)) t.dispose(); targets = null; }
  function build() {
    dispose();
    renderer.getDrawingBufferSize(size);
    w = Math.max(2, Math.floor(size.x)); h = Math.max(2, Math.floor(size.y));
    if (tier === 0) return;
    const ao = tier >= 3, bloom = tier >= 2;
    const scene = new THREE.WebGLRenderTarget(w, h, { type: half, colorSpace: THREE.SRGBColorSpace, samples: (!mobile && !ao) ? 4 : 0, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    scene.isXRRenderTarget = true;
    if (ao) { scene.depthTexture = new THREE.DepthTexture(w, h); scene.depthTexture.type = THREE.UnsignedIntType; }
    const ldr = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    targets = { scene, ldr };
    if (ao) targets.ao = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    if (bloom) {
      const bw = Math.ceil(w / 4), bh = Math.ceil(h / 4), o = { type: half, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
      targets.b1 = new THREE.WebGLRenderTarget(bw, bh, o); targets.b2 = new THREE.WebGLRenderTarget(bw, bh, o);
    }
  }

  function pass(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }

  function setTier(t) {
    t = Math.max(0, Math.min(3, t | 0));
    if (t === tier && (t === 0 || targets)) return;
    tier = t; build(); onChange(tier);
  }

  function resize() { if (tier) build(); }

  // draw(): renders the whole scene (sky + world) into whatever target is currently bound.
  function render(draw) {
    if (!tier || !targets) { draw(); return; }
    renderer.getDrawingBufferSize(size);
    if (Math.floor(size.x) !== w || Math.floor(size.y) !== h) build();

    const prevAuto = renderer.autoClear;
    renderer.setRenderTarget(targets.scene);
    draw();

    const ao = tier >= 3, bloom = tier >= 2;
    if (ao) {
      U.ao.tDepth.value = targets.scene.depthTexture;
      U.ao.uRes.value.set(targets.ao.width, targets.ao.height);
      U.ao.uNear.value = camera.near; U.ao.uFar.value = camera.far;
      U.ao.uProjY.value = camera.projectionMatrix.elements[5]; U.ao.uAspect.value = camera.aspect;
      pass(aoMat, targets.ao);
    }
    if (bloom) {
      U.bright.tScene.value = targets.scene.texture;
      U.bright.uTexel.value.set(1 / w, 1 / h);
      pass(brightMat, targets.b1);
      for (const step of [1.0, 2.2]) {
        U.blur.tSrc.value = targets.b1.texture; U.blur.uDir.value.set(step / targets.b1.width, 0); pass(blurMat, targets.b2);
        U.blur.tSrc.value = targets.b2.texture; U.blur.uDir.value.set(0, step / targets.b1.height); pass(blurMat, targets.b1);
      }
    }
    const c = U.comp;
    c.tScene.value = targets.scene.texture;
    c.tAO.value = ao ? targets.ao.texture : null; c.tDepth.value = ao ? targets.scene.depthTexture : null;
    c.tBloom.value = bloom ? targets.b1.texture : null;
    c.uNear.value = camera.near; c.uFar.value = camera.far;
    if (ao) c.uAOTexel.value.set(1 / targets.ao.width, 1 / targets.ao.height);
    c.uGrain.value.set(Math.random() * 100, Math.random() * 100);
    pass(compFor(ao, bloom), targets.ldr);

    U.fxaa.tColor.value = targets.ldr.texture; U.fxaa.uRcp.value.set(1 / w, 1 / h);
    pass(fxaaMat, null);
    renderer.autoClear = prevAuto;
  }

  // Bloom is stronger at night so lamps, windows and the fountain lights glow.
  function setNight(n) { U.comp.uBloom.value = n ? .8 : .3; U.bright.uThreshold.value = n ? .7 : .92; U.comp.uVignette.value = n ? .3 : .2; }

  return { setTier, resize, render, setNight, get tier() { return tier; }, dispose };
}

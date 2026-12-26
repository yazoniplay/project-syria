// Distant Damascus: hazy sky, desert floor, Mount Qasioun and the surrounding city belt.
//
// Everything here sits beyond the mapped OpenStreetMap tile. It renders in its own pass with a
// far camera, then the depth buffer is cleared and the detailed scene is drawn over it. That keeps
// the near plane tight for roads and facades while mountains kilometres away still render.
//
// The mountain and the city belt are procedural. Qasioun's position, crest height and shape are
// modelled on the real mountain (summit about 4.5 km north-north-east of Umayyad Square, roughly
// 450 m above the city), but the heightfield is not survey data. The city belt is generic
// mid-rise blocks, not mapped buildings.
import * as THREE from 'three';

export const HAZE = { day: 0xd8cfbd, night: 0x111a28 };
// Exponential atmospheric depth fog keeps distant terrain readable instead of washing it out
// with a hard linear fade. Density is deliberately low for the long Damascus sightlines.
export const FOG_DENSITY = 0.000018;
// Kept for the fountain spray shader, which uses its own linear depth fade.
export const FOG_NEAR = 550;
export const FOG_FAR = 18000;

const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function hash2(i, j, seed = 0) {
  let n = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function valueNoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed), c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, octaves, seed) {
  let amp = .5, freq = 1, sum = 0, total = 0;
  for (let i = 0; i < octaves; i++) { sum += amp * valueNoise(x * freq, y * freq, seed + i); total += amp; freq *= 2.02; amp *= .5; }
  return sum / total;
}
function ridged(x, y, octaves, seed) {
  let amp = .5, freq = 1, sum = 0, total = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(x * freq, y * freq, seed + i) * 2 - 1);
    sum += amp * n * n; total += amp; freq *= 2.03; amp *= .5;
  }
  return sum / total;
}

// ---- Sky ---------------------------------------------------------------------------------------
function makeSkyTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d');
  // Equirectangular: the horizon is the middle row. Damascus daylight is dusty, so the sky
  // washes out to a warm pale haze at the horizon instead of staying blue all the way down.
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#3a72a6');
  g.addColorStop(.2, '#5b90bb');
  g.addColorStop(.36, '#9fc0d3');
  g.addColorStop(.455, '#d6d6cc');
  g.addColorStop(.5, '#e3dac8');
  g.addColorStop(.53, '#d6cab5');
  g.addColorStop(1, '#b9ab93');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

// ---- Mount Qasioun -----------------------------------------------------------------------------
// Local axes follow the main scene: x is east, z is south, so north distance u = -z.
// Qasioun lies north and slightly east of Umayyad Square and rises about 450 m above the city.
const MOUNTAIN = { xMin: -7000, xMax: 8000, zNear: -1800, zFar: -10000, cols: 420, rows: 220 };

function qasiounHeight(east, north) {
  const crestNorth = 3950 + Math.sin(east * .00042 + .6) * 420 + east * .045;
  const crestHeight = 230 + 250 * Math.exp(-Math.pow((east - 1500) / 2700, 2));
  const foot = 2300;
  const t = (north - foot) / (crestNorth - foot);
  let h;
  if (t <= 0) return 0;
  if (t < 1) { const s = t * t * (3 - 2 * t); h = crestHeight * (s * .62 + t * .38); }
  else { const k = clamp01((north - crestNorth) / 3600); h = crestHeight * (1 - .34 * k * k * (3 - 2 * k)); }
  const gullies = ridged(east * .0012 + 11.3, north * .0019 + 4.7, 4, 7);
  const lumps = fbm(east * .00075 + 2.1, north * .00075 + 9.2, 4, 3);
  const detail = fbm(east * .0042, north * .0042, 3, 5);
  h = h * (.7 + .34 * gullies + .22 * (lumps - .5)) + (h > 30 ? 22 * (detail - .5) : 0);
  // Taper to nothing at the mesh edges so it never shows a cliff in the desert.
  const edge = smooth(0, 1800, east - MOUNTAIN.xMin) * smooth(0, 1800, MOUNTAIN.xMax - east) * smooth(0, 1500, -MOUNTAIN.zFar - north);
  // Real relief is about 450 m. A wide-angle camera flattens distant relief, so lift it a quarter
  // to match how the mountain looks to the eye from the square.
  return Math.max(0, h) * edge * 1.25;
}

const GROUND_COLOR = new THREE.Color().setRGB(.58, .57, .45);

function buildMountain() {
  const { xMin, xMax, zNear, zFar, cols, rows } = MOUNTAIN;
  const verts = (cols + 1) * (rows + 1);
  const pos = new Float32Array(verts * 3), col = new Float32Array(verts * 3), heights = new Float32Array(verts);
  const soil = new THREE.Color(0xb7a47f), rock = new THREE.Color(0xd2c19b), gully = new THREE.Color(0x8d7b5d), scrub = new THREE.Color(0x9b9772);
  const tmp = new THREE.Color();
  for (let j = 0; j <= rows; j++) {
    const z = zNear + (zFar - zNear) * j / rows;
    for (let i = 0; i <= cols; i++) {
      const x = xMin + (xMax - xMin) * i / cols, k = j * (cols + 1) + i;
      const h = qasiounHeight(x, -z);
      heights[k] = h; pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    }
  }
  const dx = (xMax - xMin) / cols, dz = (zFar - zNear) / rows;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const k = j * (cols + 1) + i;
      const h = heights[k];
      const hl = heights[j * (cols + 1) + Math.max(0, i - 1)], hr = heights[j * (cols + 1) + Math.min(cols, i + 1)];
      const hn = heights[Math.max(0, j - 1) * (cols + 1) + i], hf = heights[Math.min(rows, j + 1) * (cols + 1) + i];
      const slope = Math.hypot((hr - hl) / (2 * dx), (hf - hn) / (2 * Math.abs(dz)));
      const x = pos[k * 3], z = pos[k * 3 + 2];
      const grain = fbm(x * .006, z * .006, 3, 21), streak = ridged(x * .0035 + 5, z * .0055 + 1, 3, 31);
      tmp.copy(soil).lerp(rock, smooth(.35, .8, grain));
      tmp.lerp(gully, smooth(.55, .9, streak) * .75);
      tmp.lerp(rock, smooth(.35, .8, slope) * .35);
      tmp.lerp(scrub, (1 - smooth(20, 140, h)) * .4);
      tmp.lerp(GROUND_COLOR, 1 - smooth(0, 40, h));
      col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
    }
  }
  const index = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    index.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

// ---- City belt ---------------------------------------------------------------------------------
// The mapped tile is about 1.4 km across. Beyond it the city keeps going in every direction, so
// fill the ring out to roughly 3 km with generic mid-rise blocks on a rotated street grid.
function makeFacadeMaps() {
  const size = 128, cell = 64;
  const color = document.createElement('canvas'), glow = document.createElement('canvas');
  color.width = color.height = glow.width = glow.height = size;
  const c = color.getContext('2d'), g = glow.getContext('2d');
  c.fillStyle = '#f1ede3'; c.fillRect(0, 0, size, size);
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  for (let cy = 0; cy < 2; cy++) for (let cx = 0; cx < 2; cx++) {
    const ox = cx * cell, oy = cy * cell;
    c.fillStyle = 'rgba(70,58,44,.16)'; c.fillRect(ox, oy + cell - 4, cell, 4);          // slab edge
    c.fillStyle = '#d9d2c2'; c.fillRect(ox + 13, oy + 12, 38, 34);                      // reveal
    c.fillStyle = '#3f525b'; c.fillRect(ox + 16, oy + 15, 32, 28);                      // glass
    c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(ox + 16, oy + 15, 32, 5);
    if (hash2(cx, cy, 9) > .35) {                                                         // balcony slab
      c.fillStyle = '#9b9283'; c.fillRect(ox + 8, oy + 46, 48, 5);
    }
    if (hash2(cx, cy, 4) > .3) { g.fillStyle = hash2(cx, cy, 2) > .5 ? '#ffc477' : '#ffe2a8'; g.fillRect(ox + 16, oy + 15, 32, 28); }
  }
  const map = new THREE.CanvasTexture(color), emissive = new THREE.CanvasTexture(glow);
  for (const t of [map, emissive]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 2; }
  map.colorSpace = THREE.SRGBColorSpace; emissive.colorSpace = THREE.SRGBColorSpace;
  return { map, emissive };
}

function buildCityBelt() {
  const group = new THREE.Group();
  const { map, emissive } = makeFacadeMaps();
  const wall = new THREE.MeshLambertMaterial({ map, emissiveMap: emissive, emissive: 0xffffff, emissiveIntensity: 0 });
  const roof = new THREE.MeshLambertMaterial({ color: 0x9a948a });
  const materials = [wall, wall, roof, roof, wall, wall];
  const classes = [3, 5, 6, 7, 9, 12];
  const cell = 42, rot = .31, cos = Math.cos(rot), sin = Math.sin(rot);
  const placements = classes.map(() => []);
  const palette = ['#e4dccb', '#d6c9b0', '#ebe6da', '#c9bda6', '#d9ccb2', '#efece4', '#cbbfaa', '#bdb19b'].map(h => new THREE.Color(h));
  const half = Math.ceil(3200 / cell);
  for (let gi = -half; gi <= half; gi++) for (let gj = -half; gj <= half; gj++) {
    // Streets every 4 to 6 blocks, varying by district, so the grid does not read as a lattice.
    const spanI = 4 + Math.floor(hash2(Math.floor(gi / 12), Math.floor(gj / 12), 11) * 3), spanJ = 4 + Math.floor(hash2(Math.floor(gi / 12), Math.floor(gj / 12), 12) * 3);
    if (((gi % spanI) + spanI) % spanI === 0 || ((gj % spanJ) + spanJ) % spanJ === 0) continue;
    const gx = gi * cell + (hash2(gi, gj, 1) - .5) * 12, gz = gj * cell + (hash2(gi, gj, 2) - .5) * 12;
    const x = gx * cos - gz * sin, z = gx * sin + gz * cos;
    // Keep clear of the mapped tile and of the foothills that Qasioun grows from.
    if (x > -650 && x < 820 && z > -565 && z < 710) continue;
    if (-z > 2250 || Math.hypot(x, z) > 3200) continue;
    if (hash2(gi, gj, 3) < .2) continue;                             // parks and empty plots
    const r = hash2(gi, gj, 4);
    const cls = r < .12 ? 0 : r < .36 ? 1 : r < .62 ? 2 : r < .82 ? 3 : r < .95 ? 4 : 5;
    placements[cls].push({ x, z, w: 17 + hash2(gi, gj, 5) * 11, d: 17 + hash2(gi, gj, 6) * 12, color: palette[Math.floor(hash2(gi, gj, 7) * palette.length)] });
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
  classes.forEach((floors, c) => {
    const list = placements[c];
    if (!list.length) return;
    const height = floors * 3.1;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    // Box faces map 0..1, so scale the UVs to give each class its own storey and bay count.
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * floors / 2);
    const mesh = new THREE.InstancedMesh(geo, materials, list.length);
    list.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, height / 2, p.z), q, new THREE.Vector3(p.w, height, p.d));
      mesh.setMatrixAt(i, m); mesh.setColorAt(i, p.color);
    });
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  });
  group.userData.wall = wall;
  return group;
}

// ---- Clouds, sun glow and stars ------------------------------------------------------------------
// One shader on a camera-centred dome: two cloud layers projected onto planes (scattered cumulus
// with sun-side lighting, and thin high cirrus), a sun halo, and stars at night. The dome sits
// beyond Qasioun and the city belt, so mountains and buildings cover it naturally.
const SKY_VERT = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const SKY_FRAG = `
  precision highp float;
  varying vec3 vDir;
  uniform float uTime, uNight, uCover;
  uniform vec3 uSun;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.1, 9.3); a *= 0.5; }
    return v;
  }
  float cumulus(vec2 p) {
    vec2 w = vec2(fbm(p * 0.7 + 3.1), fbm(p * 0.7 + 8.7)) - 0.5;
    float n = fbm(p + w * 1.2);
    return smoothstep(uCover, uCover + 0.17, n);
  }
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 rgb = vec3(0.0);
    float a = 0.0;
    float day = 1.0 - uNight;

    // Soft warm atmospheric scattering near the Damascus horizon.
    // Kept inside the existing sky shader: no extra render pass or full-screen effect.
    float horizonBand = exp(-max(h, 0.0) * 13.0) * step(0.0, h);
    vec3 warmHaze = vec3(0.92, 0.66, 0.42);
    vec3 coolHaze = vec3(0.42, 0.57, 0.70);
    rgb += mix(warmHaze, coolHaze, smoothstep(-0.15, 0.55, d.y)) * horizonBand * day * 0.19;

    if (h > 0.0) {
      // Cumulus layer: perspective-projected onto a plane, drifting slowly with the wind.
      vec2 p = d.xz / (h + 0.09) * 0.8 + vec2(uTime * 0.012, uTime * 0.004);
      float dens = cumulus(p);
      vec2 toSun = normalize(uSun.xz + 1e-4) * 0.09;
      float lit = clamp(1.0 - (cumulus(p + toSun) - dens) * 2.2, 0.0, 1.0);
      float thick = smoothstep(0.0, 1.0, dens);
      vec3 shadow = mix(vec3(0.52, 0.57, 0.67), vec3(0.62, 0.64, 0.68), 1.0 - thick);
      vec3 bright = vec3(1.0, 0.985, 0.95);
      vec3 col = mix(shadow, bright, lit * 0.85 + 0.15 * (1.0 - thick));
      // Gentle warm sunlight on cloud tops, with restrained contrast for a natural sky.
      col = mix(col, col * vec3(1.08, 1.015, 0.94), smoothstep(0.0, 0.65, dot(d, uSun)) * day * 0.34);
      // Silver lining where the cloud is thin and faces the sun.
      col += vec3(1.0, 0.92, 0.78) * pow(max(dot(d, uSun), 0.0), 6.0) * (1.0 - thick) * 0.35;
      float fade = smoothstep(0.0, 0.1, h);
      float ca = dens * fade;
      // Night: dim, blue-grey clouds.
      col = mix(col, col * vec3(0.10, 0.13, 0.20) + vec3(0.02, 0.03, 0.05), uNight);
      rgb += col * ca;
      a += ca * mix(0.96, 0.8, uNight);

      // Cirrus: thin streaks stretched along the wind.
      vec2 q = d.xz / (h + 0.32) * vec2(0.5, 1.9) + vec2(uTime * 0.006, 0.0);
      float ci = smoothstep(0.50, 0.86, fbm(q * 1.3 + 40.0)) * 0.38 * smoothstep(0.04, 0.35, h);
      vec3 cc = mix(vec3(0.97, 0.97, 0.98), vec3(0.08, 0.11, 0.18), uNight);
      rgb = rgb * (1.0 - ci) + cc * ci;
      a = a + ci * (1.0 - a);
    }

    // Sun halo and disc (day only), added on top of whatever is behind.
    float sd = max(dot(d, uSun), 0.0);
    vec3 glow = (vec3(1.0, 0.86, 0.62) * pow(sd, 14.0) * 0.55 + vec3(1.0, 0.95, 0.85) * pow(sd, 400.0) * 3.0
              + vec3(1.0, 0.8, 0.55) * pow(sd, 3.0) * 0.12) * day;
    rgb += glow * (1.0 - a * 0.85);
    // A broad, low-intensity aureole gives the sun a more convincing atmospheric presence.
    rgb += vec3(1.0, 0.72, 0.46) * pow(sd, 2.2) * 0.075 * day * (1.0 - a);

    // Stars: sparse hashed points with a little twinkle-free variation in brightness.
    if (uNight > 0.01 && h > 0.0) {
      vec2 sp = vec2(atan(d.z, d.x) * 90.0, asin(clamp(h, 0.0, 1.0)) * 90.0);
      vec2 cell = floor(sp), f = fract(sp) - 0.5;
      float r = hash(cell);
      float star = step(0.985, r) * smoothstep(0.32, 0.0, length(f + (vec2(hash(cell + 7.0), hash(cell + 13.0)) - 0.5) * 0.5));
      rgb += vec3(0.85, 0.9, 1.0) * star * (0.4 + 0.6 * hash(cell + 3.0)) * uNight * smoothstep(0.02, 0.25, h) * (1.0 - a);
    }
    gl_FragColor = vec4(rgb, clamp(a, 0.0, 1.0));
  }`;

function buildSkyDome(sunPosition) {
  const uniforms = {
    uTime: { value: 0 }, uNight: { value: 0 }, uCover: { value: 0.36 },
    uSun: { value: new THREE.Vector3().copy(sunPosition).normalize() }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
    side: THREE.BackSide, transparent: true, depthWrite: false, premultipliedAlpha: true, fog: false
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(30000, 48, 24), mat);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return { mesh, uniforms };
}

// ---- Public API ---------------------------------------------------------------------------------
export function createHorizon({ sunPosition }) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 1, 30, 40000);
  const sky = makeSkyTexture();
  scene.background = sky;
  scene.fog = new THREE.FogExp2(HAZE.day, FOG_DENSITY);

  const hemi = new THREE.HemisphereLight(0xe0edfa, 0x8a7d68, 1.5);
  const sun = new THREE.DirectionalLight(0xffe6c6, 2.3);
  sun.position.copy(sunPosition);
  scene.add(hemi, sun);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(90000, 90000).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: GROUND_COLOR })
  );
  floor.position.y = -1.5;
  scene.add(floor);
  const mountain = buildMountain();
  const city = buildCityBelt();
  scene.add(mountain, city);
  const skyDome = buildSkyDome(sunPosition);
  scene.add(skyDome.mesh);

  const night = { sky: new THREE.Color(0x0e1726), hemi: .5, sun: .18 };
  function setNight(enabled) {
    scene.background = enabled ? night.sky : sky;
    scene.fog.color.setHex(enabled ? HAZE.night : HAZE.day);
    hemi.intensity = enabled ? night.hemi : 1.5;
    sun.intensity = enabled ? night.sun : 2.3;
    city.userData.wall.emissiveIntensity = enabled ? .9 : 0;
    skyDome.uniforms.uNight.value = enabled ? 1 : 0;
  }

  function render(renderer, mainScene, mainCamera) {
    if (camera.fov !== mainCamera.fov || camera.aspect !== mainCamera.aspect) {
      camera.fov = mainCamera.fov; camera.aspect = mainCamera.aspect; camera.updateProjectionMatrix();
    }
    camera.position.copy(mainCamera.position);
    camera.quaternion.copy(mainCamera.quaternion);
    skyDome.mesh.position.copy(mainCamera.position);
    skyDome.uniforms.uTime.value = performance.now() / 1000;
    renderer.autoClear = false;
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(mainScene, mainCamera);
  }

  return { scene, camera, setNight, render };
}

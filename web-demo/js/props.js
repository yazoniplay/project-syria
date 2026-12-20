// Landmark props: the Syrian flag on a tall pole, and an LED advertising screen.

// Syrian flag (green / white / black with three red stars), 3:2.
function flagTexture(THREE) {
  const W = 960, H = 640, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#0a7a3c'; g.fillRect(0, 0, W, H / 3);
  g.fillStyle = '#f5f4ef'; g.fillRect(0, H / 3, W, H / 3);
  g.fillStyle = '#121212'; g.fillRect(0, 2 * H / 3, W, H / 3 + 1);
  g.fillStyle = '#c8102e';
  const star = (cx, cy, R) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * .4 : R;
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    g.closePath(); g.fill();
  };
  for (const k of [-1, 0, 1]) star(W / 2 + k * W * .2, H / 2, H * .1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createFlag(THREE, scene, { x, y, z, poleHeight = 30, width = 9, windYaw = 0.5 }) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const metal = new THREE.MeshStandardMaterial({ color: 0xdadcdc, roughness: .35, metalness: .7 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.09 + poleHeight * .0025, .12 + poleHeight * .0045, poleHeight, 12), metal);
  pole.position.y = poleHeight / 2;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.5 + poleHeight * .012, .7 + poleHeight * .016, .5, 16), new THREE.MeshStandardMaterial({ color: 0x8c8b86, roughness: .9 }));
  base.position.y = .25;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.2 + poleHeight * .004, 12, 10), new THREE.MeshStandardMaterial({ color: 0xd5b04a, roughness: .3, metalness: .8 }));
  ball.position.y = poleHeight + .2;
  group.add(pole, base, ball);

  const height = width * 2 / 3;
  const uTime = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ map: flagTexture(THREE), side: THREE.DoubleSide, roughness: .85 });
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = uTime;
    shader.uniforms.uW = { value: width };
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float uTime;uniform float uW;\nfloat flagWave(vec3 p){float k=clamp(p.x/uW,0.,1.);return sin(p.x*.9-uTime*3.1+p.y*.35)*.55*k+sin(p.x*2.1-uTime*4.3)*.12*k;}\nvoid main() {')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
{float e=.05;float dz=(flagWave(position+vec3(e,0.,0.))-flagWave(position-vec3(e,0.,0.)))/(2.*e);objectNormal=normalize(vec3(-dz,0.,1.));}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float kk=clamp(position.x/uW,0.,1.);
transformed.z+=flagWave(position);
transformed.y-=kk*kk*.25+sin(position.x*.9-uTime*3.1)*.05*kk;
transformed.x-=kk*.35;`);
  };
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(width, height, 40, 22), mat);
  cloth.geometry.translate(width / 2 + .12, 0, 0);
  const top = poleHeight - height / 2 - .6;
  cloth.position.set(0, top, 0);
  cloth.frustumCulled = false;
  const flagRoot = new THREE.Group();
  flagRoot.rotation.y = windYaw;
  flagRoot.add(cloth);
  group.add(flagRoot);
  scene.add(group);
  return { group, update(t) { uTime.value = t; } };
}

// ---- LED advertising screen
const ADS = [
  { a: '#0b3d91', b: '#1e88e5', brand: 'SAMA TELECOM', line: 'Coverage you can feel', ar: 'تغطية تشعر بها', accent: '#ffd23f' },
  { a: '#7a0f1c', b: '#e53935', brand: 'BARADA', line: 'Fresh spring water', ar: 'مياه بردى الطازجة', accent: '#ffffff' },
  { a: '#0e5a3a', b: '#43a047', brand: 'QASIOUN BANK', line: 'Banking, made simple', ar: 'الخدمات المصرفية ببساطة', accent: '#f3d16b' },
  { a: '#4a2a82', b: '#8e5bd6', brand: 'YASMINE', line: 'Taste of home', ar: 'طعم البيت', accent: '#ffe08a' }
];

function paintAd(g, ad, W, H, t) {
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, ad.a); grad.addColorStop(1, ad.b);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // soft light bloom that drifts across the screen
  const bx = (t * .12 % 1.4 - .2) * W;
  const bloom = g.createRadialGradient(bx, H * .3, 0, bx, H * .3, H * .9);
  bloom.addColorStop(0, 'rgba(255,255,255,.28)'); bloom.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = bloom; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.1)';
  g.beginPath(); g.arc(W * .84, H * .5, H * .62, 0, Math.PI * 2); g.fill();
  g.fillStyle = ad.accent;
  g.beginPath(); g.arc(W * .84, H * .5, H * .36, 0, Math.PI * 2); g.fill();
  g.fillStyle = ad.a;
  g.beginPath(); g.arc(W * .84, H * .5, H * .26, 0, Math.PI * 2); g.fill();
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = '#fff';
  g.font = '800 ' + Math.round(H * .2) + 'px "Helvetica Neue", Arial, sans-serif';
  g.fillText(ad.brand, W * .05, H * .3);
  g.font = '500 ' + Math.round(H * .11) + 'px "Helvetica Neue", Arial, sans-serif';
  g.fillStyle = 'rgba(255,255,255,.92)';
  g.fillText(ad.line, W * .05, H * .52);
  g.textAlign = 'left'; g.direction = 'rtl';
  g.font = '600 ' + Math.round(H * .13) + 'px "Segoe UI", Tahoma, Arial, sans-serif';
  g.fillStyle = ad.accent;
  g.fillText(ad.ar, W * .05 + g.measureText(ad.ar).width * 0, H * .73);
  g.direction = 'ltr';
  g.fillStyle = 'rgba(255,255,255,.7)';
  g.font = '500 ' + Math.round(H * .06) + 'px Arial, sans-serif';
  g.fillText('www.example.sy', W * .05, H * .9);
}

export function createBillboard(THREE, scene, { x, z, faceX, faceZ, groundY = -.12, screenW = 18, screenH = 9, postHeight = 8 }) {
  const group = new THREE.Group();
  group.position.set(x, groundY, z);
  group.rotation.y = Math.atan2(faceX - x, faceZ - z);
  const steel = new THREE.MeshStandardMaterial({ color: 0x4b4f54, roughness: .6, metalness: .6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .7, metalness: .3 });

  const W = 1024, H = 512, canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });

  const cy = postHeight + screenH / 2;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(screenW + .8, screenH + .8, .6), dark);
  frame.position.set(0, cy, 0);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), screenMat);
  screen.position.set(0, cy, .31);
  const back = new THREE.Mesh(new THREE.BoxGeometry(screenW + .8, screenH + .8, .1), steel);
  back.position.set(0, cy, -.35);
  group.add(frame, screen, back);
  for (const px of [-screenW * .3, screenW * .3]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.32, .4, postHeight + 1, 10), steel);
    post.position.set(px, (postHeight + 1) / 2, -.1);
    group.add(post);
  }
  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(screenW + .8, .14, 1.0), steel);
  catwalk.position.set(0, postHeight - .1, .75);
  group.add(catwalk);
  for (let i = 0; i < 5; i++) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.5, .2, .35), dark);
    lamp.position.set(-screenW * .4 + i * screenW * .2, cy + screenH / 2 + .75, .55);
    group.add(lamp);
  }
  scene.add(group);

  const AD_SECONDS = 6;
  let shown = -1, lastPaint = -1;
  return {
    group,
    update(t) {
      const idx = Math.floor(t / AD_SECONDS) % ADS.length;
      // repaint at ~10 fps: enough for the drifting highlight, cheap on phones
      const stamp = Math.floor(t * 10);
      if (idx === shown && stamp === lastPaint) return;
      shown = idx; lastPaint = stamp;
      paintAd(g, ADS[idx], W, H, t);
      tex.needsUpdate = true;
    }
  };
}

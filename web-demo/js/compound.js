// Hand-modelled sites north of the circle, built from satellite photos:
//  - the cultural compound (cross-shaped pool, amphitheatre, tennis courts, white-roofed wings)
//  - the half-disc park with its two lawns, and the promenade behind it
//  - the concrete water channel that wraps the park and the compound
//  - the large curved building north-east of the park
// Placement is estimated from the photos and the circle's position, so it is approximate.
//
// Local frame inside each group: x = east, z = south (so "north" in the photos is -z).

const rr = (a, b, r) => a + (b - a) * r;

function canvasTex(THREE, w, h, draw, { repeat, srgb = true, aniso = 4 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}

export function createSites(THREE, scene, { groundY = 0 } = {}) {
  const lcg = (() => { let s = 7117; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  const M = (color, rough = .85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
  const stone = M(0xd8d1c1, .86), paleStone = M(0xe6e0d2, .8), roofConc = M(0xc9c5bb, .95), roofWhite = M(0xf1f0eb, .9);
  const dark = M(0x2d2f31, .8), terracotta = M(0xb2572f, .9), glassGreen = M(0x4f8d86, .2, { metalness: .3 });
  const asphalt = M(0x3b3d40, .95);
  const waterMat = M(0x1f6a68, .15, { metalness: .15 });
  const poolMat = M(0x2fb6a3, .12, { metalness: .1 });

  const paving = canvasTex(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = '#cfc8b8'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${90 + lcg() * 50},${85 + lcg() * 45},${70 + lcg() * 40},.07)`; g.fillRect(lcg() * w, lcg() * h, 2 + lcg() * 5, 2 + lcg() * 5); }
    g.strokeStyle = 'rgba(90,82,68,.35)'; g.lineWidth = 1;
    for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, h); g.moveTo(0, i * 32); g.lineTo(w, i * 32); g.stroke(); }
  }, { repeat: [1, 1] });
  paving.wrapS = paving.wrapT = THREE.RepeatWrapping;

  const lawn = (base, seed) => canvasTex(THREE, 256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const t = lcg(); g.fillStyle = `rgba(${95 + t * 70},${105 + t * 60},${45 + t * 30},.16)`; g.fillRect(lcg() * w, lcg() * h, 1 + lcg() * 2, 2 + lcg() * 4); }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(150,130,80,.12)'; g.beginPath(); g.ellipse(lcg() * w, lcg() * h, 8 + lcg() * 20, 5 + lcg() * 12, lcg() * 3, 0, 7); g.fill(); }
  }, { repeat: [10, 10] });

  const all = [];
  const add = (parent, mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh; };
  const box = (parent, w, h, d, x, y, z, mat, ry = 0) => {
    const m = add(parent, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
    m.position.set(x, y + h / 2, z); m.rotation.y = ry; return m;
  };
  const flat = (parent, geo, mat, y) => { geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, mat); m.position.y = y; m.receiveShadow = true; parent.add(m); return m; };

  // wall texture with a grid of windows; `arched` for the stone cultural building
  const facade = (cols, rows, { arched = false, wall = '#d9d2c2', glass = '#1f3a46', band = false } = {}) => {
    const t = canvasTex(THREE, 64 * cols, 64 * rows, (g, w, h) => {
      g.fillStyle = wall; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(80,70,55,${.03 + lcg() * .04})`; g.fillRect(lcg() * w, lcg() * h, 2, 2 + lcg() * 6); }
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = c * 64 + 18, y = r * 64 + 12, ww = 28, hh = 40;
        g.fillStyle = 'rgba(70,62,50,.35)'; g.fillRect(x - 3, y - 3, ww + 6, hh + 6);
        g.fillStyle = glass;
        if (arched) { g.beginPath(); g.moveTo(x, y + hh); g.lineTo(x, y + 12); g.quadraticCurveTo(x + ww / 2, y - 6, x + ww, y + 12); g.lineTo(x + ww, y + hh); g.fill(); }
        else g.fillRect(x, y, ww, hh);
        g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x + 3, y + 16, 5, hh - 18);
      }
      if (band) { g.fillStyle = 'rgba(70,62,50,.28)'; for (let r = 1; r < rows; r++) g.fillRect(0, r * 64 - 2, w, 3); }
    });
    return M(0xffffff, .88, { map: t });
  };
  const building = (parent, w, h, d, x, z, side, roof, ry = 0, y0 = 0) => {
    const mats = [side, side, roof, roof, side, side];
    const m = add(parent, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats));
    m.position.set(x, y0 + h / 2, z); m.rotation.y = ry;
    // parapet lip
    const lip = add(parent, new THREE.Mesh(new THREE.BoxGeometry(w + .5, .5, d + .5), roofConc));
    lip.position.set(x, y0 + h + .25, z); lip.rotation.y = ry;
    return m;
  };

  // =========================================================== compound
  const compound = new THREE.Group();
  {
    const g = compound;
    // plaza
    const plaza = flat(g, new THREE.PlaneGeometry(100, 66), M(0xffffff, .95, { map: paving }), .06);
    paving.repeat.set(12, 8);
    plaza.position.x = 5; plaza.position.z = -2;
    // cross pool
    const cross = new THREE.Shape();
    const a = 8, b = 5.5, L = 15, S = 13;
    const pts = [[-a, -S], [a, -S], [a, -b], [L, -b], [L, b], [a, b], [a, S], [-a, S], [-a, b], [-L, b], [-L, -b], [-a, -b]];
    pts.forEach(([x, y], i) => i ? cross.lineTo(x, y) : cross.moveTo(x, y)); cross.closePath();
    const coping = flat(g, new THREE.ShapeGeometry(cross), stone, .16); coping.scale.set(1.12, 1.12, 1.12);
    flat(g, new THREE.ShapeGeometry(cross), poolMat, .26);
    // small square pool
    box(g, 8, .25, 8, -27, 0, 5, stone); flat(g, new THREE.PlaneGeometry(6.6, 6.6), poolMat, .3).position.set(-27, .32, 5);
    // amphitheatre: stacked half-rings opening south, rising to the north
    const amph = new THREE.Group(); amph.position.set(-3, 0, -43); g.add(amph);
    for (let i = 0; i < 8; i++) {
      const r0 = 6 + i * 1.15, r1 = r0 + 1.15, s = new THREE.Shape();
      s.absarc(0, 0, r1, Math.PI, 0, true); s.absarc(0, 0, r0, 0, Math.PI, false);
      const geo = new THREE.ExtrudeGeometry(s, { depth: .3 + i * .22, bevelEnabled: false, curveSegments: 20 });
      geo.rotateX(-Math.PI / 2);
      add(amph, new THREE.Mesh(geo, i % 2 ? stone : paleStone));
    }
    flat(amph, new THREE.CircleGeometry(5.8, 24, Math.PI, Math.PI), stone, .1);
    // main cultural building: arched stone wings around a tower block
    const archSide = facade(8, 3, { arched: true });
    building(g, 28, 17, 17, -3, -80, facade(7, 4, { arched: true }), roofConc, 0, 0);            // central block
    box(g, 12, 7, 5, -3, 17.5, -72, paleStone);                                                  // roof-top feature
    building(g, 15, 11, 60, -37, -70, facade(2, 3, { arched: true }), roofConc);                  // west wing
    building(g, 20, 10, 50, 28, -86, facade(3, 3, { arched: true }), roofConc);                   // east wing
    building(g, 10, 7, 24, 40, -60, archSide, roofConc);
    box(g, 4, 6, 12, 40, 7, -60, glassGreen);                                                      // glazed roof strip
    // watch-towers at the stage ends
    for (const x of [-21, 15]) box(g, 3.2, 8, 3.2, x, 0, -36, paleStone);
    // tennis courts
    const court = canvasTex(THREE, 512, 256, (c, w, h) => {
      c.fillStyle = '#3f8c58'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#2b5fb4'; c.fillRect(54, 36, w - 108, h - 72);
      c.strokeStyle = '#f3f3ee'; c.lineWidth = 3;
      c.strokeRect(54, 36, w - 108, h - 72); c.strokeRect(54, 62, w - 108, h - 124);
      c.beginPath(); c.moveTo(w / 2, 36); c.lineTo(w / 2, h - 36); c.moveTo(154, 62); c.lineTo(154, h - 62); c.moveTo(w - 154, 62); c.lineTo(w - 154, h - 62); c.moveTo(154, h / 2); c.lineTo(w - 154, h / 2); c.stroke();
    });
    const courtMat = M(0xffffff, .9, { map: court });
    for (const [z, x] of [[-42, 80], [-15, 80], [6, 80]]) {
      const p = flat(g, new THREE.PlaneGeometry(44, 22), courtMat, .06); p.position.set(x, .06, z);
      box(g, .12, 1.0, 20, x, .06, z, dark).position.x = x;            // net
      for (const e of [-22, 22]) for (const dz of [-11, 11]) box(g, .15, 4.5, .15, x + e, 0, z + dz, dark);   // fence posts
    }
    // south complex: white-roofed pavilions
    const wr = roofWhite;
    const pav = [[-22, 38, 18, 4.2, 14, .1], [-3, 46, 16, 3.6, 12, -.2], [12, 36, 14, 3.4, 22, .3], [30, 44, 22, 4.5, 14, 0], [-30, 52, 12, 3.2, 10, .2], [8, 54, 24, 3.4, 10, 0]];
    for (const [x, z, w, h, d, ry] of pav) building(g, w, h, d, x, z, facade(Math.round(w / 4), 1, { wall: '#e9e4d8' }), wr, ry);
    // car park north with parked cars (static boxes) is left to the traffic system
  }
  compound.position.set(-54, groundY, -256);
  compound.rotation.y = .16;
  scene.add(compound); all.push(compound);

  // =========================================================== park + channel
  const park = new THREE.Group();
  {
    const g = park;
    const R = 43;
    const lawnA = lawn('#8b8a4c', 1), lawnB = lawn('#7e8744', 2);
    // lawns: south-facing half disc split by a central path
    const lawnMatA = M(0xffffff, 1, { map: lawnA, side: THREE.DoubleSide }), lawnMatB = M(0xffffff, 1, { map: lawnB, side: THREE.DoubleSide });
    const mk = (x0, x1, mat) => {
      const s = new THREE.Shape(); const n = 40; s.moveTo(x0, 0);
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = -Math.sqrt(Math.max(0, R * R - x * x)); s.lineTo(x, z); }
      s.lineTo(x1, 0); s.closePath();
      const geo = new THREE.ShapeGeometry(s, 4); geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, mat); m.position.y = .04; m.receiveShadow = true; g.add(m);
    };
    mk(-R, -1.2, lawnMatA); mk(1.2, R, lawnMatB);
    // central path, kerb ring and the paved promenade on the north side
    const path = flat(g, new THREE.PlaneGeometry(2.4, R), M(0xbdb8ad, .9), .07); path.position.z = R / 2;
    const kerb = new THREE.Mesh(new THREE.TorusGeometry(R + .3, .22, 5, 64, Math.PI), M(0xcfc9bc, .9)); kerb.rotation.set(Math.PI / 2, 0, 0); kerb.position.y = .2; g.add(kerb);
    // promenade
    const prom = flat(g, new THREE.PlaneGeometry(R * 2 + 14, 15), M(0xffffff, .95, { map: paving }), .05); prom.position.set(0, .05, -8);
    // railings along the arc
    const post = new THREE.CylinderGeometry(.04, .04, 1, 5);
    const posts = new THREE.InstancedMesh(post, dark, 90);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 90; i++) { const a = i / 89 * Math.PI; m4.makeTranslation(Math.cos(a) * (R + .6), .5, Math.sin(a) * (R + .6)); posts.setMatrixAt(i, m4); }
    g.add(posts);
    // channel: concrete-walled strip along the north of the promenade (arc about the park centre)
    const chanR = R + 13, steps = 36, wall = M(0xb8b3a7, .9);
    for (let i = 0; i < steps; i++) {
      const a0 = Math.PI * (.08 + .84 * i / steps), a1 = Math.PI * (.08 + .84 * (i + 1) / steps), am = (a0 + a1) / 2;
      const len = chanR * (a1 - a0) + .3;
      const seg = new THREE.Group(); seg.position.set(-Math.cos(am) * chanR, 0, -Math.sin(am) * chanR); seg.rotation.y = Math.PI / 2 - am; g.add(seg);
      // lengthwise = local x; width = local z
      const water = new THREE.Mesh(new THREE.PlaneGeometry(len, 8.5), waterMat); water.rotation.x = -Math.PI / 2; water.position.y = .06; seg.add(water);
      for (const s of [-1, 1]) { const w = add(seg, new THREE.Mesh(new THREE.BoxGeometry(len, 1.1, .6), wall)); w.position.set(0, .55, s * 4.6); }
    }
    // park trees are added by the main tree scatter
  }
  park.position.set(11, groundY, -83);
  park.rotation.y = 0;
  scene.add(park); all.push(park);

  // =========================================================== curved building (north-east of the park)
  const curved = new THREE.Group();
  {
    const g = curved, side = facade(8, 5, { band: true, wall: '#dcd8cf', glass: '#2c4350' });
    const n = 8, R = 88, a0 = .17 * Math.PI, a1 = .43 * Math.PI;
    const len = 2 * R * Math.sin((a1 - a0) / (n - 1) / 2) + .8;
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * i / (n - 1);
      const x = Math.cos(a) * R, z = -Math.sin(a) * R;
      const b = add(g, new THREE.Mesh(new THREE.BoxGeometry(len, 17, 17), [side, side, roofWhite, roofWhite, side, side]));
      b.position.set(x, 8.5, z); b.rotation.y = Math.PI / 2 + a;
      for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(2 + lcg() * 3, 1.2 + lcg() * 1.4, 2 + lcg() * 2), M(0xcfcac0, .9)); c.position.set(x + (lcg() - .5) * 8, 17.8, z + (lcg() - .5) * 6); g.add(c); }
    }
    // long low building behind it
    const al = .62 * Math.PI;
    const low = building(g, 48, 8, 12, Math.cos(al) * 92, -Math.sin(al) * 92, facade(12, 2, { wall: '#e4dfd3' }), roofWhite, Math.PI / 2 + al);
  }
  curved.position.set(11, groundY, -83);
  scene.add(curved); all.push(curved);

  // =========================================================== footprint replacement zones (world coordinates)
  const zones = [
    { x: -50, z: -256, rot: .16, hw: 100, hd: 125 },
    { x: 11, z: -83, rot: 0, hw: 52, hd: 52 },
    { x: 40, z: -150, rot: 0, hw: 75, hd: 60 }
  ];
  const replaces = (px, pz) => zones.some(z => {
    const dx = px - z.x, dz = pz - z.z, c = Math.cos(z.rot), s = Math.sin(z.rot);
    return Math.abs(dx * c - dz * s) < z.hw && Math.abs(dx * s + dz * c) < z.hd;
  });
  return { groups: all, replaces };
}

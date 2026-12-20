// Hand-modelled sites north of the circle, built from satellite photos:
//  - the cultural compound (cross-shaped pool, amphitheatre, tennis courts, white-roofed wings)
//  - the half-disc park with its two lawns, and the promenade behind it
//  - the concrete water channel that wraps the park and the compound
//  - the large curved building north-east of the park
//
// Placement is registered, not guessed: the satellite photos were overlaid on the OSM roads and
// the roundabout (similarity transform, rotation -15 deg), then outlines were traced and converted
// to metres. Everything lives in one "photo frame" group: origin = roundabout centre, x = photo
// right, z = photo down, rotated into the world by FRAME_ROT. Accuracy is a few metres; the
// buildings' interiors, heights and facades are still procedural.

const PARK_ROT = 66 * Math.PI / 180;     // the lawn/channel/building trio was traced from a photo turned 66 deg vs the overview; it sits WEST-north-west of the circle
const FRAME_ROT = -15 * Math.PI / 180;   // photo frame -> world, from the OSM road overlay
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
  const frame = new THREE.Group(); frame.rotation.y = FRAME_ROT; scene.add(frame);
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
  compound.position.set(-8.3, groundY, -213.3);   // cross-pool centre, from the overview registration
  frame.add(compound); all.push(compound);

  // =========================================================== park, promenade, channel (polar about the circle centre)
  // phi is measured clockwise from photo-up, r in metres from the circle centre.
  const pol = (r, phi) => [r * Math.sin(phi), -r * Math.cos(phi)];
  const sectorShape = (rIn, rOut, p0, p1) => {
    const s = new THREE.Shape(), a0 = Math.PI / 2 - p1, a1 = Math.PI / 2 - p0;
    s.absarc(0, 0, rOut, a0, a1, false); s.absarc(0, 0, rIn, a1, a0, true); s.closePath(); return s;
  };
  const D = Math.PI / 180;
  const park = new THREE.Group(); park.position.y = groundY; park.rotation.y = PARK_ROT; frame.add(park); all.push(park);
  {
    const g = park;
    // promenade between the lawn and the channel
    const pavingM = paving.clone(); pavingM.needsUpdate = true; pavingM.repeat.set(.12, .12);   // UVs of shape geometry are in metres
    flat(g, new THREE.ShapeGeometry(sectorShape(96, 121, -24 * D, 34 * D), 48), M(0xffffff, .95, { map: pavingM }), .04);
    // lawn: traced outline (photo metres), split by the central path
    const outline = [[-33.0, -82.9], [-27.2, -90.7], [-17.9, -96.1], [-5.2, -99.5], [6.4, -101.2], [20.3, -101.2], [34.2, -100.0], [45.7, -96.1], [53.1, -90.3], [56.9, -85.2], [50.4, -76.4], [41.1, -69.4], [29.5, -64.8], [18.0, -63.4], [1.8, -64.1], [-9.8, -66.0], [-21.4, -69.4]];
    const lawnTex = lawn('#8b8a4c', 1); lawnTex.repeat.set(.1, .1);
    const lawnMat = M(0xffffff, 1, { map: lawnTex, side: THREE.DoubleSide });
    const sh = new THREE.Shape(); outline.forEach(([x, z], i) => i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)); sh.closePath();
    flat(g, new THREE.ShapeGeometry(sh), lawnMat, .06);
    flat(g, new THREE.PlaneGeometry(2.4, 38), M(0xbdb8ad, .9), .07).position.set(7.6, .07, -82);
    // railing along the south-east edge of the lawn
    const post = new THREE.CylinderGeometry(.04, .04, 1, 5), posts = [];
    for (let i = 8; i < outline.length - 1; i++) {
      const [ax, az] = outline[i], [bx, bz] = outline[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.2));
      for (let k = 0; k < n; k++) posts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]);
    }
    const im = new THREE.InstancedMesh(post, dark, posts.length), m4 = new THREE.Matrix4();
    posts.forEach(([x, z], i) => { m4.makeTranslation(x, .5, z); im.setMatrixAt(i, m4); }); g.add(im);
    // Barada channel: ring r 121..134 about the circle centre
    const water = flat(g, new THREE.ShapeGeometry(sectorShape(122.2, 132.8, -26 * D, 38 * D), 64), waterMat, .06);
    const wall = M(0xb8b3a7, .9);
    for (const [r0, r1] of [[121, 122.2], [132.8, 134]]) {
      const geo = new THREE.ExtrudeGeometry(sectorShape(r0, r1, -26 * D, 38 * D), { depth: 1.1, bevelEnabled: false, curveSegments: 64 });
      geo.rotateX(-Math.PI / 2); add(g, new THREE.Mesh(geo, wall));
    }
  }

  // =========================================================== large curved building north-east of the park
  const curved = new THREE.Group(); curved.position.y = groundY; curved.rotation.y = PARK_ROT; frame.add(curved); all.push(curved);
  {
    const g = curved, side = facade(10, 5, { band: true, wall: '#dcd8cf', glass: '#2c4350' });
    const n = 10, rMid = 164, depth = 36, p0 = 2 * D, p1 = 36 * D, height = 22;
    const chord = 2 * rMid * Math.sin((p1 - p0) / n / 2) + .6;
    for (let i = 0; i < n; i++) {
      const p = p0 + (p1 - p0) * (i + .5) / n, [x, z] = pol(rMid, p);
      const b = add(g, new THREE.Mesh(new THREE.BoxGeometry(chord, height, depth), [side, side, roofWhite, roofWhite, side, side]));
      b.position.set(x, height / 2, z); b.rotation.y = -p;
      for (let k = 0; k < 6; k++) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(1.5 + lcg() * 3, 1 + lcg() * 1.4, 1.5 + lcg() * 2), M(0xcfcac0, .9));
        const [cx2, cz2] = pol(rMid + (lcg() - .5) * (depth - 6), p + (lcg() - .5) * (p1 - p0) / n);
        c.position.set(cx2, height + .9, cz2); g.add(c);
      }
    }
    // long low white-roofed building north-west of it
    const [lx, lz] = pol(175, -8 * D);
    building(g, 30, 7, 11, lx, lz, facade(8, 2, { wall: '#e4dfd3' }), roofWhite, 8 * D);
  }

  // =========================================================== footprint replacement zones
  const cs = Math.cos(FRAME_ROT), sn = Math.sin(FRAME_ROT);
  const replaces = (px, pz) => {
    const u = px * cs - pz * sn, v = px * sn + pz * cs;            // world -> photo frame
    if (u > -68 && u < 97 && v > -313 && v < -147) return true;    // compound
    const r = Math.hypot(u, v), phi = Math.atan2(u, -v);
    const q = phi + PARK_ROT;                                      // into the trio's own angle
    return r > 62 && r < 196 && q > -28 * D && q < 40 * D;   // park, channel, curved building
  };
  // OSM draws Adnan al-Maliki through the middle of the park; on the ground it is lawn, promenade and channel.
  const inParkCore = (px, pz) => {
    const u = px * cs - pz * sn, v = px * sn + pz * cs, r = Math.hypot(u, v), phi = Math.atan2(u, -v);
    return r > 66 && r < 136 && Math.abs(phi + PARK_ROT - 6 * D) < 22 * D;
  };
  const clipRoad = pts => {
    const out = []; let cur = [];
    const dense = [];
    for (let i = 0; i < pts.length; i++) {          // densify so long segments that cross the park are caught
      dense.push(pts[i]);
      if (i + 1 < pts.length) {
        const a = pts[i], b = pts[i + 1], n = Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / 4);
        for (let k = 1; k <= n; k++) dense.push({ x: a.x + (b.x - a.x) * k / (n + 1), z: a.z + (b.z - a.z) * k / (n + 1) });
      }
    }
    for (const p of dense) { if (inParkCore(p.x, p.z)) { if (cur.length > 1) out.push(cur); cur = []; } else cur.push(p); }
    if (cur.length > 1) out.push(cur);
    return out;
  };
  return { groups: all, replaces, clipRoad };
}

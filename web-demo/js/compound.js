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

  // =========================================================== lawn, promenade, Barada channel, big white building
  // Outlines traced on the overview photo (3 px/m, circle centre at pixel (560,1250), same registration as the
  // OSM roads). Crop pixels -> photo-frame metres: u = (px - 560) / 3, v = (py - 750) / 3.
  const T = pts => pts.map(([x, y]) => [(x - 560) / 3, (y - 750) / 3]);
  const LAWN = T([[352, 488], [385, 505], [400, 540], [401, 590], [386, 640], [356, 690], [321, 716], [281, 736], [246, 736], [241, 682], [251, 640], [281, 600], [311, 560], [331, 520]]);
  const CHANNEL = T([[345, 405], [300, 435], [250, 480], [205, 545], [175, 620], [158, 700], [155, 790]]);
  const PROMENADE = T([[375, 440], [330, 462], [285, 500], [248, 555], [228, 620], [220, 690], [222, 760]]);
  const BUILDING = T([[200, 162], [248, 192], [294, 350], [288, 385], [238, 440], [165, 493], [120, 488], [60, 455], [30, 435], [60, 380], [100, 330], [150, 260]]);
  const pip = (poly, u, v) => { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > v) !== (yj > v) && u < (xj - xi) * (v - yi) / (yj - yi) + xi) ins = !ins; } return ins; };
  const distLine = (line, u, v) => { let best = 1e9; for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], [bx, by] = line[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy))); best = Math.min(best, Math.hypot(u - ax - dx * t, v - ay - dy * t)); } return best; };
  const ribbon = (parent, line, width, mat, y) => {
    const pos = [], idx = [];
    for (let i = 0; i < line.length; i++) {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * width / 2, nz = dx / l * width / 2;
      pos.push(line[i][0] + nx, y, line[i][1] + nz, line[i][0] - nx, y, line[i][1] - nz);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    mat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; parent.add(m); return m;
  };
  const smooth = (line, n = 6) => { const out = []; for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < n; k++) { const t = k / n, p0 = line[Math.max(0, i - 1)], p1 = line[i], p2 = line[i + 1], p3 = line[Math.min(line.length - 1, i + 2)]; out.push([0, 1].map(c => .5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t * t * t))); } out.push(line[line.length - 1]); return out; };
  const shapeOf = poly => { const sh = new THREE.Shape(); poly.forEach(([x, z], i) => i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)); sh.closePath(); return sh; };

  const park = new THREE.Group(); park.position.y = groundY; frame.add(park); all.push(park);
  {
    const g = park, chan = smooth(CHANNEL), prom = smooth(PROMENADE);
    const pavingM = paving.clone(); pavingM.needsUpdate = true; pavingM.repeat.set(.12, .12);
    ribbon(g, prom, 15, M(0xffffff, .95, { map: pavingM }), .09);
    const lawnTex = lawn('#8b8a4c', 1); lawnTex.repeat.set(.1, .1);
    flat(g, new THREE.ShapeGeometry(shapeOf(LAWN)), M(0xffffff, 1, { map: lawnTex, side: THREE.DoubleSide }), .12);
    // railing along the circle-side edge of the lawn
    const post = new THREE.CylinderGeometry(.04, .04, 1, 5), posts = [];
    for (let i = 2; i < 9; i++) { const [ax, az] = LAWN[i], [bx, bz] = LAWN[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.2)); for (let k = 0; k < n; k++) posts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
    const im = new THREE.InstancedMesh(post, dark, posts.length), m4 = new THREE.Matrix4();
    posts.forEach(([x, z], i) => { m4.makeTranslation(x, .6, z); im.setMatrixAt(i, m4); }); g.add(im);
    // channel: concrete edges then water
    ribbon(g, chan, 13.6, M(0xb8b3a7, .9), .1);
    ribbon(g, chan, 10.8, waterMat, .14);
  }
  const curved = new THREE.Group(); curved.position.y = groundY; frame.add(curved); all.push(curved);
  {
    const g = curved, height = 22;
    const wall = facade(1, 1, { band: true, wall: '#dcd8cf', glass: '#2c4350' }).map;
    wall.wrapS = wall.wrapT = THREE.RepeatWrapping; wall.repeat.set(.28, .31);
    const geo = new THREE.ExtrudeGeometry(shapeOf(BUILDING), { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    add(g, new THREE.Mesh(geo, [roofWhite, M(0xffffff, .88, { map: wall })]));
    let cx = 0, cz = 0; BUILDING.forEach(([x, z]) => { cx += x / BUILDING.length; cz += z / BUILDING.length; });
    for (let k = 0; k < 40; k++) {                                  // roof clutter: plant rooms, AC units, tanks
      const u = cx + (lcg() - .5) * 120, v = cz + (lcg() - .5) * 120;
      if (!pip(BUILDING, u, v)) continue;
      const c = new THREE.Mesh(new THREE.BoxGeometry(1.5 + lcg() * 3, 1 + lcg() * 1.4, 1.5 + lcg() * 2), M(0xcfcac0, .9));
      c.position.set(u, height + .7, v); g.add(c);
    }
  }

  // =========================================================== footprint replacement zones
  const cs = Math.cos(FRAME_ROT), sn = Math.sin(FRAME_ROT);
  const replaces = (px, pz) => {
    const u = px * cs - pz * sn, v = px * sn + pz * cs;            // world -> photo frame
    if (u > -68 && u < 97 && v > -313 && v < -147) return true;    // compound
    return pip(BUILDING, u, v) || pip(LAWN, u, v) || distLine(CHANNEL, u, v) < 9 || distLine(PROMENADE, u, v) < 9;
  };
  // OSM draws roads where the lawn and channel actually are
  const clipRoad = pts => {
    const out = []; let cur = [];
    const dense = [];
    for (let i = 0; i < pts.length; i++) {
      dense.push(pts[i]);
      if (i + 1 < pts.length) {
        const a = pts[i], b = pts[i + 1], n = Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / 4);
        for (let k = 1; k <= n; k++) dense.push({ x: a.x + (b.x - a.x) * k / (n + 1), z: a.z + (b.z - a.z) * k / (n + 1) });
      }
    }
    for (const p of dense) {
      const u = p.x * cs - p.z * sn, v = p.x * sn + p.z * cs;
      if (pip(LAWN, u, v) || distLine(CHANNEL, u, v) < 4) { if (cur.length > 1) out.push(cur); cur = []; } else cur.push(p);
    }
    if (cur.length > 1) out.push(cur);
    return out;
  };
  return { groups: all, replaces, clipRoad };
}

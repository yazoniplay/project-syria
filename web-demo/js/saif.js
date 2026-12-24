// Saif al-Dimashqi monument, ported unchanged from "Syrian Horizons - Saif al-Dimashqi 3D Studio".
// The silhouette curves, extrusions, taper, glass UVs, mullion lattice, procedural stained-glass and
// concrete textures and material parameters below are the studio's own code. Only the studio UI,
// floor/grid and lighting rig were left out, and `state` is fixed to the studio defaults.

export function createSaif(THREE, renderer) {
  const maxAniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  const texCache = {};
  let concreteMatRef = null, glassMatRef = null, steelMatRef = null;

    const H_BASE = 40.0;
    const GLASS_Y_MIN = 1.70;
    const GLASS_Y_MAX = 39.20;
    const GLASS_MAX_X = 8.05;
  const state = {
    style: 'lowpoly', concreteHex: '#b6a389', glassPalette: 'classic', env: 'day',
    backlit: true, spin: false, wireframe: false, glowPct: 125, dust: 0, height: 40
  };
    function mulberry32(seed) {
      let a = seed >>> 0;
      return function () {
        a |= 0; a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function sampleCubic(p0, p1, p2, p3, steps) {
      const pts = [];
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const it = 1 - t;
        const x = it * it * it * p0[0] + 3 * it * it * t * p1[0] + 3 * it * t * t * p2[0] + t * t * t * p3[0];
        const y = it * it * it * p0[1] + 3 * it * it * t * p1[1] + 3 * it * t * t * p2[1] + t * t * t * p3[1];
        pts.push([x, y]);
      }
      return pts;
    }

    function getOuterRightPts(segs) {
      const pts = [[2.15, 0.0]];
      pts.push(...sampleCubic([2.15, 0.0], [2.75, 4.2], [4.85, 8.5], [8.75, 10.65], segs));
      // Clean diamond wingtip bevel built directly into the extruded frame
      pts.push([9.25, 11.45]);
      pts.push([8.65, 12.25]);
      pts.push(...sampleCubic([8.65, 12.25], [4.55, 13.05], [2.35, 16.5], [1.78, 22.0], segs));
      pts.push(...sampleCubic([1.78, 22.0],  [1.36, 27.6],  [0.94, 34.0], [0.56, 39.65], segs));
      pts.push([0.36, 40.0]);
      return pts;
    }

    function getInnerRightPts(segs) {
      const pts = [[0.78, GLASS_Y_MIN]];
      pts.push(...sampleCubic([0.78, GLASS_Y_MIN], [1.72, 4.7], [3.85, 8.75], [7.65, 10.95], segs));
      pts.push([GLASS_MAX_X, 11.42]);
      pts.push([7.45, 11.88]);
      pts.push(...sampleCubic([7.45, 11.88], [3.85, 12.68], [1.58, 16.0], [1.02, 22.0], segs));
      pts.push(...sampleCubic([1.02, 22.0],  [0.72, 27.6],  [0.44, 34.0], [0.20, 38.95], segs));
      pts.push([0.0, GLASS_Y_MAX]);
      return pts;
    }

    // Half-depth along Z tapers smoothly from 1.85m (3.7m total) at base to 0.50m (1.0m) at tip
    function frameHalfDepth(y) {
      const t = Math.max(0, Math.min(1, y / H_BASE));
      return 0.50 + 1.35 * Math.pow(1 - t, 1.55);
    }

    function getGlassHalfWidthAtY(y, innerRight) {
      if (y <= innerRight[0][1] || y >= innerRight[innerRight.length - 1][1]) return 0;
      for (let i = 0; i < innerRight.length - 1; i++) {
        const [x0, y0] = innerRight[i];
        const [x1, y1] = innerRight[i + 1];
        if (y >= y0 && y <= y1) {
          const frac = (y - y0) / Math.max(1e-6, y1 - y0);
          return x0 + (x1 - x0) * frac;
        }
      }
      return 0;
    }

    function getGlassYRangeAtX(absX, innerRight) {
      if (absX >= GLASS_MAX_X - 0.05) return null;
      const ys = [];
      if (absX <= innerRight[0][0]) ys.push(innerRight[0][1]);
      for (let i = 0; i < innerRight.length - 1; i++) {
        const [x0, y0] = innerRight[i];
        const [x1, y1] = innerRight[i + 1];
        const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
        if (absX >= minX && absX <= maxX && Math.abs(x1 - x0) > 1e-6) {
          const frac = (absX - x0) / (x1 - x0);
          ys.push(y0 + (y1 - y0) * frac);
        }
      }
      if (ys.length < 2) return null;
      return { yMin: Math.min(...ys), yMax: Math.max(...ys) };
    }

    // =========================================================================
    // 3. PROCEDURAL TEXTURES (SHADOW, FLOOR GLOW, CONCRETE & STAINED GLASS)
    // =========================================================================
    function getConcreteTextures() {
      if (texCache.conc) return texCache.conc;
      const sz = 512;
      const cA = document.createElement('canvas'); cA.width = sz; cA.height = sz;
      const ctx = cA.getContext('2d');
      const cB = document.createElement('canvas'); cB.width = sz; cB.height = sz;
      const bCtx = cB.getContext('2d');
      const rand = mulberry32(1960);

      ctx.fillStyle = '#ece9e3'; ctx.fillRect(0, 0, sz, sz);
      bCtx.fillStyle = '#808080'; bCtx.fillRect(0, 0, sz, sz);

      for (let y = 0; y < sz; y += 64) {
        const shade = 228 + Math.floor(rand() * 20);
        ctx.fillStyle = `rgb(${shade},${shade - 2},${shade - 5})`;
        ctx.fillRect(0, y, sz, 64);
        ctx.fillStyle = 'rgba(0,0,0,0.09)'; ctx.fillRect(0, y, sz, 2);
        bCtx.fillStyle = 'rgba(40,40,40,0.6)'; bCtx.fillRect(0, y, sz, 2);
      }
      for (let i = 0; i < 4800; i++) {
        const x = rand() * sz, y = rand() * sz;
        const v = rand() > 0.5 ? 255 : 55;
        ctx.fillStyle = `rgba(${v},${v},${v},${0.025 + rand() * 0.04})`;
        ctx.fillRect(x, y, 2, 2);
        const bv = Math.floor(95 + rand() * 65);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(x, y, 2, 2);
      }

      const map = new THREE.CanvasTexture(cA);
      map.colorSpace = THREE.SRGBColorSpace;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(0.28, 0.28);
      map.anisotropy = Math.min(8, maxAniso);

      const bump = new THREE.CanvasTexture(cB);
      bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
      bump.repeat.set(0.28, 0.28);
      return (texCache.conc = { map, bump });
    }

    function getStainedGlassTextures(paletteKey) {
      const k = `glass_${paletteKey}`;
      if (texCache[k]) return texCache[k];

      const W = 1024, H = 2048;
      const cCol = document.createElement('canvas'); cCol.width = W; cCol.height = H;
      const ctx = cCol.getContext('2d');
      const cEm = document.createElement('canvas'); cEm.width = W; cEm.height = H;
      const eCtx = cEm.getContext('2d');
      const rand = mulberry32(4096);

      const X = (u) => u * W;
      const Y = (v) => (1 - v) * H;

      const P = {
        classic: {
          bg: '#1420a8', blue: '#1d4ed8', sky: '#38bdf8', violet: '#5b21b6',
          green: '#16a34a', lime: '#84cc16', mint: '#a7f3d0',
          gold: '#ffd60a', lemon: '#fff176', amber: '#ff9500',
          orange: '#ff4800', red: '#e01616', crimson: '#9b0c15', white: '#eef6ff'
        },
        ember: {
          bg: '#3f1024', blue: '#7c1d40', sky: '#f472b6', violet: '#581c45',
          green: '#b45309', lime: '#f59e0b', mint: '#fde68a',
          gold: '#ffd166', lemon: '#fff3b0', amber: '#ff8800',
          orange: '#ff3b00', red: '#d90429', crimson: '#780016', white: '#fff5eb'
        },
        sapphire: {
          bg: '#0c1d5e', blue: '#1d4ed8', sky: '#38bdf8', violet: '#4338ca',
          green: '#0d9488', lime: '#2dd4bf', mint: '#ccfbf1',
          gold: '#7dd3fc', lemon: '#e0f2fe', amber: '#3b82f6',
          orange: '#60a5fa', red: '#2563eb', crimson: '#1e3a8a', white: '#f0f9ff'
        }
      }[paletteKey];

      const paintPoly = (pts, fill, stroke = '#0a0b10', lw = 6) => {
        ctx.beginPath();
        ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
        for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i][0]), Y(pts[i][1]));
        ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
        if (lw > 0) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
      };

      // Base indigo-to-gold glass gradient
      const bgGrad = ctx.createLinearGradient(0, Y(0), 0, Y(1));
      bgGrad.addColorStop(0.0, P.blue);
      bgGrad.addColorStop(0.28, P.bg);
      bgGrad.addColorStop(0.65, P.violet);
      bgGrad.addColorStop(1.0, P.amber);
      ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, W, H);

      // Base botanical leaves & lower crossguard wings
      paintPoly([[0.42, 0.0], [0.58, 0.0], [0.59, 0.04], [0.41, 0.04]], P.mint, '#0a0b10', 8);
      paintPoly([[0.36, 0.03], [0.50, 0.06], [0.42, 0.12], [0.30, 0.09]], P.green);
      paintPoly([[0.50, 0.06], [0.64, 0.03], [0.70, 0.09], [0.58, 0.12]], P.green);
      paintPoly([[0.44, 0.04], [0.56, 0.04], [0.54, 0.10], [0.46, 0.10]], P.lime);
      paintPoly([[0.28, 0.08], [0.44, 0.11], [0.38, 0.16], [0.22, 0.14]], P.blue);
      paintPoly([[0.56, 0.11], [0.72, 0.08], [0.78, 0.14], [0.62, 0.16]], P.violet);

      paintPoly([[0.0, 0.22], [0.26, 0.14], [0.32, 0.22], [0.08, 0.28]], P.violet);
      paintPoly([[0.18, 0.18], [0.36, 0.12], [0.38, 0.24], [0.16, 0.26]], P.blue);
      paintPoly([[0.74, 0.14], [1.0, 0.22], [0.92, 0.28], [0.68, 0.22]], P.violet);
      paintPoly([[0.64, 0.12], [0.82, 0.18], [0.84, 0.26], [0.62, 0.24]], P.blue);

      // Left wing emerald/lime/orange/ice shards
      paintPoly([[0.0, 0.24], [0.18, 0.23], [0.22, 0.30], [0.04, 0.29]], P.green);
      paintPoly([[0.08, 0.23], [0.25, 0.24], [0.27, 0.29], [0.12, 0.29]], P.lime);
      paintPoly([[0.0, 0.255], [0.11, 0.245], [0.13, 0.275], [0.02, 0.275]], P.orange);
      paintPoly([[0.0, 0.255], [0.07, 0.26], [0.02, 0.28]], P.sky);
      paintPoly([[0.16, 0.27], [0.34, 0.25], [0.38, 0.32], [0.22, 0.33]], P.violet);
      paintPoly([[0.07, 0.26], [0.20, 0.25], [0.24, 0.29], [0.14, 0.30]], P.white);

      // Right wing amber/sky/violet shards
      paintPoly([[0.75, 0.24], [0.92, 0.23], [0.95, 0.28], [0.76, 0.30]], P.amber);
      paintPoly([[0.82, 0.25], [1.0, 0.24], [0.96, 0.28], [0.82, 0.28]], P.sky);
      paintPoly([[0.70, 0.26], [0.86, 0.26], [0.84, 0.31], [0.68, 0.31]], P.blue);
      paintPoly([[0.88, 0.25], [1.0, 0.26], [0.94, 0.28]], P.violet);
      paintPoly([[0.64, 0.27], [0.82, 0.28], [0.78, 0.33], [0.60, 0.32]], P.sky);

      // Radiant golden starburst halo
      const halo = [
        [[0.50, 0.22], [0.34, 0.30], [0.40, 0.37]],
        [[0.50, 0.22], [0.40, 0.37], [0.50, 0.39]],
        [[0.50, 0.22], [0.50, 0.39], [0.60, 0.37]],
        [[0.50, 0.22], [0.60, 0.37], [0.68, 0.29]],
        [[0.50, 0.22], [0.28, 0.22], [0.33, 0.29]],
        [[0.50, 0.22], [0.67, 0.22], [0.76, 0.28]]
      ];
      halo.forEach((tri, i) => paintPoly(tri, i % 2 === 0 ? P.gold : P.lemon, '#0c0d12', 7));

      // Iconic central Damascene Rose petals
      const drawPetal = (cx, cy, rx, ry, rot, a0, a1, col) => {
        ctx.save();
        ctx.translate(X(cx), Y(cy));
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx * W, ry * H, 0, a0, a1);
        ctx.closePath();
        ctx.fillStyle = col; ctx.fill();
        ctx.strokeStyle = '#090a0e'; ctx.lineWidth = 7; ctx.stroke();
        ctx.restore();
      };
      drawPetal(0.47, 0.205, 0.20, 0.115, -0.35, 0, Math.PI * 2, P.red);
      drawPetal(0.54, 0.225, 0.17, 0.100,  0.42, 0, Math.PI * 2, P.orange);
      drawPetal(0.44, 0.235, 0.13, 0.088, -0.58, 0, Math.PI * 2, P.crimson);
      drawPetal(0.56, 0.200, 0.13, 0.082,  0.55, 0, Math.PI * 2, P.red);
      drawPetal(0.50, 0.225, 0.14, 0.085, -0.20, 0, Math.PI * 1.65, P.amber);
      drawPetal(0.49, 0.212, 0.12, 0.072,  0.65, 0, Math.PI * 1.75, P.red);
      drawPetal(0.53, 0.240, 0.11, 0.064, -0.55, 0, Math.PI * 1.55, P.orange);
      drawPetal(0.47, 0.248, 0.095, 0.056, 0.35, 0, Math.PI * 1.45, P.gold);
      drawPetal(0.50, 0.230, 0.068, 0.044, -0.15, 0, Math.PI * 2, P.crimson);
      drawPetal(0.515, 0.240, 0.048, 0.032, 0.35, 0, Math.PI * 2, P.orange);
      drawPetal(0.488, 0.245, 0.030, 0.022, -0.25, 0, Math.PI * 2, P.lemon);

      // Lead arcs through rose
      ctx.strokeStyle = '#090a0e'; ctx.lineWidth = 10;
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        const r = (0.065 + i * 0.032) * W;
        ctx.arc(X(0.48 + (i % 2) * 0.04), Y(0.18 + i * 0.012), r, Math.PI * 0.9, Math.PI * 2.05);
        ctx.stroke();
      }

      // Diagonal spire ribbons & stacked mosaic bands
      paintPoly([[0.32, 0.31], [0.45, 0.33], [0.56, 0.45], [0.44, 0.46]], P.blue);
      paintPoly([[0.39, 0.34], [0.48, 0.36], [0.58, 0.50], [0.49, 0.51]], P.white);
      paintPoly([[0.46, 0.37], [0.55, 0.38], [0.62, 0.51], [0.53, 0.52]], P.sky);
      paintPoly([[0.34, 0.37], [0.44, 0.39], [0.49, 0.49], [0.40, 0.47]], P.violet);

      const bands = [
        [0.48, 0.54, P.blue,    P.white,  P.sky],
        [0.54, 0.60, P.violet,  P.red,    P.gold],
        [0.60, 0.66, P.white,   P.sky,    P.blue],
        [0.66, 0.72, P.red,     P.amber,  P.crimson],
        [0.72, 0.78, P.blue,    P.white,  P.gold],
        [0.78, 0.84, P.orange,  P.gold,   P.red],
        [0.84, 0.90, P.gold,    P.white,  P.amber],
        [0.90, 0.95, P.amber,   P.lemon,  P.gold],
        [0.95, 1.00, P.lemon,   P.white,  P.lemon]
      ];
      bands.forEach(([v0, v1, cL, cM, cR], idx) => {
        paintPoly([[0.32, v0], [0.47, v0], [0.49, v1], [0.34, v1]], cL);
        paintPoly([[0.47, v0], [0.55, v0], [0.53, v1], [0.49, v1]], cM);
        paintPoly([[0.55, v0], [0.68, v0], [0.66, v1], [0.53, v1]], cR);
        if (idx % 2 === 0 && v1 < 0.92) {
          paintPoly([[0.45, v0 + 0.01], [0.56, v0 + 0.03], [0.50, v1 - 0.008]], idx % 4 === 0 ? P.white : P.gold);
        }
      });

      // Subtle mottled glass highlights
      for (let i = 0; i < 360; i++) {
        const cx = rand() * W, cy = rand() * H, r = 10 + rand() * 44;
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
        g.addColorStop(0, rand() > 0.45 ? 'rgba(255,255,240,0.16)' : 'rgba(0,0,15,0.12)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }

      // Crisp dark lead grid lines
      ctx.strokeStyle = 'rgba(10,11,16,0.88)';
      ctx.lineWidth = 4;
      for (let gx = 0; gx <= W; gx += 64) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
      }
      for (let gy = 0; gy <= H; gy += 56) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      }

      // Build crisp backlit emissive map (keeps lead cames pure black)
      eCtx.drawImage(cCol, 0, 0);
      const id = eCtx.getImageData(0, 0, W, H);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (lum < 26) {
          d[i] = 0; d[i + 1] = 0; d[i + 2] = 0;
        } else {
          d[i]     = Math.min(255, d[i] * 1.15);
          d[i + 1] = Math.min(255, d[i + 1] * 1.10);
          d[i + 2] = Math.min(255, d[i + 2] * 1.15);
        }
      }
      eCtx.putImageData(id, 0, 0);

      const map = new THREE.CanvasTexture(cCol);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = Math.min(8, maxAniso);

      const emissiveMap = new THREE.CanvasTexture(cEm);
      emissiveMap.colorSpace = THREE.SRGBColorSpace;
      emissiveMap.anisotropy = Math.min(8, maxAniso);

      return (texCache[k] = { map, emissiveMap });
    }
    function buildMonument() {
      const isLP = state.style === 'lowpoly';
      const segs = isLP ? 8 : 26;
      const outerRight = getOuterRightPts(segs);
      const innerRight = getInnerRightPts(segs);

      const root = new THREE.Group();
      root.name = 'SyrianHorizons_SaifAlDimashqi';

      const concTex = getConcreteTextures();
      const concreteMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(state.concreteHex),
        map: isLP ? null : concTex.map,
        bumpMap: isLP ? null : concTex.bump,
        bumpScale: isLP ? 0 : 0.045,
        roughness: isLP ? 0.68 : 0.84,
        metalness: isLP ? 0.12 : 0.04,
        flatShading: isLP,
        wireframe: state.wireframe
      });
      concreteMatRef = concreteMat;

      const glassTex = getStainedGlassTextures(state.glassPalette);
      const glassMat = new THREE.MeshStandardMaterial({
        map: glassTex.map,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: glassTex.emissiveMap,
        emissiveIntensity: 1.05 * (state.glowPct / 100),
        roughness: 0.18,
        metalness: 0.18,
        flatShading: false,
        wireframe: state.wireframe
      });
      glassMatRef = glassMat;

      const steelMat = new THREE.MeshStandardMaterial({
        color: 0x16181f,
        roughness: 0.44,
        metalness: 0.72,
        flatShading: isLP,
        wireframe: state.wireframe
      });
      steelMatRef = steelMat;

      // (A) HOLLOW TAPERED OUTER CONCRETE FRAME (flat solid footing across Y = 0)
      const outerShape = new THREE.Shape();
      outerShape.moveTo(-outerRight[0][0], outerRight[0][1]);
      for (let i = 0; i < outerRight.length; i++) outerShape.lineTo(outerRight[i][0], outerRight[i][1]);
      for (let i = outerRight.length - 1; i >= 0; i--) outerShape.lineTo(-outerRight[i][0], outerRight[i][1]);
      outerShape.closePath();

      const holePath = new THREE.Path();
      holePath.moveTo(-innerRight[0][0], innerRight[0][1]);
      for (let i = 1; i < innerRight.length; i++) holePath.lineTo(-innerRight[i][0], innerRight[i][1]);
      for (let i = innerRight.length - 2; i >= 0; i--) holePath.lineTo(innerRight[i][0], innerRight[i][1]);
      holePath.closePath();
      outerShape.holes.push(holePath);

      const rawDepth = 2.0;
      const bevelT = isLP ? 0.08 : 0.12;
      let frameGeo = new THREE.ExtrudeGeometry(outerShape, {
        depth: rawDepth,
        bevelEnabled: true,
        bevelThickness: bevelT,
        bevelSize: isLP ? 0.06 : 0.10,
        bevelSegments: isLP ? 1 : 2,
        curveSegments: 1
      });
      frameGeo.translate(0, 0, -rawDepth / 2);

      // Architectural Z-taper from thick 3.7m base to sleek 1.0m apex
      const posAttr = frameGeo.attributes.position;
      const maxRawZ = rawDepth / 2 + bevelT;
      for (let i = 0; i < posAttr.count; i++) {
        const y = Math.max(0, posAttr.getY(i));
        const z = posAttr.getZ(i);
        posAttr.setY(i, y); // strictly flat at Y = 0.000
        posAttr.setZ(i, z * (frameHalfDepth(y) / maxRawZ));
      }
      posAttr.needsUpdate = true;

      if (isLP) {
        const faceted = frameGeo.toNonIndexed();
        faceted.computeVertexNormals();
        frameGeo.dispose();
        frameGeo = faceted;
      } else {
        frameGeo.computeVertexNormals();
      }

      const frameMesh = new THREE.Mesh(frameGeo, concreteMat);
      frameMesh.name = 'Concrete_Frame';
      frameMesh.castShadow = true;
      frameMesh.receiveShadow = true;
      root.add(frameMesh);

      // Flush recessed threshold sill directly under the bottom glass edge
      const sillMesh = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.18, 1.55), steelMat);
      sillMesh.position.set(0, GLASS_Y_MIN - 0.09, 0);
      sillMesh.name = 'Glass_Base_Sill';
      root.add(sillMesh);

      // (B) DOUBLE-SIDED STAINED GLASS MOSAIC (exact [0,1] normalized UVs)
      const glassShape = new THREE.Shape();
      glassShape.moveTo(-innerRight[0][0], innerRight[0][1]);
      for (let i = 0; i < innerRight.length; i++) glassShape.lineTo(innerRight[i][0], innerRight[i][1]);
      for (let i = innerRight.length - 2; i >= 0; i--) glassShape.lineTo(-innerRight[i][0], innerRight[i][1]);
      glassShape.closePath();

      const glassDepth = 0.34;
      const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
        depth: glassDepth, bevelEnabled: false, curveSegments: 1
      });
      glassGeo.translate(0, 0, -glassDepth / 2);

      const gPos = glassGeo.attributes.position;
      const gUv = glassGeo.attributes.uv;
      for (let i = 0; i < gPos.count; i++) {
        const x = gPos.getX(i);
        const y = gPos.getY(i);
        gUv.setXY(i, (x + GLASS_MAX_X) / (GLASS_MAX_X * 2), (y - GLASS_Y_MIN) / (GLASS_Y_MAX - GLASS_Y_MIN));
      }
      gUv.needsUpdate = true;
      glassGeo.computeVertexNormals();

      const glassMesh = new THREE.Mesh(glassGeo, glassMat);
      glassMesh.name = 'Stained_Glass_Mosaic';
      root.add(glassMesh);

      // (C) EXACT 3D DARK STEEL MULLION LATTICE (clipped cleanly inside concrete)
      const mullions = new THREE.Group();
      mullions.name = 'Steel_Mullions';
      const barDepth = glassDepth + 0.14;

      const hStep = isLP ? 2.15 : 1.18;
      for (let y = GLASS_Y_MIN + 0.9; y < GLASS_Y_MAX - 0.8; y += hStep) {
        const hw = getGlassHalfWidthAtY(y, innerRight);
        if (hw > 0.18) {
          const isMajor = Math.abs(y - 11.42) < 0.7 || Math.abs(y - 22.0) < 0.7;
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(hw * 2 - 0.04, isMajor ? 0.16 : 0.09, isMajor ? barDepth + 0.06 : barDepth),
            steelMat
          );
          bar.position.set(0, y, 0);
          mullions.add(bar);
        }
      }

      const vSpacing = isLP ? 1.85 : 0.98;
      const vMaxIdx = Math.floor(GLASS_MAX_X / vSpacing);
      for (let k = -vMaxIdx; k <= vMaxIdx; k++) {
        const x = k * vSpacing;
        const range = getGlassYRangeAtX(Math.abs(x), innerRight);
        if (!range) continue;
        const len = range.yMax - range.yMin;
        if (len < 0.25) continue;
        const isCenter = k === 0;
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(isCenter ? 0.13 : 0.085, len - 0.04, isCenter ? barDepth + 0.04 : barDepth),
          steelMat
        );
        bar.position.set(x, (range.yMin + range.yMax) / 2, 0);
        mullions.add(bar);
      }

      root.add(mullions);

      const sf = state.height / H_BASE;
      root.scale.set(sf, sf, sf);
      return root;
    }

  return {
    build: buildMonument,
    H_BASE,
    refs: () => ({ concrete: concreteMatRef, glass: glassMatRef, steel: steelMatRef }),
    setGlow(intensity) { if (glassMatRef) glassMatRef.emissiveIntensity = intensity; }
  };
}
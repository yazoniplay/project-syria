// Syrian citizens, ported unchanged from "Syrian Horizons - Low-Poly Citizen Studio".
// The 10 archetypes, flat-shaded materials, loft/chamfer helpers, procedural keffiyeh/taqiyah/limestone textures,
// headwear and hair builders, the full citizen builder (50 parts per figure) and the six baked 30 fps clips
// (Idle, Walk, Jog, Wave, Talk, Sit) are the studio's own code. Only the studio UI, floor and lighting were left out.

export function createCitizens(THREE, renderer) {
  const maxAniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  const texCache = {};
  const state = { eyeStyle: 'clean', wireframe: false, env: 'daylight' };
    const ARCHETYPES = [
      {
        id: 'elder_man', label: 'Abu Ahmad', fullName: 'Abu Ahmad (Elder)', height: 1.72, heads: 7.4,
        gender: 'male', age: 'elder', isRobe: true, outfitStyle: 'bisht', shoeStyle: 'loafer',
        defaults: { skin: '#bc8a62', primary: '#ebe4d6', secondary: '#546148', hwColor: '#a6aab2', headwear: 'keffiyeh_red', hair: 'elder', facial: 'full', prop: 'walking_cane' }
      },
      {
        id: 'man_casual', label: 'Syrian Man', fullName: 'Syrian Man (Street)', height: 1.78, heads: 7.6,
        gender: 'male', age: 'adult', isRobe: false, outfitStyle: 'bomber', shoeStyle: 'sneaker',
        defaults: { skin: '#e4c1a0', primary: '#546148', secondary: '#2f3f56', hwColor: '#22242a', headwear: 'none', hair: 'fade', facial: 'trimmed', prop: 'none' }
      },
      {
        id: 'man_craft', label: 'Shopkeeper', fullName: 'Shopkeeper / Craftsman', height: 1.76, heads: 7.5,
        gender: 'male', age: 'adult', isRobe: false, outfitStyle: 'apron', shoeStyle: 'boot', rolledSleeves: true,
        defaults: { skin: '#d1a47e', primary: '#48637d', secondary: '#c7ae8b', hwColor: '#3b281c', headwear: 'taqiyah', hair: 'elder', facial: 'mustache', prop: 'tea_tray' }
      },
      {
        id: 'man_smart', label: 'Damascus Smart', fullName: 'Damascus Smart Casual', height: 1.80, heads: 7.7,
        gender: 'male', age: 'adult', isRobe: false, outfitStyle: 'shirt', shoeStyle: 'loafer',
        defaults: { skin: '#f0d5be', primary: '#ebe4d6', secondary: '#282a31', hwColor: '#3b281c', headwear: 'none', hair: 'sidepart', facial: 'trimmed', prop: 'phone' }
      },
      {
        id: 'woman_abaya', label: 'Woman (Abaya)', fullName: 'Woman (Abaya & Hijab)', height: 1.65, heads: 7.4,
        gender: 'female', age: 'adult', isRobe: true, outfitStyle: 'abaya', shoeStyle: 'flat',
        defaults: { skin: '#e4c1a0', primary: '#26344a', secondary: '#aa767a', hwColor: '#8f6772', headwear: 'hijab', hair: 'long', facial: 'none', prop: 'handbag' }
      },
      {
        id: 'woman_modern', label: 'Woman (Coat)', fullName: 'Woman (Coat & Hijab)', height: 1.66, heads: 7.5,
        gender: 'female', age: 'adult', isRobe: false, outfitStyle: 'coat', shoeStyle: 'boot',
        defaults: { skin: '#f0d5be', primary: '#c7ae8b', secondary: '#282a31', hwColor: '#8da190', headwear: 'hijab', hair: 'long', facial: 'none', prop: 'bread_bag' }
      },
      {
        id: 'woman_khimar', label: 'Woman (Khimar)', fullName: 'Woman (Long Khimar)', height: 1.63, heads: 7.3,
        gender: 'female', age: 'elder', isRobe: true, outfitStyle: 'khimar_dress', shoeStyle: 'flat',
        defaults: { skin: '#bc8a62', primary: '#26344a', secondary: '#4e2e44', hwColor: '#4e2e44', headwear: 'khimar', hair: 'none', facial: 'none', prop: 'misbaha' }
      },
      {
        id: 'boy_teen', label: 'Teen Boy', fullName: 'Teen Boy (Hoodie)', height: 1.52, heads: 6.7,
        gender: 'male', age: 'teen', isRobe: false, outfitStyle: 'hoodie', shoeStyle: 'sneaker',
        defaults: { skin: '#d1a47e', primary: '#7d262e', secondary: '#2f3f56', hwColor: '#22242a', headwear: 'none', hair: 'curly', facial: 'none', prop: 'backpack' }
      },
      {
        id: 'girl_school', label: 'Schoolgirl', fullName: 'Syrian Schoolgirl', height: 1.36, heads: 6.1,
        gender: 'female', age: 'child', isRobe: true, outfitStyle: 'school_pinafore', shoeStyle: 'maryjane',
        defaults: { skin: '#e4c1a0', primary: '#48637d', secondary: '#ebe4d6', hwColor: '#f1efe9', headwear: 'hijab', hair: 'braids', facial: 'none', prop: 'backpack' }
      },
      {
        id: 'kid_young', label: 'Young Kid', fullName: 'Young Kid (Overalls)', height: 1.08, heads: 5.5,
        gender: 'male', age: 'kid', isRobe: false, outfitStyle: 'overalls', shoeStyle: 'sneaker',
        defaults: { skin: '#d1a47e', primary: '#c2933f', secondary: '#2f3f56', hwColor: '#3b281c', headwear: 'cap', hair: 'curly', facial: 'none', prop: 'football' }
      }
    ];

    const CAM_PRESETS = {
      hero:     { pos: [1.45, 1.34, 2.55], target: [0, 0.88, 0] },
      portrait: { pos: [0.18, 1.56, 0.72], target: [0, 1.50, 0] },
      front:    { pos: [0.00, 1.15, 2.80], target: [0, 0.86, 0] },
      side:     { pos: [2.75, 1.12, 0.00], target: [0, 0.86, 0] },
      back:     { pos: [-0.50, 1.35, -2.65], target: [0, 0.88, 0] },
      feet:     { pos: [0.75, 0.34, 0.95], target: [0, 0.14, 0.04] }
    };

    function makeFlatMat(color, opts = {}) {
      const m = new THREE.MeshStandardMaterial({
        color,
        flatShading: true,
        roughness: opts.roughness ?? 0.88,
        metalness: opts.metalness ?? 0.02,
        wireframe: state.wireframe && !opts.noWire,
        side: opts.side ?? THREE.FrontSide,
        transparent: !!opts.transparent,
        opacity: opts.opacity ?? 1.0,
        map: opts.map ?? null
      });
      return m;
    }

    function superEllipseRadius(a, rx, rz, sq = 0, tFront = 1, tBack = 1) {
      const s = Math.sin(a), c = Math.cos(a);
      const rzEff = c >= 0 ? rz * tFront : rz * tBack;
      if (sq <= 0.001) return { x: s * rx, z: c * rzEff };
      const exp = Math.max(0.28, 1 - sq * 0.52);
      return {
        x: Math.sign(s) * Math.pow(Math.abs(s), exp) * rx,
        z: Math.sign(c) * Math.pow(Math.abs(c), exp) * rzEff
      };
    }

    /** Multi-ring faceted loft with superellipse tailoring & outward CCW winding */
    function loftFaceted(rings, segments = 10, closedTop = false, closedBottom = false) {
      const pos = [], uvs = [], idx = [];
      const nR = rings.length;
      const cols = segments + 1;
      for (let i = 0; i < nR; i++) {
        const r = rings[i];
        const v = i / Math.max(1, nR - 1);
        for (let j = 0; j < cols; j++) {
          const u = j / segments;
          const a = u * Math.PI * 2;
          const p = superEllipseRadius(a, r.rx, r.rz, r.squareness || 0, r.taperFront ?? 1, r.taperBack ?? 1);
          pos.push(p.x + (r.xOffset || 0), r.y, p.z + (r.zOffset || 0));
          uvs.push(u, v);
        }
      }
      for (let i = 0; i < nR - 1; i++) {
        for (let j = 0; j < segments; j++) {
          const i00 = i * cols + j, i01 = i00 + 1, i10 = (i + 1) * cols + j, i11 = i10 + 1;
          idx.push(i00, i01, i11, i00, i11, i10);
        }
      }
      if (closedBottom) {
        const r0 = rings[0];
        const c = pos.length / 3;
        pos.push(r0.xOffset || 0, r0.y, r0.zOffset || 0); uvs.push(0.5, 0.5);
        for (let j = 0; j < segments; j++) idx.push(c, j + 1, j);
      }
      if (closedTop) {
        const rt = rings[nR - 1];
        const ts = (nR - 1) * cols;
        const c = pos.length / 3;
        pos.push(rt.xOffset || 0, rt.y, rt.zOffset || 0); uvs.push(0.5, 0.5);
        for (let j = 0; j < segments; j++) idx.push(c, ts + j, ts + j + 1);
      }
      let geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo = geo.toNonIndexed();
      geo.computeVertexNormals();
      return geo;
    }

    /** Solid thickened arc shell with explicit inner wall, outer wall, top/bottom & side caps */
    function loftArcFaceted(rings, startAngle, endAngle, segs = 12, thickness = 0.008) {
      const pos = [], uvs = [], idx = [];
      const nR = rings.length;
      const cols = segs + 1;
      for (let i = 0; i < nR; i++) {
        const r = rings[i];
        const v = i / Math.max(1, nR - 1);
        for (let j = 0; j < cols; j++) {
          const u = j / segs;
          const a = startAngle + (endAngle - startAngle) * u;
          const p = superEllipseRadius(a, r.rx, r.rz, r.squareness || 0, r.taperFront ?? 1, r.taperBack ?? 1);
          const wave = r.waveAmp ? Math.sin(a * (r.waveFreq || 6)) * r.waveAmp : 0;
          pos.push(p.x + Math.sin(a) * wave + (r.xOffset || 0), r.y, p.z + Math.cos(a) * wave + (r.zOffset || 0));
          uvs.push(u, v);
        }
      }
      const inBase = pos.length / 3;
      for (let i = 0; i < nR; i++) {
        const r = rings[i];
        const v = i / Math.max(1, nR - 1);
        for (let j = 0; j < cols; j++) {
          const u = j / segs;
          const a = startAngle + (endAngle - startAngle) * u;
          const p = superEllipseRadius(a, Math.max(0.005, r.rx - thickness), Math.max(0.005, r.rz - thickness), r.squareness || 0, r.taperFront ?? 1, r.taperBack ?? 1);
          const wave = r.waveAmp ? Math.sin(a * (r.waveFreq || 6)) * r.waveAmp : 0;
          pos.push(p.x + Math.sin(a) * wave + (r.xOffset || 0), r.y, p.z + Math.cos(a) * wave + (r.zOffset || 0));
          uvs.push(u, v);
        }
      }
      // Outer CCW
      for (let i = 0; i < nR - 1; i++) {
        for (let j = 0; j < segs; j++) {
          const i00 = i * cols + j, i01 = i00 + 1, i10 = (i + 1) * cols + j, i11 = i10 + 1;
          idx.push(i00, i01, i11, i00, i11, i10);
        }
      }
      // Inner reversed
      for (let i = 0; i < nR - 1; i++) {
        for (let j = 0; j < segs; j++) {
          const i00 = inBase + i * cols + j, i01 = i00 + 1, i10 = inBase + (i + 1) * cols + j, i11 = i10 + 1;
          idx.push(i00, i11, i01, i00, i10, i11);
        }
      }
      // Bottom & top caps
      for (let j = 0; j < segs; j++) {
        idx.push(j, inBase + j + 1, j + 1, j, inBase + j, inBase + j + 1);
        const t = (nR - 1) * cols + j, bt = inBase + t;
        idx.push(t, t + 1, bt + 1, t, bt + 1, bt);
      }
      // Side edge caps
      for (let i = 0; i < nR - 1; i++) {
        const l0 = i * cols, l1 = (i + 1) * cols;
        idx.push(l0, l1, inBase + l1, l0, inBase + l1, inBase + l0);
        const r0 = i * cols + segs, r1 = (i + 1) * cols + segs;
        idx.push(r0, inBase + r1, r1, r0, inBase + r0, inBase + r1);
      }
      let geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo = geo.toNonIndexed();
      geo.computeVertexNormals();
      return geo;
    }

    /** Crisp beveled box using ExtrudeGeometry */
    function chamferedBox(w, h, d, bevel = 0.006) {
      const b = Math.min(bevel, w * 0.22, h * 0.22, d * 0.22);
      const iw = Math.max(0.002, w - b * 2);
      const ih = Math.max(0.002, h - b * 2);
      const shape = new THREE.Shape();
      shape.moveTo(-iw / 2, -ih / 2);
      shape.lineTo(iw / 2, -ih / 2);
      shape.lineTo(iw / 2, ih / 2);
      shape.lineTo(-iw / 2, ih / 2);
      shape.closePath();
      let geo = new THREE.ExtrudeGeometry(shape, {
        depth: Math.max(0.002, d - b * 2),
        bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1
      });
      geo.center();
      geo = geo.toNonIndexed();
      geo.computeVertexNormals();
      return geo;
    }

    // =========================================================================
    // 4. CRISP CANVAS TEXTURES (KEFFIYEH, TAQIYAH, FOOTBALL, LIMESTONE)
    // =========================================================================
    function finishTex(canvas, rx = 1, ry = 1) {
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, maxAniso);
      if (rx !== 1 || ry !== 1) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
      }
      return t;
    }

    function getKeffiyehTex(variant) {
      const k = `kef_${variant}`;
      if (texCache[k]) return texCache[k];
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const col = variant === 'red' ? '#9e1f24' : '#1a1b1f';
      ctx.fillStyle = '#f2ede2'; ctx.fillRect(0, 0, 256, 256);
      const step = 32;
      ctx.strokeStyle = col; ctx.globalAlpha = 0.65; ctx.lineWidth = 2;
      for (let i = -256; i < 512; i += step) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(i + 256, 0); ctx.lineTo(i, 256); ctx.stroke();
      }
      ctx.fillStyle = col; ctx.globalAlpha = 0.9;
      for (let y = 0; y < 256; y += step) {
        for (let x = 0; x < 256; x += step) {
          ctx.beginPath();
          ctx.moveTo(x + step / 2, y + 8); ctx.lineTo(x + step - 8, y + step / 2);
          ctx.lineTo(x + step / 2, y + step - 8); ctx.lineTo(x + 8, y + step / 2);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.fillRect(0, 12, 256, 6);
      ctx.fillRect(0, 24, 256, 3);
      return (texCache[k] = finishTex(c, 2, 1));
    }

    function getTaqiyahTex() {
      if (texCache.taq) return texCache.taq;
      const c = document.createElement('canvas'); c.width = 256; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f0ebe0'; ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = '#8b7b65'; ctx.lineWidth = 2.5;
      for (let x = 0; x < 256; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x + 12, 74); ctx.lineTo(x + 21, 90);
        ctx.lineTo(x + 12, 106); ctx.lineTo(x + 3, 90);
        ctx.closePath(); ctx.stroke();
      }
      ctx.fillStyle = '#6f604d'; ctx.fillRect(0, 114, 256, 4);
      return (texCache.taq = finishTex(c, 1, 1));
    }

    function getFootballTex() {
      if (texCache.ball) return texCache.ball;
      const c = document.createElement('canvas'); c.width = 256; c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f3f3f0'; ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = '#18181b';
      [[32, 32], [96, 32], [160, 32], [224, 32], [64, 96], [128, 96], [192, 96]].forEach(([x, y]) => {
        ctx.beginPath(); ctx.arc(x, y, 16, 0, Math.PI * 2); ctx.fill();
      });
      return (texCache.ball = finishTex(c, 1, 1));
    }

    function getLimestoneTex() {
      if (texCache.lime) return texCache.lime;
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#d4be9a'; ctx.fillRect(0, 0, 256, 256);
      ctx.strokeStyle = 'rgba(110,88,60,0.25)'; ctx.lineWidth = 3;
      for (let i = 0; i <= 256; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
      }
      return (texCache.lime = finishTex(c, 16, 16));
    }

    function getContactShadowTex() {
      if (texCache.sh) return texCache.sh;
      const c = document.createElement('canvas'); c.width = 128; c.height = 128;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
      g.addColorStop(0.0, 'rgba(0,0,0,0.48)'); g.addColorStop(0.6, 'rgba(0,0,0,0.18)'); g.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
      return (texCache.sh = finishTex(c, 1, 1));
    }

    // =========================================================================
    // 5. SCENE, SOFTBOX PMREM & 3-POINT LIGHTING
    function buildHeadwearAndHair(head, arch, look, headRx, headRy, headRz, shoulderW, chestD) {
      const hwCol = look.hwColor;
      const hairMat = makeFlatMat(hwCol, { roughness: 0.86 });
      const clothMat = makeFlatMat(hwCol, { roughness: 0.90 });

      // 1) HAIRSTYLES (rendered when headwear is none, taqiyah, cap, or peeking under hijab)
      const showHair = look.headwear === 'none' || look.headwear === 'cap' || look.headwear === 'taqiyah';
      if (showHair && look.hair !== 'none') {
        const capGeo = loftFaceted([
          { y: headRy * 0.24, rx: headRx * 1.03, rz: headRz * 1.02 },
          { y: headRy * 0.62, rx: headRx * 1.02, rz: headRz * 1.00 },
          { y: headRy * 1.02, rx: headRx * 0.68, rz: headRz * 0.66 },
          { y: headRy * 1.12, rx: headRx * 0.14, rz: headRz * 0.14 }
        ], 10, true, false);
        if (look.hair === 'elder') {
          const ring = new THREE.Mesh(
            loftArcFaceted([
              { y: -headRy * 0.10, rx: headRx * 1.07, rz: headRz * 1.06 },
              { y: headRy * 0.36, rx: headRx * 1.08, rz: headRz * 1.06 }
            ], 1.25, Math.PI * 2 - 1.25, 10, 0.012),
            hairMat
          );
          ring.castShadow = true; head.add(ring);
        } else {
          const baseCap = new THREE.Mesh(capGeo, hairMat);
          baseCap.castShadow = true; head.add(baseCap);
          // Tapered back wall keeping ears & eyes clear
          const backWall = new THREE.Mesh(
            loftArcFaceted([
              { y: -headRy * 0.42, rx: headRx * 0.96, rz: headRz * 1.04 },
              { y: headRy * 0.32, rx: headRx * 1.07, rz: headRz * 1.06 }
            ], 1.48, Math.PI * 2 - 1.48, 8, 0.014),
            hairMat
          );
          backWall.castShadow = true; head.add(backWall);

          if (look.hair === 'fade') {
            const quiff = new THREE.Mesh(chamferedBox(headRx * 1.32, headRy * 0.38, headRz * 1.25, 0.012), hairMat);
            quiff.position.set(0, headRy * 0.94, headRz * 0.24);
            quiff.rotation.x = -0.22; quiff.castShadow = true; head.add(quiff);
          } else if (look.hair === 'curly') {
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2;
              const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(headRx * 0.42, 0), hairMat);
              puff.position.set(Math.sin(a) * headRx * 0.62, headRy * 0.88 + (i % 2) * 0.012, Math.cos(a) * headRz * 0.56);
              puff.castShadow = true; head.add(puff);
            }
          } else if (look.hair === 'sidepart') {
            const part = new THREE.Mesh(chamferedBox(headRx * 1.46, headRy * 0.26, headRz * 1.18, 0.010), hairMat);
            part.position.set(0.01, headRy * 0.88, headRz * 0.14);
            part.rotation.z = -0.14; part.castShadow = true; head.add(part);
          } else if (look.hair === 'long') {
            const sweep = new THREE.Mesh(
              loftArcFaceted([
                { y: -headRy * 1.28, rx: headRx * 1.22, rz: headRz * 1.18 },
                { y: headRy * 0.20, rx: headRx * 1.09, rz: headRz * 1.08 }
              ], 1.48, Math.PI * 2 - 1.48, 10, 0.018),
              hairMat
            );
            sweep.castShadow = true; head.add(sweep);
          } else if (look.hair === 'ponytail') {
            const band = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 6, 10), makeFlatMat(look.primary));
            band.position.set(0, headRy * 0.35, -headRz * 1.08); head.add(band);
            const tail = new THREE.Mesh(loftFaceted([
              { y: -headRy * 0.95, rx: 0.028, rz: 0.028, zOffset: -0.05 },
              { y: -headRy * 0.32, rx: 0.038, rz: 0.034, zOffset: -0.03 },
              { y: 0, rx: 0.024, rz: 0.024, zOffset: 0 }
            ], 8, true, true), hairMat);
            tail.position.set(0, headRy * 0.32, -headRz * 1.12);
            tail.castShadow = true; head.add(tail);
          } else if (look.hair === 'braids') {
            const ribMat = makeFlatMat(look.primary, { roughness: 0.7 });
            [-1, 1].forEach((s) => {
              const braid = new THREE.Mesh(chamferedBox(0.034, headRy * 1.65, 0.034, 0.008), hairMat);
              braid.position.set(s * (headRx + 0.018), -headRy * 0.56, headRz * 0.16);
              braid.rotation.z = s * 0.10; braid.castShadow = true; head.add(braid);
              const bow = new THREE.Mesh(chamferedBox(0.044, 0.018, 0.042, 0.004), ribMat);
              bow.position.set(s * (headRx + 0.028), -headRy * 1.24, headRz * 0.22);
              head.add(bow);
            });
          }
        }
      }

      // 2) HEADWEAR (open-front always uses startAngle = +openHalf, endAngle = 2*PI - openHalf!)
      if (look.headwear === 'keffiyeh_red' || look.headwear === 'keffiyeh_black') {
        const kefMat = makeFlatMat('#ffffff', {
          map: getKeffiyehTex(look.headwear === 'keffiyeh_red' ? 'red' : 'black'),
          roughness: 0.90
        });
        // Crown cap
        const crown = new THREE.Mesh(loftFaceted([
          { y: headRy * 0.36, rx: headRx + 0.018, rz: headRz + 0.018 },
          { y: headRy * 0.84, rx: headRx * 0.94, rz: headRz * 0.92 },
          { y: headRy * 1.16, rx: headRx * 0.35, rz: headRz * 0.35 }
        ], 12, true, false), kefMat);
        crown.castShadow = true; head.add(crown);

        // Crisp forehead brow band pitched slightly back strictly ABOVE eyebrows
        const band = new THREE.Mesh(
          loftArcFaceted([
            { y: headRy * 0.34, rx: headRx + 0.022, rz: headRz + 0.024 },
            { y: headRy * 0.54, rx: headRx + 0.021, rz: headRz + 0.022 }
          ], -1.05, 1.05, 10, 0.009),
          kefMat
        );
        head.add(band);

        // 120° wide open-front side & back drape flaring cleanly outside shoulders
        const drape = new THREE.Mesh(
          loftArcFaceted([
            { y: -headRy * 1.85, rx: shoulderW + 0.032, rz: chestD + 0.048, zOffset: -0.015, waveAmp: 0.008, waveFreq: 6 },
            { y: -headRy * 0.95, rx: headRx + 0.056, rz: headRz + 0.046, zOffset: -0.010, waveAmp: 0.006, waveFreq: 6 },
            { y: headRy * 0.02, rx: headRx + 0.028, rz: headRz + 0.024 },
            { y: headRy * 0.52, rx: headRx + 0.022, rz: headRz + 0.020 }
          ], 1.05, Math.PI * 2 - 1.05, 16, 0.008),
          kefMat
        );
        drape.castShadow = true; head.add(drape);

        // Double-ring black octagonal Agal + back cord tails
        const agalMat = makeFlatMat('#141518', { roughness: 0.88 });
        [0, 0.021].forEach((dy) => {
          const ag = new THREE.Mesh(new THREE.TorusGeometry(headRx + 0.022, 0.011, 6, 12), agalMat);
          ag.scale.set(1.0, (headRz + 0.022) / (headRx + 0.022), 1.0);
          ag.rotation.x = Math.PI / 2 - 0.14;
          ag.position.set(0, headRy * 0.58 + dy, -0.006);
          head.add(ag);
        });
        [-0.026, 0.026].forEach((tx) => {
          const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.004, headRy * 0.88, 6), agalMat);
          cord.position.set(tx, headRy * 0.16, -(headRz + 0.036));
          cord.rotation.x = 0.14; head.add(cord);
        });
      } else if (look.headwear === 'hijab' || look.headwear === 'khimar') {
        const isKhimar = look.headwear === 'khimar';
        const hMat = makeFlatMat(hwCol, { roughness: 0.90 });
        const innerMat = makeFlatMat(new THREE.Color(hwCol).offsetHSL(0, 0, -0.14), { roughness: 0.94 });
        const goldMat = makeFlatMat('#d4af37', { metalness: 0.85, roughness: 0.25 });

        // Subtle inner underscarf (bonnet) peeking across forehead strictly above brows
        const bonnet = new THREE.Mesh(
          loftArcFaceted([
            { y: headRy * 0.36, rx: headRx + 0.012, rz: headRz + 0.012 },
            { y: headRy * 0.56, rx: headRx + 0.011, rz: headRz + 0.011 }
          ], -0.92, 0.92, 10, 0.006),
          innerMat
        );
        head.add(bonnet);

        // Generous wide-oval outer wrap hood (zero clipping!)
        const hood = new THREE.Mesh(
          loftArcFaceted([
            { y: -headRy * 0.82, rx: headRx + 0.032, rz: headRz + 0.032 },
            { y: -headRy * 0.05, rx: headRx + 0.026, rz: headRz + 0.026 },
            { y: headRy * 0.46, rx: headRx + 0.024, rz: headRz + 0.024 },
            { y: headRy * 0.96, rx: headRx * 0.88, rz: headRz * 0.88 }
          ], 0.92, Math.PI * 2 - 0.92, 14, 0.009),
          hMat
        );
        hood.castShadow = true; head.add(hood);

        const crown = new THREE.Mesh(loftFaceted([
          { y: headRy * 0.46, rx: headRx + 0.023, rz: headRz + 0.023 },
          { y: headRy * 0.96, rx: headRx * 0.88, rz: headRz * 0.88 },
          { y: headRy * 1.18, rx: headRx * 0.30, rz: headRz * 0.30 }
        ], 10, true, false), hMat);
        crown.castShadow = true; head.add(crown);

        if (isKhimar) {
          // Pointed long Khimar cape with subtle gold border trim
          const cape = new THREE.Mesh(loftFaceted([
            { y: -headRy * 3.15, rx: shoulderW * 1.24, rz: chestD * 1.56, squareness: 0.25 },
            { y: -headRy * 1.85, rx: shoulderW * 1.06, rz: chestD * 1.26 },
            { y: -headRy * 0.78, rx: headRx + 0.030, rz: headRz + 0.030 }
          ], 12, false, false), hMat);
          cape.castShadow = true; head.add(cape);
          const trim = new THREE.Mesh(loftFaceted([
            { y: -headRy * 3.20, rx: shoulderW * 1.255, rz: chestD * 1.575, squareness: 0.25 },
            { y: -headRy * 3.10, rx: shoulderW * 1.245, rz: chestD * 1.565, squareness: 0.25 }
          ], 12, false, false), goldMat);
          head.add(trim);
        } else {
          // Tailored layered neck/chest scarf drape + tiny gold hijab pin on left (+X)
          const wrap = new THREE.Mesh(loftFaceted([
            { y: -headRy * 1.32, rx: headRx * 1.06, rz: headRz * 1.08, zOffset: 0.004 },
            { y: -headRy * 0.78, rx: headRx + 0.026, rz: headRz + 0.024 }
          ], 10, false, false), hMat);
          wrap.castShadow = true; head.add(wrap);
          const tail = new THREE.Mesh(chamferedBox(headRx * 0.92, headRy * 1.12, 0.022, 0.006), hMat);
          tail.position.set(headRx * 0.34, -headRy * 1.48, headRz * 0.92);
          tail.rotation.set(-0.22, -0.18, 0.14); tail.castShadow = true; head.add(tail);
          const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.0085, 0), goldMat);
          pin.position.set(headRx * 0.74, -headRy * 0.56, headRz * 0.88); head.add(pin);
        }
      } else if (look.headwear === 'taqiyah') {
        const cap = new THREE.Mesh(loftFaceted([
          { y: headRy * 0.44, rx: headRx + 0.012, rz: headRz + 0.012 },
          { y: headRy * 0.88, rx: headRx + 0.008, rz: headRz + 0.008 },
          { y: headRy * 1.02, rx: headRx * 0.58, rz: headRz * 0.58 }
        ], 10, true, false), makeFlatMat('#ffffff', { map: getTaqiyahTex(), roughness: 0.92 }));
        cap.castShadow = true; head.add(cap);
      } else if (look.headwear === 'cap') {
        const cMat = makeFlatMat(look.primary, { roughness: 0.82 });
        const crown = new THREE.Mesh(loftFaceted([
          { y: headRy * 0.38, rx: headRx + 0.014, rz: headRz + 0.014 },
          { y: headRy * 0.86, rx: headRx * 0.92, rz: headRz * 0.92 },
          { y: headRy * 1.12, rx: headRx * 0.25, rz: headRz * 0.25 }
        ], 10, true, false), cMat);
        crown.castShadow = true; head.add(crown);
        const brim = new THREE.Mesh(chamferedBox(headRx * 1.56, 0.014, headRz * 0.96, 0.004), cMat);
        brim.position.set(0, headRy * 0.38, headRz + 0.036);
        brim.rotation.x = 0.08; brim.castShadow = true; head.add(brim);
        const btn = new THREE.Mesh(new THREE.OctahedronGeometry(0.011, 0), makeFlatMat(look.secondary));
        btn.position.set(0, headRy * 1.13, 0); head.add(btn);
      }
    }

    // =========================================================================
    // 7. FULL STYLIZED LOW-POLY CITIZEN BUILDER (10 ARCHETYPES + 9 PROPS)
    // =========================================================================
    function buildCitizen(arch, look, isExport = false) {
      const H = arch.height;
      const isKid = arch.age === 'kid';
      const isChild = arch.age === 'child' || isKid;
      const isFemale = arch.gender === 'female';
      const headH = H / arch.heads;

      const headRy = headH * 0.49;
      const headRx = headRy * 0.78;
      const headRz = headRy * 0.88;
      const thighLen = H * (isKid ? 0.21 : isChild ? 0.225 : 0.238);
      const shinLen = H * (isKid ? 0.19 : isChild ? 0.205 : 0.215);
      const ankleH = H * 0.042;
      const hipY = thighLen + shinLen + ankleH;
      const pelvisH = H * 0.072;
      const spineH = H * 0.138;
      const chestH = H * 0.155;
      const neckH = H * 0.056;

      const shoulderHalfW = H * (isFemale ? 0.106 : isKid ? 0.118 : 0.124);
      const chestD = H * 0.068;
      const hipW = H * (isFemale ? 0.100 : 0.092);
      const hipOffsetX = hipW * 0.50;

      const skinMat = makeFlatMat(look.skin, { roughness: 0.78 });
      const priMat = makeFlatMat(look.primary, { roughness: 0.90 });
      const secMat = makeFlatMat(look.secondary, { roughness: 0.90 });
      const trimMat = makeFlatMat('#262830', { roughness: 0.84 });
      const goldMat = makeFlatMat('#d4af37', { metalness: 0.85, roughness: 0.25 });
      const shoeMat = makeFlatMat('#282a30', { roughness: 0.56 });
      const soleMat = makeFlatMat('#ece9e2', { roughness: 0.90 });
      const beltMat = makeFlatMat('#4a3322', { roughness: 0.55 });
      const facialMat = makeFlatMat(arch.age === 'elder' ? '#a6aab2' : look.hwColor, { roughness: 0.86 });

      const root = new THREE.Group();
      root.name = `CharacterRoot_${arch.id}`;

      const hips = new THREE.Group(); hips.name = 'Hips'; hips.position.y = hipY; root.add(hips);
      const spine = new THREE.Group(); spine.name = 'Spine'; spine.position.y = pelvisH * 0.65; hips.add(spine);
      const chest = new THREE.Group(); chest.name = 'Chest'; chest.position.y = spineH; spine.add(chest);

      // 1) GARMENTS: Full-length continuous robe vs Two-piece tailored outfit
      if (arch.isRobe) {
        const hemY = -(hipY - ankleH * 0.78) - pelvisH * 0.65;
        const robe = new THREE.Mesh(loftFaceted([
          { y: hemY, rx: hipW * 1.62, rz: chestD * 1.56, squareness: 0.20 },
          { y: hemY * 0.45, rx: hipW * 1.28, rz: chestD * 1.24, squareness: 0.22 },
          { y: 0, rx: hipW * 1.06, rz: chestD * 1.02, squareness: 0.30 },
          { y: spineH + chestH * 0.76, rx: shoulderHalfW * 1.02, rz: chestD * 1.08, squareness: 0.38 },
          { y: spineH + chestH * 1.02, rx: headRx * 0.58, rz: headRz * 0.56 }
        ], 12, true, true), priMat);
        robe.castShadow = true; robe.receiveShadow = true; spine.add(robe);

        // Dark recessed inner hem cap (prevents hollow view from low angles)
        const innerCap = new THREE.Mesh(new THREE.CircleGeometry(hipW * 1.56, 12).rotateX(Math.PI / 2), makeFlatMat('#18181d'));
        innerCap.position.y = hemY + 0.008; spine.add(innerCap);

        if (arch.outfitStyle === 'bisht') {
          // Open gold-trimmed wool Bisht/Vest layered on shoulders
          const bisht = new THREE.Mesh(loftArcFaceted([
            { y: hemY * 0.68, rx: hipW * 1.48, rz: chestD * 1.42, squareness: 0.25 },
            { y: spineH + chestH * 0.80, rx: shoulderHalfW * 1.08, rz: chestD * 1.15, squareness: 0.38 }
          ], 0.52, Math.PI * 2 - 0.52, 12, 0.014), secMat);
          bisht.castShadow = true; spine.add(bisht);
          // Gold embroidered placket & buttons
          const placket = new THREE.Mesh(chamferedBox(0.036, chestH * 0.85, 0.012, 0.003), goldMat);
          placket.position.set(0, spineH + chestH * 0.45, chestD * 1.08); spine.add(placket);
        } else if (arch.outfitStyle === 'abaya') {
          // Subtle gold lapel trim
          [-0.04, 0.04].forEach((tx) => {
            const tr = new THREE.Mesh(chamferedBox(0.016, Math.abs(hemY) + chestH, 0.014, 0.002), goldMat);
            tr.position.set(tx, (hemY + chestH) / 2 + 0.14, chestD * 1.25); spine.add(tr);
          });
        } else if (arch.outfitStyle === 'school_pinafore') {
          // Crisp white shirt placket + Peter Pan collar
          const shirt = new THREE.Mesh(chamferedBox(shoulderHalfW * 0.88, chestH * 0.72, 0.024, 0.004), secMat);
          shirt.position.set(0, spineH + chestH * 0.58, chestD * 1.02); spine.add(shirt);
        }
      } else {
        // Two-piece outfit: sculpted pelvis + 3D belt + metallic buckle + tailored torso
        const pelvis = new THREE.Mesh(loftFaceted([
          { y: -pelvisH * 0.55, rx: hipW * 0.96, rz: chestD * 0.96, squareness: 0.35 },
          { y: pelvisH * 0.55, rx: hipW * 0.98, rz: chestD * 0.98, squareness: 0.35 }
        ], 10, true, true), secMat);
        pelvis.castShadow = true; hips.add(pelvis);

        // Leather belt + metallic buckle
        const belt = new THREE.Mesh(loftFaceted([
          { y: pelvisH * 0.36, rx: hipW * 1.02, rz: chestD * 1.03, squareness: 0.38 },
          { y: pelvisH * 0.62, rx: hipW * 1.02, rz: chestD * 1.03, squareness: 0.38 }
        ], 10, false, false), beltMat);
        hips.add(belt);
        const buckle = new THREE.Mesh(chamferedBox(0.036, 0.028, 0.014, 0.003), goldMat);
        buckle.position.set(0, pelvisH * 0.49, chestD * 1.06); hips.add(buckle);

        const lowerHem = arch.outfitStyle === 'coat' ? -hipY * 0.34 : -pelvisH * 0.14;
        const torso = new THREE.Mesh(loftFaceted([
          { y: lowerHem, rx: hipW * (arch.outfitStyle === 'coat' ? 1.24 : 1.06), rz: chestD * 1.08, squareness: 0.36 },
          { y: spineH * 0.60, rx: hipW * 0.98, rz: chestD * 1.00, squareness: 0.36 },
          { y: spineH + chestH * 0.78, rx: shoulderHalfW * 1.02, rz: chestD * 1.08, squareness: 0.40 },
          { y: spineH + chestH * 1.02, rx: headRx * 0.58, rz: headRz * 0.56 }
        ], 10, true, true), priMat);
        torso.castShadow = true; torso.receiveShadow = true; spine.add(torso);

        if (arch.outfitStyle === 'apron') {
          const ap = new THREE.Mesh(chamferedBox(hipW * 1.56, spineH + chestH * 0.72, 0.022, 0.005), secMat);
          ap.position.set(0, spineH * 0.55, chestD * 1.08); ap.castShadow = true; spine.add(ap);
          const pkt = new THREE.Mesh(chamferedBox(hipW * 0.85, 0.09, 0.016, 0.003), makeFlatMat('#a89070'));
          pkt.position.set(0, spineH * 0.25, chestD * 1.20); spine.add(pkt);
        } else if (arch.outfitStyle === 'bomber' || arch.outfitStyle === 'hoodie') {
          const zip = new THREE.Mesh(chamferedBox(0.014, spineH + chestH * 0.68, 0.012, 0.002), goldMat);
          zip.position.set(0, spineH * 0.62, chestD * 1.09); spine.add(zip);
          if (arch.outfitStyle === 'hoodie') {
            const hoodBack = new THREE.Mesh(chamferedBox(shoulderHalfW * 1.25, 0.14, 0.09, 0.018), priMat);
            hoodBack.position.set(0, chestH * 0.86, -chestD * 1.08); chest.add(hoodBack);
          }
        } else if (arch.outfitStyle === 'overalls') {
          const bib = new THREE.Mesh(chamferedBox(hipW * 1.22, chestH * 0.82, 0.024, 0.006), secMat);
          bib.position.set(0, spineH * 0.78, chestD * 1.06); spine.add(bib);
          [-0.045, 0.045].forEach((bx) => {
            const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.008, 6).rotateX(Math.PI / 2), goldMat);
            btn.position.set(bx, spineH + chestH * 0.42, chestD * 1.18); spine.add(btn);
          });
        }
      }

      // Tailored collar ring
      const collar = new THREE.Mesh(new THREE.TorusGeometry(headRx * 0.56, 0.012, 6, 10), priMat);
      collar.rotation.x = Math.PI / 2; collar.position.y = chestH * 0.98; chest.add(collar);

      // 2) NECK (deeply seated into chest & head cranium)
      const neck = new THREE.Group(); neck.name = 'Neck';
      neck.position.set(0, chestH, -0.008); chest.add(neck);
      const neckMesh = new THREE.Mesh(loftFaceted([
        { y: -neckH * 0.42, rx: headRx * 0.48, rz: headRz * 0.44 },
        { y: neckH * 0.92, rx: headRx * 0.42, rz: headRz * 0.39 }
      ], 8, true, true), skinMat);
      neck.add(neckMesh);

      // 3) STYLIZED LOW-POLY HEAD & FACE
      const head = new THREE.Group(); head.name = 'Head';
      head.position.set(0, neckH * 0.72, 0.008); neck.add(head);

      const headGeo = loftFaceted([
        { y: -headRy * 0.92, rx: headRx * 0.46, rz: headRz * 0.52, squareness: 0.25 },
        { y: -headRy * 0.52, rx: headRx * 0.78, rz: headRz * 0.80, squareness: 0.22 },
        { y: -headRy * 0.04, rx: headRx * 0.98, rz: headRz * 0.96, squareness: 0.20 },
        { y: headRy * 0.46, rx: headRx * 1.00, rz: headRz * 0.98, squareness: 0.16 },
        { y: headRy * 0.86, rx: headRx * 0.78, rz: headRz * 0.76 },
        { y: headRy * 1.04, rx: headRx * 0.30, rz: headRz * 0.30 }
      ], 10, true, true);
      const headMesh = new THREE.Mesh(headGeo, skinMat);
      headMesh.castShadow = true; headMesh.receiveShadow = true; head.add(headMesh);

      // Ears (hidden only under full headwear)
      if (!['keffiyeh_red', 'keffiyeh_black', 'hijab', 'khimar'].includes(look.headwear)) {
        [-1, 1].forEach((s) => {
          const ear = new THREE.Mesh(chamferedBox(0.014, headRy * 0.36, headRz * 0.24, 0.003), skinMat);
          ear.position.set(s * (headRx * 0.98), headRy * 0.02, -0.008);
          ear.rotation.z = s * -0.14; head.add(ear);
        });
      }

      // Tasteful crisp low-poly nose prism
      const nose = new THREE.Mesh(chamferedBox(headRx * 0.22, headRy * 0.28, headRz * 0.26, 0.004), skinMat);
      nose.position.set(0, -headRy * 0.08, headRz * 0.92);
      nose.rotation.x = -0.22; head.add(nose);

      // Eyes (Clean vs Expressive)
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(0, headRy * 0.12, headRz * 0.93);
      head.add(eyeGroup);
      const eyeOffX = headRx * 0.40;
      [-1, 1].forEach((s) => {
        if (look.eyeStyle === 'expressive') {
          const scl = new THREE.Mesh(chamferedBox(0.026, 0.018, 0.006, 0.002), makeFlatMat('#f5f3ee', { roughness: 0.25 }));
          scl.position.set(s * eyeOffX, 0, 0); eyeGroup.add(scl);
          const iris = new THREE.Mesh(chamferedBox(0.014, 0.014, 0.008, 0.002), makeFlatMat('#1e1612', { roughness: 0.12 }));
          iris.position.set(s * eyeOffX, 0, 0.002); eyeGroup.add(iris);
          const speck = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.003), makeFlatMat('#ffffff', { roughness: 0.1, noWire: true }));
          speck.position.set(s * eyeOffX + 0.003, 0.003, 0.006); eyeGroup.add(speck);
        } else {
          const cap = new THREE.Mesh(chamferedBox(0.016, 0.021, 0.009, 0.003), makeFlatMat('#1a1412', { roughness: 0.15 }));
          cap.position.set(s * eyeOffX, 0, 0); eyeGroup.add(cap);
          const speck = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.003), makeFlatMat('#ffffff', { roughness: 0.1, noWire: true }));
          speck.position.set(s * eyeOffX + 0.003, 0.004, 0.005); eyeGroup.add(speck);
        }
        // Eyebrow bar
        const brow = new THREE.Mesh(chamferedBox(0.032, isFemale ? 0.006 : 0.009, 0.008, 0.002), facialMat);
        brow.position.set(s * eyeOffX, headRy * 0.28, headRz * 0.94);
        brow.rotation.z = s * -0.06; head.add(brow);
      });

      // Subtle blush facets on kids
      if (isChild) {
        const blushMat = makeFlatMat('#d9847c', { roughness: 0.9 });
        [-1, 1].forEach((s) => {
          const bl = new THREE.Mesh(new THREE.CircleGeometry(0.012, 3), blushMat);
          bl.position.set(s * headRx * 0.54, -headRy * 0.14, headRz * 0.90);
          bl.rotation.y = s * 0.34; head.add(bl);
        });
      }

      // Mouth wedge (pulses subtly in Talk)
      const lipCol = new THREE.Color(look.skin).lerp(new THREE.Color('#964b47'), 0.45);
      const mouthMesh = new THREE.Mesh(chamferedBox(0.036, isFemale ? 0.011 : 0.008, 0.008, 0.002), makeFlatMat(lipCol, { roughness: 0.7 }));
      mouthMesh.position.set(0, -headRy * 0.44, headRz * 0.84);
      head.add(mouthMesh);

      // Facial Hair (zero clipping with nose/mouth)
      if (arch.gender === 'male' && look.facial !== 'none') {
        const stache = new THREE.Mesh(chamferedBox(0.056, 0.014, 0.016, 0.003), facialMat);
        stache.position.set(0, -headRy * 0.30, headRz * 0.88); head.add(stache);
        if (look.facial === 'trimmed' || look.facial === 'full') {
          const bH = look.facial === 'full' ? headRy * 0.56 : headRy * 0.30;
          const beard = new THREE.Mesh(loftFaceted([
            { y: -headRy * (look.facial === 'full' ? 1.08 : 0.92), rx: headRx * 0.56, rz: headRz * 0.56 },
            { y: -headRy * (0.92 - bH / headRy), rx: headRx * 0.84, rz: headRz * 0.86 }
          ], 8, true, true), facialMat);
          beard.position.set(0, -0.008, 0.006); beard.castShadow = true; head.add(beard);
        }
      }

      buildHeadwearAndHair(head, arch, look, headRx, headRy, headRz, shoulderHalfW, chestD);

      // 4) ARMS (seamless chamfered shoulder caps + elbow caps + sculpted mittens)
      const upperArmL = H * 0.165, forearmL = H * 0.145, armR = H * 0.030;
      const makeArm = (side) => {
        const s = side === 'L' ? 1 : -1;
        const sh = new THREE.Group(); sh.name = `Shoulder_${side}`;
        sh.position.set(s * (shoulderHalfW - 0.012), chestH * 0.82, 0);
        chest.add(sh);

        const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(armR * 1.05, 0), priMat);
        cap.castShadow = true; sh.add(cap);
        const ua = new THREE.Mesh(loftFaceted([
          { y: -upperArmL, rx: armR * 0.86, rz: armR * 0.86 },
          { y: 0, rx: armR * 1.02, rz: armR * 1.02 }
        ], 8, true, true), priMat);
        ua.castShadow = true; sh.add(ua);

        const faPivot = new THREE.Group(); faPivot.name = `Forearm_${side}`;
        faPivot.position.y = -upperArmL; sh.add(faPivot);
        faPivot.add(new THREE.Mesh(new THREE.DodecahedronGeometry(armR * 0.88, 0), arch.rolledSleeves ? skinMat : priMat));
        const faMat = arch.rolledSleeves ? skinMat : priMat;
        const fa = new THREE.Mesh(loftFaceted([
          { y: -forearmL, rx: armR * 0.68, rz: armR * 0.68 },
          { y: 0, rx: armR * 0.86, rz: armR * 0.86 }
        ], 8, true, true), faMat);
        fa.castShadow = true; faPivot.add(fa);

        const hand = new THREE.Group(); hand.name = `Hand_${side}`;
        hand.position.y = -forearmL; faPivot.add(hand);
        const palm = new THREE.Mesh(chamferedBox(armR * 1.25, armR * 1.85, armR * 0.85, 0.006), skinMat);
        palm.position.y = -armR * 0.90; palm.castShadow = true; hand.add(palm);
        const thumb = new THREE.Mesh(chamferedBox(armR * 0.44, armR * 0.95, armR * 0.46, 0.004), skinMat);
        thumb.position.set(s * -armR * 0.72, -armR * 0.72, armR * 0.25);
        thumb.rotation.z = s * 0.42; hand.add(thumb);

        // Attach right/left hand props
        if (side === 'R') {
          if (look.prop === 'walking_cane') {
            const caneH = hipY + 0.02;
            const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.009, caneH, 7), makeFlatMat('#4a3222', { roughness: 0.55 }));
            shaft.position.set(0, -caneH / 2 + 0.02, 0.02); shaft.castShadow = true; hand.add(shaft);
            const handle = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.011, 6, 8, Math.PI), goldMat);
            handle.position.set(0, 0.02, 0.052); handle.rotation.y = Math.PI / 2; hand.add(handle);
          } else if (look.prop === 'misbaha') {
            const beads = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.005, 6, 12), makeFlatMat('#6b3b1e', { roughness: 0.4 }));
            beads.position.set(0, -0.06, 0.015); hand.add(beads);
          } else if (look.prop === 'tea_tray') {
            const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.125, 0.014, 12), goldMat);
            tray.position.set(0.02, -0.02, 0.12); tray.castShadow = true; hand.add(tray);
            [-0.045, 0.045].forEach((cx) => {
              const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.044, 8), makeFlatMat('#d97706', { roughness: 0.2, transparent: true, opacity: 0.8 }));
              cup.position.set(0.02 + cx, 0.01, 0.12); hand.add(cup);
            });
          } else if (look.prop === 'coffee') {
            const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.022, 0.095, 8), makeFlatMat('#f1efe9', { roughness: 0.7 }));
            cup.position.set(0, -0.04, 0.03); hand.add(cup);
            const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.025, 0.042, 8), makeFlatMat('#a8845a'));
            sleeve.position.set(0, -0.04, 0.03); hand.add(sleeve);
          } else if (look.prop === 'phone') {
            const ph = new THREE.Mesh(chamferedBox(0.046, 0.088, 0.010, 0.002), makeFlatMat('#18181b', { roughness: 0.3 }));
            ph.position.set(0, -0.03, 0.032); hand.add(ph);
            const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.038, 0.072), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
            scr.position.set(0, -0.03, 0.038); hand.add(scr);
          }
        }
        if (side === 'L') {
          if (look.prop === 'bread_bag') {
            const bag = new THREE.Mesh(chamferedBox(0.09, 0.22, 0.22, 0.008), makeFlatMat('#c4a47c', { roughness: 0.9 }));
            bag.position.set(0.02, -0.18, 0.02); bag.castShadow = true; hand.add(bag);
            const pita = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.012, 8).rotateZ(Math.PI / 2), makeFlatMat('#e0c088'));
            pita.position.set(0.02, -0.06, 0.03); hand.add(pita);
          } else if (look.prop === 'handbag') {
            const hb = new THREE.Mesh(chamferedBox(0.075, 0.19, 0.22, 0.010), makeFlatMat('#5c3926', { roughness: 0.55 }));
            hb.position.set(0.03, -0.16, 0.02); hb.castShadow = true; hand.add(hb);
            const clasp = new THREE.Mesh(chamferedBox(0.012, 0.026, 0.028, 0.002), goldMat);
            clasp.position.set(0.07, -0.12, 0.02); hand.add(clasp);
          }
        }
      };
      makeArm('L'); makeArm('R');

      // 5) BACKPACK & FOOTBALL
      if (look.prop === 'backpack') {
        const bp = new THREE.Mesh(chamferedBox(shoulderHalfW * 1.48, chestH * 1.45, 0.13, 0.016), makeFlatMat(arch.id === 'girl_school' ? '#aa767a' : '#2f3f56', { roughness: 0.85 }));
        bp.position.set(0, chestH * 0.42, -chestD * 1.75); bp.castShadow = true; chest.add(bp);
        const pouch = new THREE.Mesh(chamferedBox(shoulderHalfW * 1.12, chestH * 0.72, 0.05, 0.010), makeFlatMat('#262830'));
        pouch.position.set(0, chestH * 0.18, -chestD * 2.55); chest.add(pouch);
      } else if (look.prop === 'football') {
        const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.105, 1), makeFlatMat('#ffffff', { map: getFootballTex(), roughness: 0.5 }));
        ball.position.set(hipW * 1.55, 0.105, 0.16); ball.castShadow = true; root.add(ball);
      }

      // 6) LEGS & MULTI-PART SHOES (bottoms strictly flush at Y = 0.000)
      const legR = H * 0.036;
      const makeLeg = (side) => {
        const s = side === 'L' ? 1 : -1;
        const thigh = new THREE.Group(); thigh.name = `Thigh_${side}`;
        thigh.position.set(s * hipOffsetX, 0, 0); hips.add(thigh);
        const thMesh = new THREE.Mesh(loftFaceted([
          { y: -thighLen, rx: legR * 0.88, rz: legR * 0.88 },
          { y: 0, rx: legR * 1.12, rz: legR * 1.12 }
        ], 8, true, true), secMat);
        if (!arch.isRobe) thMesh.castShadow = true; thigh.add(thMesh);

        const shin = new THREE.Group(); shin.name = `Shin_${side}`;
        shin.position.y = -thighLen; thigh.add(shin);
        shin.add(new THREE.Mesh(new THREE.DodecahedronGeometry(legR * 0.88, 0), secMat));
        const shMesh = new THREE.Mesh(loftFaceted([
          { y: -shinLen, rx: legR * 0.68, rz: legR * 0.68 },
          { y: 0, rx: legR * 0.88, rz: legR * 0.88 }
        ], 8, true, true), secMat);
        shMesh.castShadow = true; shin.add(shMesh);

        const foot = new THREE.Group(); foot.name = `Foot_${side}`;
        foot.position.y = -shinLen; shin.add(foot);
        const fL = H * 0.145, fW = legR * 1.72;
        const sole = new THREE.Mesh(chamferedBox(fW, ankleH * 0.36, fL, 0.004), soleMat);
        sole.position.set(0, -ankleH + ankleH * 0.18, fL * 0.24); sole.castShadow = true; foot.add(sole);
        const upper = new THREE.Mesh(chamferedBox(fW * 0.90, ankleH * 0.66, fL * 0.84, 0.008), arch.shoeStyle === 'boot' ? beltMat : shoeMat);
        upper.position.set(0, -ankleH + ankleH * 0.66, fL * 0.20); upper.castShadow = true; foot.add(upper);
        const toe = new THREE.Mesh(chamferedBox(fW * 0.86, ankleH * 0.38, fL * 0.26, 0.006), soleMat);
        toe.position.set(0, -ankleH + ankleH * 0.44, fL * 0.54); foot.add(toe);
      };
      makeLeg('L'); makeLeg('R');

      if (!isExport) {
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(H * 0.46, H * 0.46), new THREE.MeshBasicMaterial({ map: getContactShadowTex(), transparent: true, depthWrite: false }));
        sh.rotation.x = -Math.PI / 2; sh.position.y = 0.003; sh.name = 'ContactShadow';
        root.add(sh);
      }

      return { root, clips: buildClips(hipY, arch.isRobe), meta: { eyeGroup, mouthMesh } };
    }

    // =========================================================================
    // 8. 6 BAKED 30 FPS ANIMATION CLIPS (VERIFIED RIGHT-HANDED SIGNS)
    // =========================================================================
    function makeClip(name, duration, sampleFn, bones, fps = 30) {
      const steps = Math.round(duration * fps);
      const times = [], hipPos = [], qData = {};
      bones.forEach((b) => { qData[b] = []; });
      const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'XYZ');
      for (let i = 0; i <= steps; i++) {
        const t = i / steps; times.push(t * duration);
        const pose = sampleFn(t);
        hipPos.push(pose.hipPos[0], pose.hipPos[1], pose.hipPos[2]);
        bones.forEach((b) => {
          const r = pose.rot[b] || [0, 0, 0];
          e.set(r[0], r[1], r[2]); q.setFromEuler(e);
          qData[b].push(q.x, q.y, q.z, q.w);
        });
      }
      const tracks = [new THREE.VectorKeyframeTrack('Hips.position', times, hipPos)];
      bones.forEach((b) => tracks.push(new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, qData[b])));
      return new THREE.AnimationClip(name, duration, tracks);
    }

    function buildClips(hipY, isRobe) {
      const bones = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'Shoulder_L', 'Forearm_L', 'Hand_L', 'Shoulder_R', 'Forearm_R', 'Hand_R', 'Thigh_L', 'Shin_L', 'Foot_L', 'Thigh_R', 'Shin_R', 'Foot_R'];
      const walkA = isRobe ? 0.16 : 0.46;
      const jogA = isRobe ? 0.28 : 0.68;
      return [
        makeClip('Idle', 3.2, (t) => {
          const a = t * Math.PI * 2;
          return {
            hipPos: [Math.sin(a) * 0.008, hipY + Math.sin(a * 2) * 0.004, 0],
            rot: {
              Chest: [Math.sin(a * 2) * 0.015, Math.sin(a) * 0.018, 0],
              Head: [0, Math.sin(a) * 0.06, 0],
              Shoulder_L: [0.02, 0, 0.09], Forearm_L: [-0.14, 0, 0],
              Shoulder_R: [0.02, 0, -0.09], Forearm_R: [-0.14, 0, 0]
            }
          };
        }, bones),
        makeClip('Walk', 1.1, (t) => {
          const a = t * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
          return {
            hipPos: [s * 0.012, hipY - 0.01 + Math.abs(s) * 0.025, 0],
            rot: {
              Hips: [0, s * 0.08, s * 0.02], Chest: [0.02, -s * 0.09, 0],
              Thigh_L: [-s * walkA, 0, 0], Shin_L: [Math.max(0.03, -c * 0.56 + 0.12) * (isRobe ? 0.35 : 1), 0, 0],
              Thigh_R: [s * walkA, 0, 0], Shin_R: [Math.max(0.03, c * 0.56 + 0.12) * (isRobe ? 0.35 : 1), 0, 0],
              Shoulder_L: [s * 0.36, 0, 0.09], Forearm_L: [-0.20 - Math.max(0, -s) * 0.2, 0, 0],
              Shoulder_R: [-s * 0.36, 0, -0.09], Forearm_R: [-0.20 - Math.max(0, s) * 0.2, 0, 0]
            }
          };
        }, bones),
        makeClip('Jog', 0.68, (t) => {
          const a = t * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
          return {
            hipPos: [0, hipY - 0.016 + Math.abs(s) * 0.056, 0],
            rot: {
              Spine: [0.11, 0, 0], Chest: [0.05, -s * 0.13, 0],
              Thigh_L: [-s * jogA - 0.06, 0, 0], Shin_L: [Math.max(0.14, -c * 0.90 + 0.35) * (isRobe ? 0.4 : 1), 0, 0],
              Thigh_R: [s * jogA - 0.06, 0, 0], Shin_R: [Math.max(0.14, c * 0.90 + 0.35) * (isRobe ? 0.4 : 1), 0, 0],
              Shoulder_L: [s * 0.66, 0, 0.12], Forearm_L: [-1.15, 0, 0],
              Shoulder_R: [-s * 0.66, 0, -0.12], Forearm_R: [-1.15, 0, 0]
            }
          };
        }, bones),
        makeClip('Wave', 2.0, (t) => {
          const a = t * Math.PI * 2;
          return {
            hipPos: [0.01, hipY, 0],
            rot: {
              Head: [-0.03, 0.07, -0.04],
              Shoulder_L: [0.02, 0, 0.10], Forearm_L: [-0.14, 0, 0],
              Shoulder_R: [-0.35, 0, -2.35], Forearm_R: [-0.24, 0, Math.sin(a * 4) * 0.38]
            }
          };
        }, bones),
        makeClip('Talk', 2.6, (t) => {
          const a = t * Math.PI * 2;
          return {
            hipPos: [Math.sin(a) * 0.008, hipY, 0],
            rot: {
              Chest: [0.02, Math.sin(a) * 0.05, 0],
              Head: [Math.sin(a * 3) * 0.05, Math.sin(a * 2) * 0.08, 0],
              Shoulder_L: [-0.42 - Math.sin(a * 2) * 0.14, 0, 0.16], Forearm_L: [-0.88, 0, 0],
              Shoulder_R: [-0.48 - Math.cos(a * 2) * 0.14, 0, -0.18], Forearm_R: [-0.94, 0, 0]
            }
          };
        }, bones),
        makeClip('Sit', 2.4, (t) => {
          const a = t * Math.PI * 2;
          return {
            hipPos: [0, Math.min(0.49, hipY * 0.56), -0.05],
            rot: {
              Chest: [Math.sin(a * 2) * 0.015, 0, 0],
              Thigh_L: [-Math.PI / 2, 0, 0.04], Shin_L: [Math.PI / 2, 0, 0],
              Thigh_R: [-Math.PI / 2, 0, -0.04], Shin_R: [Math.PI / 2, 0, 0],
              Shoulder_L: [-0.34, 0, 0.12], Forearm_L: [-0.62, 0, 0],
              Shoulder_R: [-0.34, 0, -0.12], Forearm_R: [-0.62, 0, 0]
            }
          };
        }, bones)
      ];
    }

    // =========================================================================
    // 9. REBUILD, STATS, EXPORT & UI WIRING

  return {
    ARCHETYPES, build: buildCitizen,
    look(arch, o = {}) { return { ...arch.defaults, eyeStyle: 'clean', ...o }; }
  };
}

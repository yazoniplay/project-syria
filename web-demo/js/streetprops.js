// Traffic and street props, ported unchanged from "Syrian Horizons - Traffic & Street Props Studio".
// makeMat, the procedural sign/marking textures, every asset builder (stop, yield, pedestrian, no-entry and
// speed signs, street blade, signal heads, mast-arm rig, pedestrian signal, zebra crossing, speed bump,
// bollards, chevron, street lamp, barrier, cone, control box, bus shelter) are the studio's own code.
// Only the studio UI, floor, lighting rig and the intersection demo layout were left out.

export function createStreetProps(THREE, renderer) {
  const maxAniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  const texCache = {};
  let signalHandles = [], lampEmissives = [], lampPools = [];
  const state = {
    mode: 'single', lang: 'bilingual', speedLimit: 50, style: 'lowpoly', signalMode: 'auto', cycleSpeed: 1.0,
    lampsOn: true, redStripes: true, spin: false, wireframe: false, dust: 0, env: 'daylight'
  };
  const CURB_H = 0.16;
    function makeMat(color, opts = {}) {
      const dustAmt = state.dust / 100;
      const base = new THREE.Color(color);
      if (opts.dustWeight) base.lerp(new THREE.Color('#bfa888'), dustAmt * opts.dustWeight);
      const isLP = state.style === 'lowpoly';
      return new THREE.MeshStandardMaterial({
        color: base,
        map: opts.map ?? null,
        roughness: Math.min(1, (opts.roughness ?? 0.65) + (opts.dustWeight ? dustAmt * 0.25 : 0)),
        metalness: opts.metalness ?? 0.12,
        emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
        emissiveIntensity: opts.emissiveIntensity ?? 0,
        flatShading: opts.flat !== undefined ? opts.flat : isLP,
        transparent: !!opts.transparent,
        opacity: opts.opacity ?? 1.0,
        side: opts.side ?? THREE.FrontSide,
        wireframe: state.wireframe && !opts.noWire
      });
    }

    // =========================================================================
    // 3. PROCEDURAL CANVAS TEXTURES (SIGNS, ARROWS, STRIPES, PEDESTRIAN ICONS)
    // =========================================================================
    function finalizeTex(canvas, rx = 1, ry = 1) {
      const t = new THREE.CanvasTexture(canvas);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = Math.min(8, maxAniso);
      if (rx !== 1 || ry !== 1) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
      }
      return t;
    }

    function getContactShadowTex() {
      if (texCache.shadow) return texCache.shadow;
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
      g.addColorStop(0.0, 'rgba(0,0,0,0.72)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
      g.addColorStop(1.0, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
      return (texCache.shadow = finalizeTex(c));
    }

    function getGlowPoolTex(rgbStr) {
      const k = `pool_${rgbStr}`;
      if (texCache[k]) return texCache[k];
      const c = document.createElement('canvas'); c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 122);
      g.addColorStop(0.0, `rgba(${rgbStr}, 0.45)`);
      g.addColorStop(0.45, `rgba(${rgbStr}, 0.16)`);
      g.addColorStop(1.0, `rgba(${rgbStr}, 0.0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
      return (texCache[k] = finalizeTex(c));
    }

    function getStopSignTex() {
      const k = `sign_stop_${state.lang}`;
      if (texCache[k]) return texCache[k];
      const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#c81d25'; ctx.fillRect(0, 0, S, S);
      // Draw crisp inner octagon white rim
      const drawOct = (r, strokeW) => {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const x = S / 2 + Math.cos(a) * r;
          const y = S / 2 + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = strokeW; ctx.stroke();
      };
      drawOct(228, 18);

      ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (state.lang === 'bilingual') {
        ctx.direction = 'rtl';
        ctx.font = '800 176px Cairo, Inter, sans-serif';
        ctx.fillText('قف', S / 2, S * 0.40);
        ctx.direction = 'ltr';
        ctx.font = '800 84px Inter, sans-serif';
        ctx.fillText('STOP', S / 2, S * 0.72);
      } else if (state.lang === 'arabic') {
        ctx.direction = 'rtl';
        ctx.font = '800 230px Cairo, Inter, sans-serif';
        ctx.fillText('قف', S / 2, S * 0.50);
      } else {
        ctx.direction = 'ltr';
        ctx.font = '800 132px Inter, sans-serif';
        ctx.fillText('STOP', S / 2, S * 0.52);
      }
      return (texCache[k] = finalizeTex(c));
    }

    function getYieldSignTex() {
      const k = `sign_yield_${state.lang}`;
      if (texCache[k]) return texCache[k];
      const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#c81d25'; ctx.fillRect(0, 0, S, S);
      // Inner white triangle scaled strictly around barycentric centroid (S/2, S/3) for even border on all 3 edges
      ctx.beginPath();
      ctx.moveTo(S * 0.14, S * 0.093);
      ctx.lineTo(S * 0.86, S * 0.093);
      ctx.lineTo(S * 0.50, S * 0.813);
      ctx.closePath();
      ctx.fillStyle = '#f8fafc'; ctx.fill();
      ctx.fillStyle = '#18181b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (state.lang === 'arabic') {
        ctx.direction = 'rtl'; ctx.font = '800 66px Cairo, Inter, sans-serif';
        ctx.fillText('تمهّل', S / 2, S * 0.30);
      } else if (state.lang === 'english') {
        ctx.direction = 'ltr'; ctx.font = '800 64px Inter, sans-serif';
        ctx.fillText('YIELD', S / 2, S * 0.29);
      } else {
        ctx.direction = 'rtl'; ctx.font = '800 54px Cairo, Inter, sans-serif';
        ctx.fillText('تمهّل', S / 2, S * 0.25);
        ctx.direction = 'ltr'; ctx.font = '700 36px Inter, sans-serif';
        ctx.fillText('YIELD', S / 2, S * 0.39);
      }
      return (texCache[k] = finalizeTex(c));
    }

    function getPedSignTex() {
      const k = 'sign_ped';
      if (texCache[k]) return texCache[k];
      const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#1d4ed8'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 18; ctx.strokeRect(18, 18, S - 36, S - 36);
      // White triangle inset
      ctx.beginPath(); ctx.moveTo(256, 74); ctx.lineTo(442, 418); ctx.lineTo(70, 418); ctx.closePath();
      ctx.fillStyle = '#f8fafc'; ctx.fill();
      // Stylized black pedestrian silhouette
      ctx.fillStyle = '#111216';
      ctx.beginPath(); ctx.arc(256, 178, 22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#111216'; ctx.lineWidth = 22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(256, 206); ctx.lineTo(248, 290); ctx.stroke();
      ctx.lineWidth = 17;
      ctx.beginPath(); ctx.moveTo(254, 226); ctx.lineTo(212, 272); ctx.moveTo(254, 226); ctx.lineTo(298, 266); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(248, 290); ctx.lineTo(216, 358); ctx.moveTo(248, 290); ctx.lineTo(292, 352); ctx.stroke();
      // White crosswalk stripes bar
      ctx.fillStyle = '#111216';
      for (let i = 0; i < 5; i++) ctx.fillRect(142 + i * 50, 378, 30, 18);
      return (texCache[k] = finalizeTex(c));
    }

    function getNoEntryTex() {
      const k = 'sign_noentry';
      if (texCache[k]) return texCache[k];
      const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#c81d25'; ctx.fillRect(0, 0, S, S);
      ctx.beginPath(); ctx.arc(S / 2, S / 2, 232, 0, Math.PI * 2);
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 20; ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(92, S / 2 - 48, S - 184, 96);
      return (texCache[k] = finalizeTex(c));
    }

    function getSpeedSignTex() {
      const k = `sign_speed_${state.speedLimit}`;
      if (texCache[k]) return texCache[k];
      const S = 512, c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, S, S);
      ctx.beginPath(); ctx.arc(S / 2, S / 2, 218, 0, Math.PI * 2);
      ctx.strokeStyle = '#c81d25'; ctx.lineWidth = 56; ctx.stroke();
      ctx.fillStyle = '#111216'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 220px Inter, sans-serif';
      ctx.fillText(String(state.speedLimit), S / 2, S / 2 + 12);
      return (texCache[k] = finalizeTex(c));
    }

    function getStreetBladeTex(arText, enText, bg = '#166534') {
      const k = `sign_blade_${state.lang}_${enText}_${bg}`;
      if (texCache[k]) return texCache[k];
      const W = 512, H = 160;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (state.lang === 'bilingual') {
        ctx.direction = 'rtl'; ctx.font = '700 54px Cairo, Inter, sans-serif';
        ctx.fillText(arText, W / 2, H * 0.36);
        ctx.direction = 'ltr'; ctx.font = '700 38px Inter, sans-serif';
        ctx.fillText(enText, W / 2, H * 0.72);
      } else if (state.lang === 'arabic') {
        ctx.direction = 'rtl'; ctx.font = '800 72px Cairo, Inter, sans-serif';
        ctx.fillText(arText, W / 2, H * 0.50);
      } else {
        ctx.direction = 'ltr'; ctx.font = '800 52px Inter, sans-serif';
        ctx.fillText(enText, W / 2, H * 0.52);
      }
      return (texCache[k] = finalizeTex(c));
    }

    function getChevronTex() {
      const k = `stripe_chev_${state.redStripes}`;
      if (texCache[k]) return texCache[k];
      const W = 512, H = 256;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      const bg = state.redStripes ? '#f8fafc' : '#eab308';
      const fg = state.redStripes ? '#c81d25' : '#18181b';
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = fg;
      for (let x = -128; x < W + 128; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x + 68, 0);
        ctx.lineTo(x + 132, H / 2); ctx.lineTo(x + 68, H);
        ctx.lineTo(x, H); ctx.lineTo(x + 64, H / 2);
        ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = '#18181b'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, W - 10, H - 10);
      return (texCache[k] = finalizeTex(c));
    }

    function getBarrierStripeTex() {
      const k = `stripe_bar_${state.redStripes}`;
      if (texCache[k]) return texCache[k];
      const W = 512, H = 128;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      const bg = state.redStripes ? '#f4f4f2' : '#eab308';
      const fg = state.redStripes ? '#c81d25' : '#18181b';
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = fg;
      for (let x = -128; x < W + 128; x += 96) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 48, 0);
        ctx.lineTo(x + 96, H); ctx.lineTo(x + 48, H); ctx.closePath(); ctx.fill();
      }
      return (texCache[k] = finalizeTex(c));
    }

    function getPedIconTex(kind) {
      const k = `pedicon_${kind}`;
      if (texCache[k]) return texCache[k];
      const S = 256, c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#0c0d10'; ctx.fillRect(0, 0, S, S);
      const col = kind === 'walk' ? '#22c55e' : '#ef4444';
      ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineCap = 'round';
      // Head
      ctx.beginPath(); ctx.arc(128, 60, 22, 0, Math.PI * 2); ctx.fill();
      if (kind === 'stop') {
        ctx.lineWidth = 24;
        ctx.beginPath(); ctx.moveTo(128, 86); ctx.lineTo(128, 152); ctx.stroke();
        ctx.lineWidth = 16;
        ctx.beginPath(); ctx.moveTo(96, 102); ctx.lineTo(96, 156); ctx.moveTo(160, 102); ctx.lineTo(160, 156); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(112, 152); ctx.lineTo(112, 222); ctx.moveTo(144, 152); ctx.lineTo(144, 222); ctx.stroke();
      } else {
        ctx.lineWidth = 22;
        ctx.beginPath(); ctx.moveTo(132, 86); ctx.lineTo(122, 146); ctx.stroke();
        ctx.lineWidth = 15;
        ctx.beginPath(); ctx.moveTo(130, 102); ctx.lineTo(176, 126); ctx.moveTo(130, 102); ctx.lineTo(86, 134); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(122, 146); ctx.lineTo(168, 214); ctx.moveTo(122, 146); ctx.lineTo(84, 212); ctx.stroke();
      }
      return (texCache[k] = finalizeTex(c));
    }

    function getAsphaltTex() {
      if (texCache.asphalt) return texCache.asphalt;
      const S = 256, c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#24262b'; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 3200; i++) {
        const x = (i * 73) % S, y = (i * 137) % S;
        const v = (i % 3 === 0) ? 54 : (i % 2 === 0 ? 30 : 42);
        ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
        ctx.fillRect(x, y, 2, 2);
      }
      return (texCache.asphalt = finalizeTex(c, 8, 8));
    }

    function getSidewalkTex() {
      if (texCache.sidewalk) return texCache.sidewalk;
      const S = 256, c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#a89f92'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(40,36,30,0.28)'; ctx.lineWidth = 3;
      for (let i = 0; i <= S; i += 64) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
      }
      return (texCache.sidewalk = finalizeTex(c, 4, 4));
    }

    function getCabinetLabelTex() {
      if (texCache.cab) return texCache.cab;
      const S = 256, c = document.createElement('canvas'); c.width = S; c.height = S;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#eab308'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#18181b'; ctx.lineWidth = 14; ctx.strokeRect(8, 8, S - 16, S - 16);
      ctx.beginPath(); ctx.moveTo(128, 44); ctx.lineTo(208, 188); ctx.lineTo(48, 188); ctx.closePath();
      ctx.fillStyle = '#18181b'; ctx.fill();
      ctx.fillStyle = '#eab308'; ctx.font = 'bold 94px Inter, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 128, 146);
      ctx.fillStyle = '#18181b'; ctx.font = 'bold 26px Inter, sans-serif';
      ctx.fillText('220V CTRL', 128, 220);
      return (texCache.cab = finalizeTex(c));
    }

    function getBusPosterTex() {
      const k = `sign_busposter_${state.lang}`;
      if (texCache[k]) return texCache[k];
      const W = 256, H = 384;
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#10254a'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#1e40af'; ctx.fillRect(0, 0, W, 86);
      ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 30px Cairo, Inter, sans-serif';
      ctx.fillText(state.lang === 'english' ? 'DAMASCUS TRANSIT' : 'نقل دمشق', W / 2, 44);
      // Clean stylized transit route map lines
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(22, 108, W - 44, 174);
      ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(46, 250); ctx.lineTo(120, 182); ctx.lineTo(208, 134); ctx.stroke();
      ctx.strokeStyle = '#16a34a'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(48, 138); ctx.lineTo(120, 182); ctx.lineTo(202, 248); ctx.stroke();
      [[46, 250], [120, 182], [208, 134], [48, 138], [202, 248]].forEach(([px, py]) => {
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3; ctx.stroke();
      });
      // Route chips footer
      ['#e8b116', '#22c55e', '#3b82f6'].forEach((col, i) => {
        ctx.fillStyle = col; ctx.fillRect(24 + i * 74, 306, 62, 46);
        ctx.fillStyle = '#0a0a0c'; ctx.font = '800 24px Inter, sans-serif';
        ctx.fillText(`0${i + 1}`, 55 + i * 74, 330);
      });
      return (texCache[k] = finalizeTex(c));
    }

    // NOTE: addBox is not present in the supplied studio file (the file is truncated there); this is the
    // straightforward box helper its ~65 call sites imply: addBox(parent, w, h, d, material, x, y, z[, rx, ry, rz]).
    function addBox(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      m.castShadow = true; m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    function addCyl(parent, rt, rb, h, segs, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      m.castShadow = true; m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    function addPoleWithPlinth(parent, height, radius, opts = {}) {
      const segs = state.style === 'lowpoly' ? 8 : 16;
      const concMat = makeMat('#9c9b96', { roughness: 0.90, metalness: 0.04, dustWeight: 0.25 });
      const metalMat = makeMat(opts.poleColor || '#9aa2ad', { roughness: 0.36, metalness: 0.72, dustWeight: 0.14 });
      const plinthH = opts.plinthH ?? 0.14;
      const plinthW = opts.plinthW ?? 0.24;

      // Stepped chamfered concrete footing flush at Y = 0
      addBox(parent, plinthW, plinthH, plinthW, concMat, 0, plinthH / 2, 0);
      addBox(parent, plinthW * 0.72, 0.03, plinthW * 0.72, metalMat, 0, plinthH + 0.015, 0);

      // Galvanized shaft
      addCyl(parent, radius * 0.94, radius, height - plinthH, segs, metalMat, 0, plinthH + (height - plinthH) / 2, 0);

      // Iconic Syrian yellow/black safety bands on signal poles
      if (opts.hazardBands) {
        const yMat = makeMat('#e8b116', { roughness: 0.45, metalness: 0.15, dustWeight: 0.12 });
        const bMat = makeMat('#1c1e24', { roughness: 0.55, metalness: 0.20, dustWeight: 0.18 });
        for (let i = 0; i < 4; i++) {
          addCyl(parent, radius + 0.004, radius + 0.004, 0.24, segs, i % 2 === 0 ? yMat : bMat, 0, 0.42 + i * 0.24, 0);
        }
      }

      // Top rounded finial cap
      addCyl(parent, radius * 0.5, radius * 1.12, 0.04, segs, metalMat, 0, height + 0.02, 0);
      return { metalMat, concMat };
    }

    function addClampBracket(parent, poleR, y, mat) {
      const segs = state.style === 'lowpoly' ? 8 : 14;
      addCyl(parent, poleR + 0.014, poleR + 0.014, 0.05, segs, mat, 0, y, 0);
      addBox(parent, 0.06, 0.05, 0.065, mat, 0, y, poleR + 0.025);
    }

    function beamBetween(parent, p1, p2, radius, segs, mat) {
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const len = dir.length();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
      m.position.copy(p1).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      m.castShadow = true; m.receiveShadow = true;
      parent.add(m);
      return m;
    }

    // Build a 3-aspect vertical signal head (faces +Z)
    function createSignalHead(isTemp, phaseGroup = 'NS', scale = 1.0) {
      const g = new THREE.Group();
      const bodyMat = makeMat('#2c313b', { roughness: 0.44, metalness: 0.48, dustWeight: 0.14 });
      const backMat = makeMat('#1a1d24', { roughness: 0.56, metalness: 0.36 });
      const visorMat = makeMat('#1f232c', { roughness: 0.52, metalness: 0.32, side: THREE.DoubleSide });
      // NOTE: the supplied studio file is missing this block (housing size, lens size and the red / amber
      // aspects); rebuilt from the green aspect that survives (y = -0.29 * scale) and the visor/bezel code below.
      const hW = 0.30 * scale, hH = 0.98 * scale, hD = 0.24 * scale;
      const lensR = 0.105 * scale, lensSegs = state.style === 'lowpoly' ? 14 : 24;
      addBox(g, hW, hH, hD, bodyMat, 0, 0, 0);
      addBox(g, hW * 0.56, hH * 0.92, 0.04 * scale, backMat, 0, 0, -hD / 2 - 0.02 * scale);
      const specs = [
        { key: 'red',    y: 0.29 * scale,  color: 0xef4444, offColor: 0x3a1010 },
        { key: 'yellow', y: 0.0,           color: 0xf5b013, offColor: 0x3a2a08 },
        { key: 'green',  y: -0.29 * scale, color: 0x22c55e, offColor: 0x0f321c }
      ];
      const refs = {};
      specs.forEach((sp) => {
        // Dark recessed bezel
        addCyl(g, lensR * 1.16, lensR * 1.16, 0.025 * scale, lensSegs, backMat, 0, sp.y, hD / 2, Math.PI / 2, 0, 0);
        // Glowing lens disc
        const lMat = new THREE.MeshStandardMaterial({
          color: sp.offColor, emissive: sp.color, emissiveIntensity: 0.0,
          roughness: 0.16, metalness: 0.10, flatShading: false
        });
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(lensR, lensR, 0.02 * scale, lensSegs).rotateX(Math.PI / 2), lMat);
        disc.position.set(0, sp.y, hD / 2 + 0.012 * scale);
        g.add(disc);
        refs[sp.key] = { mat: lMat, onCol: sp.color, offCol: sp.offColor };

        // Curved protective sun visor hood (open bottom)
        const visor = new THREE.Mesh(
          new THREE.CylinderGeometry(lensR * 1.12, lensR * 1.12, 0.21 * scale, lensSegs, 1, true, -Math.PI * 0.58, Math.PI * 1.16).rotateX(Math.PI / 2),
          visorMat
        );
        visor.position.set(0, sp.y, hD / 2 + 0.10 * scale);
        g.add(visor);
      });

      if (!isTemp) {
        signalHandles.push({ type: 'vehicle', group: g, phaseGroup, ...refs });
      } else {
        // For clean exported .GLB default state: show Red ON in preview
        refs.red.mat.color.setHex(refs.red.onCol);
        refs.red.mat.emissiveIntensity = 1.6;
      }
      return g;
    }

    // =========================================================================
    // 5. ALL 18 MODULAR TRAFFIC & STREET PROP BUILDERS
    // =========================================================================
    function buildAsset(id, opts = {}) {
      const isTemp = !!opts.isTemp;
      const phaseGroup = opts.phaseGroup || 'NS';
      const root = new THREE.Group();
      root.name = `SyrianHorizons_${id}`;

      const poleR = 0.036;
      const alumMat = makeMat('#bcc4ce', { roughness: 0.34, metalness: 0.72, dustWeight: 0.14 });
      const darkSteel = makeMat('#333844', { roughness: 0.42, metalness: 0.62, dustWeight: 0.15 });
      const concMat = makeMat('#9c9b96', { roughness: 0.90, metalness: 0.04, dustWeight: 0.28 });
      const yellowMat = makeMat('#e8b116', { roughness: 0.48, metalness: 0.10, dustWeight: 0.16 });
      const orangeMat = makeMat('#ea580c', { roughness: 0.46, metalness: 0.06, dustWeight: 0.18 });
      const whiteMat = makeMat('#f1f2ee', { roughness: 0.42, metalness: 0.06, dustWeight: 0.16 });
      const blackMat = makeMat('#1a1c21', { roughness: 0.78, metalness: 0.08, dustWeight: 0.24 });

      if (id === 'stop_sign') {
        const { metalMat } = addPoleWithPlinth(root, 2.38, poleR);
        addClampBracket(root, poleR, 1.98, metalMat);
        addClampBracket(root, poleR, 2.24, metalMat);

        // True octagonal extruded sign plate with planar [0,1] UV front mapping
        const R = 0.36;
        const shape = new THREE.Shape();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const x = Math.cos(a) * R, y = Math.sin(a) * R;
          if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
        }
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false });
        geo.translate(0, 0, -0.011);
        const plate = new THREE.Mesh(geo, alumMat);
        plate.position.set(0, 2.11, poleR + 0.055);
        plate.castShadow = true; plate.receiveShadow = true;
        root.add(plate);

        // Front textured octagonal decal facing strictly +Z (+0.006m clear of plate to stop far Z-fighting)
        const face = new THREE.Mesh(
          new THREE.CircleGeometry(R, 8).rotateZ(Math.PI / 8),
          makeMat('#ffffff', { map: getStopSignTex(), roughness: 0.34, metalness: 0.10, flat: false })
        );
        face.position.set(0, 2.11, poleR + 0.072);
        root.add(face);

        // Bracing bars on rear side
        addBox(root, 0.44, 0.032, 0.018, alumMat, 0, 1.98, poleR + 0.038);
        addBox(root, 0.44, 0.032, 0.018, alumMat, 0, 2.24, poleR + 0.038);
      }

      else if (id === 'yield_sign') {
        const { metalMat } = addPoleWithPlinth(root, 2.34, poleR);
        addClampBracket(root, poleR, 1.98, metalMat);
        addClampBracket(root, poleR, 2.22, metalMat);

        // Inverted equilateral triangle
        const s = 0.72, h = s * 0.866;
        const shape = new THREE.Shape();
        shape.moveTo(-s / 2, h / 3); shape.lineTo(s / 2, h / 3); shape.lineTo(0, -h * 2 / 3);
        shape.closePath();
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false });
        geo.translate(0, 0, -0.011);
        const back = new THREE.Mesh(geo, alumMat);
        back.position.set(0, 2.14, poleR + 0.055);
        back.castShadow = true; root.add(back);

        // Front textured triangle mapped cleanly onto Yield canvas coordinates
        const fGeo = new THREE.BufferGeometry();
        fGeo.setAttribute('position', new THREE.Float32BufferAttribute([
          -s / 2, h / 3, 0,  0, -h * 2 / 3, 0,  s / 2, h / 3, 0
        ], 3));
        fGeo.setAttribute('uv', new THREE.Float32BufferAttribute([
          0.0, 1.0,  0.5, 0.0,  1.0, 1.0
        ], 2));
        fGeo.computeVertexNormals();
        const face = new THREE.Mesh(fGeo, makeMat('#ffffff', { map: getYieldSignTex(), roughness: 0.34, flat: false }));
        face.position.set(0, 2.14, poleR + 0.072);
        root.add(face);
      }

      else if (id === 'ped_sign') {
        const { metalMat } = addPoleWithPlinth(root, 2.46, poleR);
        addClampBracket(root, poleR, 1.98, metalMat);
        addClampBracket(root, poleR, 2.34, metalMat);
        addBox(root, 0.62, 0.62, 0.024, alumMat, 0, 2.16, poleR + 0.052);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), makeMat('#ffffff', { map: getPedSignTex(), roughness: 0.32, flat: false }));
        face.position.set(0, 2.16, poleR + 0.070);
        root.add(face);
      }

      else if (id === 'no_entry_sign' || id === 'speed_sign') {
        const { metalMat } = addPoleWithPlinth(root, 2.38, poleR);
        addClampBracket(root, poleR, 1.96, metalMat);
        addClampBracket(root, poleR, 2.24, metalMat);
        const R = 0.34;
        const segs = state.style === 'lowpoly' ? 14 : 28;
        addCyl(root, R, R, 0.022, segs, alumMat, 0, 2.11, poleR + 0.052, Math.PI / 2, 0, 0);
        const tex = id === 'no_entry_sign' ? getNoEntryTex() : getSpeedSignTex();
        const face = new THREE.Mesh(new THREE.CircleGeometry(R, segs), makeMat('#ffffff', { map: tex, roughness: 0.32, flat: false }));
        face.position.set(0, 2.11, poleR + 0.070);
        root.add(face);
      }

      else if (id === 'ped_sign') {
        const { metalMat } = addPoleWithPlinth(root, 2.46, poleR);
        addClampBracket(root, poleR, 1.98, metalMat);
        addClampBracket(root, poleR, 2.34, metalMat);
        addBox(root, 0.62, 0.62, 0.024, alumMat, 0, 2.16, poleR + 0.052);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), makeMat('#ffffff', { map: getPedSignTex(), roughness: 0.32, flat: false }));
        face.position.set(0, 2.16, poleR + 0.066);
        root.add(face);
      }

      else if (id === 'no_entry_sign' || id === 'speed_sign') {
        const { metalMat } = addPoleWithPlinth(root, 2.38, poleR);
        addClampBracket(root, poleR, 1.96, metalMat);
        addClampBracket(root, poleR, 2.24, metalMat);
        const R = 0.34;
        const segs = state.style === 'lowpoly' ? 14 : 28;
        addCyl(root, R, R, 0.022, segs, alumMat, 0, 2.11, poleR + 0.052, Math.PI / 2, 0, 0);
        const tex = id === 'no_entry_sign' ? getNoEntryTex() : getSpeedSignTex();
        const face = new THREE.Mesh(new THREE.CircleGeometry(R, segs), makeMat('#ffffff', { map: tex, roughness: 0.32, flat: false }));
        face.position.set(0, 2.11, poleR + 0.066);
        root.add(face);
      }

      else if (id === 'street_sign') {
        const { metalMat } = addPoleWithPlinth(root, 2.95, 0.042, { poleColor: '#272a30' });
        // Blade 1 (East-West green municipal plate, double-sided)
        const b1Tex = getStreetBladeTex('ساحة الأمويين', 'Umayyad Sq', '#166534');
        const b1Mat = makeMat('#ffffff', { map: b1Tex, roughness: 0.36, flat: false });
        addBox(root, 1.18, 0.30, 0.026, metalMat, 0.32, 2.74, 0);
        const f1 = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.28), b1Mat);
        f1.position.set(0.32, 2.74, 0.015); root.add(f1);
        const f1b = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.28), b1Mat);
        f1b.position.set(0.32, 2.74, -0.015); f1b.rotation.y = Math.PI; root.add(f1b);

        // Blade 2 (perpendicular blue blade)
        const b2Tex = getStreetBladeTex('شارع بغداد', 'Baghdad St', '#1e40af');
        const b2Mat = makeMat('#ffffff', { map: b2Tex, roughness: 0.36, flat: false });
        addBox(root, 0.026, 0.30, 1.12, metalMat, 0, 2.38, 0.28);
        const f2 = new THREE.Mesh(new THREE.PlaneGeometry(1.10, 0.28), b2Mat);
        f2.position.set(0.015, 2.38, 0.28); f2.rotation.y = Math.PI / 2; root.add(f2);
        const f2b = new THREE.Mesh(new THREE.PlaneGeometry(1.10, 0.28), b2Mat);
        f2b.position.set(-0.015, 2.38, 0.28); f2b.rotation.y = -Math.PI / 2; root.add(f2b);
      }

      else if (id === 'traffic_light_pole') {
        const { metalMat } = addPoleWithPlinth(root, 3.38, 0.056, { plinthW: 0.38, plinthH: 0.20, hazardBands: true });
        addClampBracket(root, 0.056, 2.52, metalMat);
        addClampBracket(root, 0.056, 3.12, metalMat);
        const head = createSignalHead(isTemp, phaseGroup, 1.0);
        head.position.set(0, 2.84, 0.21);
        root.add(head);
        // Side electrical relay box
        addBox(root, 0.14, 0.26, 0.14, darkSteel, -0.10, 1.80, 0.02);
      }

      else if (id === 'traffic_light_gantry') {
        const segs = state.style === 'lowpoly' ? 8 : 16;
        // Heavy stepped anchor plinth + 4 bolts
        addBox(root, 0.68, 0.24, 0.68, concMat, 0, 0.12, 0);
        addBox(root, 0.46, 0.05, 0.46, darkSteel, 0, 0.265, 0);
        [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([bx, bz]) => {
          addCyl(root, 0.022, 0.022, 0.06, 6, alumMat, bx, 0.30, bz);
        });
        // Tall tapered vertical mast column
        addCyl(root, 0.088, 0.135, 5.45, segs, darkSteel, 0, 0.29 + 2.725, 0);
        // Yellow/black eye-level safety band
        for (let i = 0; i < 4; i++) {
          addCyl(root, 0.130 - i * 0.002, 0.132 - i * 0.002, 0.24, segs, i % 2 === 0 ? yellowMat : blackMat, 0, 0.62 + i * 0.24, 0);
        }
        // Finial top cap
        addCyl(root, 0.04, 0.10, 0.09, segs, alumMat, 0, 5.78, 0);

        // Right-hand-drive cantilever mast arm: reaches LEFT (-X) across active traffic lanes while signals face +Z!
        const armLen = 4.65;
        const armSlope = -0.028;
        const armPivotY = 5.22;
        const armGroup = new THREE.Group();
        armGroup.position.set(-0.08, armPivotY, 0);
        armGroup.rotation.z = armSlope;
        root.add(armGroup);
        addCyl(armGroup, 0.055, 0.082, armLen, segs, darkSteel, -armLen / 2, 0, 0, 0, 0, Math.PI / 2);

        // Exact gusset plate & vector-aligned diagonal upper tension tie (zero gap!)
        addBox(root, 0.30, 0.42, 0.045, darkSteel, -0.18, 5.14, 0);
        const tieEnd = new THREE.Vector3(-2.28, armPivotY + 2.20 * Math.sin(-armSlope), 0);
        beamBetween(root, new THREE.Vector3(0, 5.66, 0), tieEnd, 0.020, 6, alumMat);

        // Two hanging 3-aspect vehicle signal heads centered cleanly over inner & outer approach lanes
        [-1.75, -3.55].forEach((ax) => {
          const armY = armPivotY + Math.abs(ax + 0.08) * Math.sin(-armSlope);
          const headY = 4.58;
          const dropLen = armY - (headY + 0.45);
          addBox(root, 0.075, dropLen + 0.06, 0.075, darkSteel, ax, headY + 0.45 + dropLen / 2, 0);
          addCyl(root, 0.085, 0.085, 0.06, segs, alumMat, ax, armY, 0, 0, 0, Math.PI / 2);
          const head = createSignalHead(isTemp, phaseGroup, 0.96);
          head.position.set(ax, headY, 0.14);
          root.add(head);
        });

        // Double-sided Damascus street sign blade mounted cleanly in front of arm, clear of tension tie
        const bladeTex = getStreetBladeTex('ساحة الأمويين', 'Umayyad Sq', '#166534');
        const bladeMat = makeMat('#ffffff', { map: bladeTex, roughness: 0.34, flat: false });
        const bladeY = armPivotY + 0.87 * Math.sin(-armSlope);
        addBox(root, 0.05, 0.05, 0.14, alumMat, -0.62, bladeY, 0.06);
        addBox(root, 0.05, 0.05, 0.14, alumMat, -1.28, bladeY, 0.06);
        addBox(root, 1.38, 0.34, 0.04, darkSteel, -0.95, bladeY, 0.14);
        const bFace = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.31), bladeMat);
        bFace.position.set(-0.95, bladeY, 0.163); root.add(bFace);
        const bBack = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.31), bladeMat);
        bBack.position.set(-0.95, bladeY, 0.117); bBack.rotation.y = Math.PI; root.add(bBack);

        // Lower pole-mounted Pedestrian push-button signal facing cross lane
        const pedHead = createPedSignalHead(isTemp, phaseGroup);
        pedHead.position.set(0, 2.38, 0.22);
        root.add(pedHead);
      }

      else if (id === 'ped_signal') {
        addPoleWithPlinth(root, 2.50, 0.042, { plinthW: 0.26, hazardBands: true });
        const pedHead = createPedSignalHead(isTemp, phaseGroup);
        pedHead.position.set(0, 2.18, 0.18);
        root.add(pedHead);
        // Yellow pedestrian push-button call box at hip/hand height (1.06m)
        addBox(root, 0.12, 0.22, 0.09, yellowMat, 0, 1.06, 0.08);
        addCyl(root, 0.026, 0.026, 0.025, 10, alumMat, 0, 1.02, 0.13, Math.PI / 2, 0, 0);
        addBox(root, 0.045, 0.025, 0.014, makeMat('#dc2626', { emissive: 0xdc2626, emissiveIntensity: 0.4 }), 0, 1.12, 0.128);
      }

      else if (id === 'zebra_crossing') {
        // Standalone road patch with crisp raised stripes, stop line & corner ramps
        addBox(root, 6.4, 0.06, 4.2, makeMat('#24262b', { map: getAsphaltTex(), roughness: 0.94, dustWeight: 0.26 }), 0, 0.03, 0);
        const stripeMat = makeMat('#ecece8', { roughness: 0.72, dustWeight: 0.34 });
        for (let i = -3; i <= 3; i++) {
          addBox(root, 0.46, 0.016, 2.85, stripeMat, i * 0.84, 0.068, 0.0);
        }
        // Solid transverse stop line
        addBox(root, 6.2, 0.016, 0.34, stripeMat, 0, 0.068, 1.80);
        // Tactile yellow warning strips flanking sidewalks
        [-3.05, 3.05].forEach((sx) => {
          addBox(root, 0.28, 0.024, 2.95, yellowMat, sx, 0.072, 0.0);
        });
      }

      else if (id === 'speed_bump') {
        const segCount = 6;
        const segLen = 0.56;
        const totalL = segCount * segLen;
        for (let i = 0; i < segCount; i++) {
          const mat = i % 2 === 0 ? yellowMat : blackMat;
          const x = -totalL / 2 + segLen * (i + 0.5);
          // Smooth curved low-poly hump profile via flattened cylinder
          const bump = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.28, segLen - 0.008, state.style === 'lowpoly' ? 10 : 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
            mat
          );
          bump.scale.set(1, 0.28, 1);
          bump.position.set(x, 0, 0);
          bump.castShadow = true; bump.receiveShadow = true;
          root.add(bump);
          // Reflective cat-eye studs
          [-0.14, 0.14].forEach((sx) => {
            addBox(root, 0.045, 0.016, 0.032, whiteMat, x + sx, 0.056, 0.14);
          });
        }
        // Rounded tapered end caps
        [-1, 1].forEach((s) => {
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), blackMat);
          cap.scale.set(0.75, 0.28, 1.0);
          cap.position.set(s * (totalL / 2), 0, 0);
          root.add(cap);
        });
      }

      else if (id === 'bollard_curb') {
        const yOff = opts.noBase ? 0.0 : 0.16;
        if (!opts.noBase) {
          // Authentic black-and-yellow Syrian curb blocks + sidewalk lip (kept for Single Asset Godot export)
          addBox(root, 2.4, 0.16, 0.90, makeMat('#a89f92', { map: getSidewalkTex(), roughness: 0.92, dustWeight: 0.25 }), 0, 0.08, -0.32);
          for (let i = 0; i < 4; i++) {
            const cx = -0.9 + i * 0.60;
            addBox(root, 0.59, 0.18, 0.22, i % 2 === 0 ? yellowMat : blackMat, cx, 0.09, 0.18);
          }
        }
        // Two heavy steel safety bollards with reflective collar bands + sagging chain
        const segs = state.style === 'lowpoly' ? 8 : 16;
        [-0.75, 0.75].forEach((bx) => {
          addCyl(root, 0.095, 0.105, 0.04, segs, darkSteel, bx, yOff + 0.02, -0.05);
          addCyl(root, 0.062, 0.068, 0.78, segs, darkSteel, bx, yOff + 0.39, -0.05);
          addCyl(root, 0.065, 0.065, 0.08, segs, yellowMat, bx, yOff + 0.58, -0.05);
          addCyl(root, 0.065, 0.065, 0.04, segs, whiteMat, bx, yOff + 0.46, -0.05);
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.062, segs, 6, 0, Math.PI * 2, 0, Math.PI / 2), darkSteel);
          cap.position.set(bx, yOff + 0.78, -0.05); root.add(cap);
        });
        // Subtle catenary safety chain linking bollards
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(-0.70, yOff + 0.60, -0.05),
          new THREE.Vector3( 0.00, yOff + 0.40, -0.05),
          new THREE.Vector3( 0.70, yOff + 0.60, -0.05)
        );
        const chain = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.014, 6, false), alumMat);
        chain.castShadow = true; root.add(chain);
      }

      else if (id === 'chevron_sign') {
        // Steel A-frame hazard warning board
        [-0.44, 0.44].forEach((lx) => {
          addBox(root, 0.05, 1.56, 0.05, darkSteel, lx, 0.78, 0);
          addBox(root, 0.16, 0.06, 0.52, blackMat, lx, 0.03, 0);
        });
        addBox(root, 1.18, 0.58, 0.03, alumMat, 0, 1.24, 0.04);
        const tex = getChevronTex();
        const face = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.56), makeMat('#ffffff', { map: tex, roughness: 0.34, flat: false }));
        face.position.set(0, 1.24, 0.058); root.add(face);
        const faceB = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.56), makeMat('#ffffff', { map: tex, roughness: 0.34, flat: false }));
        faceB.position.set(0, 1.24, 0.022); faceB.rotation.y = Math.PI; root.add(faceB);
      }

      else if (id === 'street_lamp') {
        const segs = state.style === 'lowpoly' ? 8 : 16;
        // Decorative octagonal pedestal plinth
        addCyl(root, 0.24, 0.28, 0.28, 8, concMat, 0, 0.14, 0);
        addCyl(root, 0.15, 0.20, 0.85, 8, darkSteel, 0, 0.28 + 0.425, 0);
        // Tall tapered steel column
        addCyl(root, 0.062, 0.115, 4.95, segs, darkSteel, 0, 1.13 + 2.475, 0);
        addCyl(root, 0.04, 0.085, 0.12, segs, darkSteel, 0, 6.14, 0);

        const glowMat = new THREE.MeshStandardMaterial({
          color: 0xfff8dc, emissive: 0xffd07a,
          emissiveIntensity: state.lampsOn ? 2.1 : 0.0,
          roughness: 0.20, flatShading: false
        });
        if (!isTemp) lampEmissives.push(glowMat);

        [-1, 1].forEach((side) => {
          // Graceful sweeping bracket arm
          const armCurve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(0, 5.45, 0),
            new THREE.Vector3(side * 0.45, 6.08, 0),
            new THREE.Vector3(side * 1.18, 6.02, 0)
          );
          const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, state.style === 'lowpoly' ? 6 : 12, 0.036, 8, false), darkSteel);
          arm.castShadow = true; root.add(arm);
          // Cobra-head luminaire housing
          addBox(root, 0.56, 0.11, 0.26, darkSteel, side * 1.38, 6.04, 0);
          // Glowing LED lens facing downward
          const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.18), glowMat);
          lens.rotation.x = Math.PI / 2;
          lens.position.set(side * 1.38, 5.982, 0);
          root.add(lens);

          // Soft additive warm light pool on floor in Studio Dark (never exported)
          if (!isTemp) {
            const localPoolY = Array.isArray(opts.poolY)
              ? opts.poolY[side < 0 ? 0 : 1]
              : (0.012 - (opts.groundOffset || 0));
            const pool = new THREE.Mesh(
              new THREE.PlaneGeometry(3.8, 3.8),
              new THREE.MeshBasicMaterial({
                map: getGlowPoolTex('255, 206, 128'),
                transparent: true, blending: THREE.AdditiveBlending, depthWrite: false
              })
            );
            pool.rotation.x = -Math.PI / 2;
            pool.position.set(side * 1.38, localPoolY, 0);
            pool.visible = state.lampsOn && state.env === 'studio';
            root.add(pool);
            lampPools.push(pool);
          }
        });
      }

      else if (id === 'jersey_barrier') {
        // Exact New Jersey concrete cross-section extruded along X (length 2.2m)
        const s = new THREE.Shape();
        s.moveTo(-0.31, 0.00);
        s.lineTo( 0.31, 0.00);
        s.lineTo( 0.31, 0.10);
        s.lineTo( 0.16, 0.32);
        s.lineTo( 0.10, 0.90);
        s.lineTo(-0.10, 0.90);
        s.lineTo(-0.16, 0.32);
        s.lineTo(-0.31, 0.10);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { depth: 2.20, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 1 });
        geo.translate(0, 0, -1.10);
        geo.rotateY(Math.PI / 2);
        const barrier = new THREE.Mesh(geo, concMat);
        barrier.castShadow = true; barrier.receiveShadow = true;
        root.add(barrier);
        // Subtle recessed forklift slots at base
        [-0.55, 0.55].forEach((fx) => addBox(root, 0.24, 0.08, 0.64, blackMat, fx, 0.04, 0));
        // High-visibility hazard chevron strip offset cleanly outside concrete bevel slope
        const stripeTex = getBarrierStripeTex();
        const stripeMat = makeMat('#ffffff', { map: stripeTex, roughness: 0.42, flat: false });
        [-1, 1].forEach((side) => {
          const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 0.16), stripeMat);
          strip.position.set(0, 0.72, side * 0.138);
          strip.rotation.x = side * -0.103;
          if (side < 0) strip.rotation.y = Math.PI;
          root.add(strip);
        });
      }

      else if (id === 'traffic_cone') {
        const segs = state.style === 'lowpoly' ? 10 : 20;
        // Heavy black octagonal rubber base
        addBox(root, 0.38, 0.048, 0.38, blackMat, 0, 0.024, 0);
        // Tapered PVC orange cone body
        addCyl(root, 0.036, 0.145, 0.67, segs, orangeMat, 0, 0.048 + 0.335, 0);
        // Two crisp raised white reflective bands
        addCyl(root, 0.070, 0.086, 0.095, segs, whiteMat, 0, 0.48, 0);
        addCyl(root, 0.098, 0.114, 0.085, segs, whiteMat, 0, 0.31, 0);
        // Dark recessed hollow top opening
        addCyl(root, 0.024, 0.024, 0.012, segs, blackMat, 0, 0.716, 0);
      }

      else if (id === 'control_box') {
        const cabMat = makeMat('#7f8791', { roughness: 0.48, metalness: 0.58, dustWeight: 0.22 });
        // Concrete pad footing
        addBox(root, 0.86, 0.12, 0.62, concMat, 0, 0.06, 0);
        // Cabinet body + rain-shedding sloped cap roof
        addBox(root, 0.74, 1.24, 0.48, cabMat, 0, 0.12 + 0.62, 0);
        addBox(root, 0.80, 0.06, 0.56, darkSteel, 0, 1.39, 0.01, 0.06, 0, 0);
        // Recessed hinged door seam + latch handle
        addBox(root, 0.64, 1.06, 0.02, makeMat('#6c747e', { roughness: 0.5, metalness: 0.55 }), 0, 0.74, 0.245);
        addBox(root, 0.03, 0.14, 0.04, darkSteel, 0.24, 0.78, 0.27);
        // Side vent louvers
        for (let i = 0; i < 4; i++) {
          addBox(root, 0.02, 0.03, 0.26, darkSteel, 0.378, 0.38 + i * 0.08, 0);
        }
        // High-voltage warning plate decal
        const warn = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), makeMat('#ffffff', { map: getCabinetLabelTex(), roughness: 0.4, flat: false }));
        warn.position.set(0, 0.94, 0.258); root.add(warn);
        // Short stubby telemetry whip antenna
        addCyl(root, 0.010, 0.014, 0.34, 6, darkSteel, -0.22, 1.56, -0.10);
      }

      else if (id === 'bus_stop') {
        const glassMat = new THREE.MeshStandardMaterial({
          color: 0x9ec5df, roughness: 0.14, metalness: 0.22,
          transparent: true, opacity: 0.34, side: THREE.DoubleSide
        });
        const woodMat = makeMat('#855e3b', { roughness: 0.82, dustWeight: 0.18 });
        // Base curb strip under shelter
        addBox(root, 3.20, 0.04, 1.48, concMat, 0, 0.02, 0);
        // 4 structural uprights
        [-1.42, 1.42].forEach((px) => {
          addBox(root, 0.08, 2.40, 0.08, darkSteel, px, 1.24, -0.58);
          addBox(root, 0.07, 2.28, 0.07, darkSteel, px, 1.18,  0.48);
        });
        // Sloped overhead cantilever canopy roof
        addBox(root, 3.32, 0.10, 1.62, darkSteel, 0, 2.46, -0.02, 0.05, 0, 0);
        addBox(root, 3.22, 0.04, 1.50, alumMat,   0, 2.41, -0.02, 0.05, 0, 0);
        // Tempered glass rear & side windbreaks framed by crisp slim aluminum mullions
        addBox(root, 2.78, 1.88, 0.03, glassMat, 0, 1.28, -0.58);
        addBox(root, 2.78, 0.045, 0.05, alumMat, 0, 0.34, -0.58);
        addBox(root, 2.78, 0.045, 0.05, alumMat, 0, 2.22, -0.58);
        addBox(root, 0.045, 1.88, 0.05, alumMat, 0, 1.28, -0.58);
        addBox(root, 0.03, 1.88, 0.98, glassMat, -1.42, 1.28, -0.06);
        addBox(root, 0.05, 0.045, 1.00, alumMat, -1.42, 0.34, -0.06);
        addBox(root, 0.05, 0.045, 1.00, alumMat, -1.42, 2.22, -0.06);
        // Timber & steel bench seat
        addBox(root, 1.92, 0.06, 0.42, woodMat, -0.18, 0.48, -0.24);
        [-0.90, 0.54].forEach((bx) => addBox(root, 0.06, 0.44, 0.38, darkSteel, bx, 0.24, -0.24));
        // Full-height illuminated Damascus transit route map lightbox on right panel
        const posterTex = getBusPosterTex();
        const boxTex = getStreetBladeTex('موقف باص — دمشق', 'BUS STOP · CITY', '#1e3a8a');
        addBox(root, 0.12, 1.54, 0.98, darkSteel, 1.42, 1.32, -0.05);
        const adFace = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.32), makeMat('#ffffff', {
          map: posterTex, emissive: 0x2563eb, emissiveIntensity: state.lampsOn ? 0.38 : 0, roughness: 0.24, flat: false
        }));
        adFace.position.set(1.486, 1.32, -0.05); adFace.rotation.y = Math.PI / 2; root.add(adFace);
        const adFace2 = adFace.clone();
        adFace2.position.x = 1.354; adFace2.rotation.y = -Math.PI / 2; root.add(adFace2);
        // Overhead bilingual bus sign strip on canopy fascia
        const roofSign = new THREE.Mesh(new THREE.PlaneGeometry(1.10, 0.26), makeMat('#ffffff', { map: boxTex, roughness: 0.3, flat: false }));
        roofSign.position.set(0.88, 2.48, 0.798); root.add(roofSign);
      }

      return root;
    }

    // Dual-aspect pedestrian signal box facing +Z
    function createPedSignalHead(isTemp, phaseGroup = 'NS') {
      const g = new THREE.Group();
      const bodyMat = makeMat('#22252b', { roughness: 0.54, metalness: 0.42 });
      const visorMat = makeMat('#16181d', { roughness: 0.62, side: THREE.DoubleSide });
      addBox(g, 0.28, 0.54, 0.22, bodyMat, 0, 0, 0);

      const stopMat = new THREE.MeshStandardMaterial({
        map: getPedIconTex('stop'), color: 0xffffff,
        emissive: 0xef4444, emissiveIntensity: 1.0, roughness: 0.2
      });
      const walkMat = new THREE.MeshStandardMaterial({
        map: getPedIconTex('walk'), color: 0xffffff,
        emissive: 0x22c55e, emissiveIntensity: 0.0, roughness: 0.2
      });
      const topScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.20), stopMat);
      topScreen.position.set(0, 0.125, 0.114); g.add(topScreen);
      const botScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.20), walkMat);
      botScreen.position.set(0, -0.125, 0.114); g.add(botScreen);

      // Protective square visors
      [0.125, -0.125].forEach((vy) => {
        addBox(g, 0.22, 0.018, 0.14, visorMat, 0, vy + 0.105, 0.175);
      });

      if (!isTemp) {
        signalHandles.push({ type: 'ped', phaseGroup, stopMat, walkMat });
      } else {
        stopMat.emissiveIntensity = 1.1;
        walkMat.emissiveIntensity = 0.0;
      }
      return g;
    }

  return {
    state, build: buildAsset, buildPedSignal: createPedSignalHead, buildSignalHead: createSignalHead,
    takeHandles() { const h = { signals: signalHandles, lamps: lampEmissives, pools: lampPools }; signalHandles = []; lampEmissives = []; lampPools = []; return h; }
  };
}

// Syrian Horizons fleet: eight low-poly vehicles (sedan, pickup, Kia Rio/Cerato/Picanto, Hyundai Tucson/H-100/H-1)
// built from the Fleet Studio. Geometry is baked per material so a whole car costs about one draw call per material,
// with the four wheels kept as separate spinning / steering groups.

export function createFleet(THREE, mergeGeometries) {
  const texCache = {};
  const wheelSpins = [], steerPivots = [];
  const easeInOutCubic = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const tagClickable = () => {};
  const state = { paint: '#c8cdd4' };

        const SPECS = {
          sedan: {
            name: "'90s Sedan", plate: '412-890', bodyType: 'sedan',
            L: 4.38, W: 1.74, sillY: 0.21, wheelR: 0.30, tireW: 0.20, rimRatio: 0.62,
            frontWheelZ: 1.30, rearWheelZ: -1.30,
            noseTopY: 0.74, beltY: 0.88, beltYRear: 0.90, roofY: 1.39,
            baseFrontZ: 0.84, roofFrontZ: 0.34, roofRearZ: -0.78, baseRearZ: -1.32,
            cabinInset: 0.16, rimStyle: 'retro6', caliperColor: 0x6b7280, grilleStyle: 'classic',
            doors: '4door', rearOpen: 'trunk', hasHood: true
          },
          pickup: {
            name: 'Desert Pickup', plate: '819-204', bodyType: 'pickup',
            L: 4.96, W: 1.84, sillY: 0.29, wheelR: 0.37, tireW: 0.25, rimRatio: 0.54,
            frontWheelZ: 1.48, rearWheelZ: -1.42,
            noseTopY: 0.96, beltY: 1.08, beltYRear: 1.08, roofY: 1.72,
            baseFrontZ: 1.18, roofFrontZ: 0.72, roofRearZ: -0.22, baseRearZ: -0.26,
            cabinInset: 0.14, rimStyle: 'offroad6', caliperColor: 0x6b7280, grilleStyle: 'pickup',
            doors: '2door', rearOpen: 'tailgate', hasHood: true, bullbar: true, rollbar: true, treadLugs: true
          },
          rio: {
            name: 'Kia Rio', plate: '518-204', bodyType: 'sedan',
            L: 4.26, W: 1.72, sillY: 0.20, wheelR: 0.30, tireW: 0.20, rimRatio: 0.64,
            frontWheelZ: 1.28, rearWheelZ: -1.28,
            noseTopY: 0.72, beltY: 0.88, beltYRear: 0.92, roofY: 1.42,
            baseFrontZ: 0.88, roofFrontZ: 0.34, roofRearZ: -0.76, baseRearZ: -1.34,
            cabinInset: 0.16, rimStyle: 'twin5', caliperColor: 0x6b7280, grilleStyle: 'tiger',
            doors: '4door', rearOpen: 'trunk', hasHood: true
          },
          cerato: {
            name: 'Kia Cerato', plate: '104-892', bodyType: 'sedan',
            L: 4.54, W: 1.78, sillY: 0.20, wheelR: 0.32, tireW: 0.22, rimRatio: 0.66,
            frontWheelZ: 1.36, rearWheelZ: -1.36,
            noseTopY: 0.72, beltY: 0.87, beltYRear: 0.91, roofY: 1.40,
            baseFrontZ: 0.96, roofFrontZ: 0.38, roofRearZ: -0.78, baseRearZ: -1.40,
            cabinInset: 0.17, rimStyle: 'spoke10', caliperColor: 0xdc2626, grilleStyle: 'tiger',
            doors: '4door', rearOpen: 'trunk', hasHood: true, dualExhaust: true, lipSpoiler: true
          },
          picanto: {
            name: 'Kia Picanto', plate: '772-315', bodyType: 'hatch',
            L: 3.60, W: 1.60, sillY: 0.20, wheelR: 0.27, tireW: 0.18, rimRatio: 0.64,
            frontWheelZ: 1.18, rearWheelZ: -1.18,
            noseTopY: 0.74, beltY: 0.89, beltYRear: 0.93, roofY: 1.45,
            baseFrontZ: 0.82, roofFrontZ: 0.32, roofRearZ: -1.32, baseRearZ: -1.60,
            cabinInset: 0.14, rimStyle: 'spoke8', caliperColor: 0x6b7280, grilleStyle: 'tiger',
            doors: '4door', rearOpen: 'liftgate', hasHood: true, rearWiper: true, roofSpoiler: true
          },
          tucson: {
            name: 'Hyundai Tucson', plate: '309-641', bodyType: 'suv',
            L: 4.48, W: 1.86, sillY: 0.28, wheelR: 0.37, tireW: 0.24, rimRatio: 0.56,
            frontWheelZ: 1.36, rearWheelZ: -1.36,
            noseTopY: 0.92, beltY: 1.05, beltYRear: 1.08, roofY: 1.64,
            baseFrontZ: 0.98, roofFrontZ: 0.42, roofRearZ: -1.60, baseRearZ: -2.02,
            cabinInset: 0.15, rimStyle: 'split5', caliperColor: 0xdc2626, grilleStyle: 'tucson',
            doors: '4door', rearOpen: 'liftgate', hasHood: true, cladding: true, roofRails: true, rearWiper: true, roofSpoiler: true
          },
          porter: {
            name: 'Hyundai H-100', plate: '842-119', bodyType: 'flatbed',
            L: 4.82, W: 1.78, sillY: 0.26, wheelR: 0.32, tireW: 0.22, rimRatio: 0.54,
            frontWheelZ: 1.56, rearWheelZ: -1.04,
            noseTopY: 1.05, beltY: 1.18, beltYRear: 1.18, roofY: 1.92,
            baseFrontZ: 2.22, roofFrontZ: 1.86, roofRearZ: 0.88, baseRearZ: 0.84,
            cabinInset: 0.09, rimStyle: 'steel6', caliperColor: 0x6b7280, grilleStyle: 'slat',
            doors: '2door', rearOpen: 'tailgate', hasHood: false, mudflaps: true
          },
          h1: {
            name: 'Hyundai H-1 Van', plate: '615-088', bodyType: 'van',
            L: 5.05, W: 1.90, sillY: 0.23, wheelR: 0.34, tireW: 0.22, rimRatio: 0.58,
            frontWheelZ: 1.56, rearWheelZ: -1.56,
            noseTopY: 0.92, beltY: 1.14, beltYRear: 1.14, roofY: 1.88,
            baseFrontZ: 1.76, roofFrontZ: 1.24, roofRearZ: -2.18, baseRearZ: -2.42,
            cabinInset: 0.09, rimStyle: 'slot5', caliperColor: 0x6b7280, grilleStyle: 'slat',
            doors: 'van', rearOpen: 'liftgate', hasHood: true, rearWiper: true
          }
        };
        function getPlateTex(numText) {
          const k = `plate_${numText}`;
          if (texCache[k]) return texCache[k];
          const c = document.createElement('canvas');
          c.width = 256; c.height = 68;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#f4f4f1'; ctx.fillRect(0, 0, 256, 68);
          ctx.strokeStyle = '#18181b'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 250, 62);
          ctx.fillStyle = '#1d4ed8'; ctx.fillRect(6, 6, 38, 56);
          ctx.fillStyle = '#ffffff'; ctx.font = 'bold 14px Inter, sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('SY', 25, 29); ctx.fillText('R', 25, 48);
          ctx.fillStyle = '#111216'; ctx.font = 'bold 36px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(numText, 148, 36);
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return (texCache[k] = t);
        }
        function getGaugeTex() {
          if (texCache.gauge) return texCache.gauge;
          const c = document.createElement('canvas');
          c.width = 256; c.height = 80;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#101216'; ctx.fillRect(0, 0, 256, 80);
          ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(64, 42, 24, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(192, 42, 24, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#e5e7eb'; ctx.fillRect(108, 24, 40, 28);
          ctx.strokeStyle = '#f59e0b';
          ctx.beginPath(); ctx.moveTo(64, 42); ctx.lineTo(76, 26); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(192, 42); ctx.lineTo(180, 28); ctx.stroke();
          return (texCache.gauge = new THREE.CanvasTexture(c));
        }
        function getTaxiTex() {
          if (texCache.taxi) return texCache.taxi;
          const c = document.createElement('canvas');
          c.width = 256; c.height = 96;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#eab308'; ctx.fillRect(0, 0, 256, 96);
          ctx.strokeStyle = '#111216'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, 248, 88);
          ctx.fillStyle = '#111216'; ctx.font = 'bold 52px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('TAXI', 128, 50);
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          return (texCache.taxi = t);
        }
        function extrudeSideProfile(points2D, thickness, mat, name = '') {
          const shape = new THREE.Shape();
          shape.moveTo(points2D[0][0], points2D[0][1]);
          for (let i = 1; i < points2D.length; i++) shape.lineTo(points2D[i][0], points2D[i][1]);
          shape.closePath();
          const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 1 });
          geo.translate(0, 0, -thickness / 2);
          geo.rotateY(-Math.PI / 2);
          geo.computeVertexNormals();
          const mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = true; mesh.receiveShadow = true;
          if (name) mesh.name = name;
          return mesh;
        }
    
        function computeArchArc(wcZ, wheelR, sillY, archGap = 0.055, segs = 10) {
          const archR = wheelR + archGap;
          const sinLimit = Math.max(-0.98, Math.min(0.98, (sillY - wheelR) / archR));
          const alpha = Math.asin(sinLimit);
          const xSpan = Math.cos(alpha) * archR;
          const pts = [];
          for (let i = 0; i <= segs; i++) {
            const t = i / segs;
            const angle = (Math.PI - alpha) * (1 - t) + alpha * t;
            pts.push([wcZ + Math.cos(angle) * archR, Math.max(sillY, wheelR + Math.sin(angle) * archR)]);
          }
          return { archR, alpha, xSpan, pts };
        }
    
        function beamBetween(p1, p2, wX, wZ, mat, name = '') {
          const dir = new THREE.Vector3().subVectors(p2, p1);
          const len = dir.length();
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(wX, len + 0.016, wZ), mat);
          mesh.position.copy(p1).addScaledVector(dir, 0.5);
          mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
          mesh.castShadow = true; mesh.receiveShadow = true;
          if (name) mesh.name = name;
          return mesh;
        }
    
        function quadBetween(pBL, pBR, pTR, pTL, mat, name = '') {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
            pBL.x, pBL.y, pBL.z, pBR.x, pBR.y, pBR.z, pTR.x, pTR.y, pTR.z,
            pBL.x, pBL.y, pBL.z, pTR.x, pTR.y, pTR.z, pTL.x, pTL.y, pTL.z
          ]), 3));
          geo.computeVertexNormals();
          const mesh = new THREE.Mesh(geo, mat);
          if (name) mesh.name = name;
          return mesh;
        }
        function addBox(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, name = '') {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
          m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
          m.castShadow = true; m.receiveShadow = true;
          if (name) m.name = name;
          parent.add(m);
          return m;
        }
        function buildWheel(name, r, w, rimRatio, rimStyle, caliperColor, tireMat, treadLugs, isFront, isTemp) {
          const isLeft = name.endsWith('L'); // +X side of car
          const root = new THREE.Group();
          root.name = isFront ? `Steer_${name.slice(-2)}` : `Axle_${name.slice(-2)}`;
    
          const spin = new THREE.Group();
          spin.name = name;
          root.add(spin);
    
          // Build inner wheel contents strictly in local +X = OUTWARD space
          const wheelFace = new THREE.Group();
          if (!isLeft) wheelFace.rotation.y = Math.PI; // clean mirror, zero negative scale!
          spin.add(wheelFace);
    
          const hw = w / 2;
          const rRim = r * rimRatio;
          const rShoulder = r * 0.96;
    
          // (a) HOLLOW TIRE via LatheGeometry (leaves center 100% open!)
          const profile = [
            new THREE.Vector2(rRim,       -hw * 0.88),
            new THREE.Vector2(rRim * 1.15,-hw * 0.98),
            new THREE.Vector2(rShoulder,  -hw * 0.96),
            new THREE.Vector2(r,          -hw * 0.78),
            new THREE.Vector2(r,          -hw * 0.26),
            new THREE.Vector2(r - 0.011,  -hw * 0.22), // subtle tread groove 1
            new THREE.Vector2(r - 0.011,  -hw * 0.14),
            new THREE.Vector2(r,          -hw * 0.10),
            new THREE.Vector2(r,           hw * 0.10),
            new THREE.Vector2(r - 0.011,   hw * 0.14), // subtle tread groove 2
            new THREE.Vector2(r - 0.011,   hw * 0.22),
            new THREE.Vector2(r,           hw * 0.26),
            new THREE.Vector2(r,           hw * 0.78),
            new THREE.Vector2(rShoulder,   hw * 0.96),
            new THREE.Vector2(rRim * 1.15, hw * 0.98),
            new THREE.Vector2(rRim,        hw * 0.88),
            new THREE.Vector2(rRim,       -hw * 0.88)
          ];
          const tireGeo = new THREE.LatheGeometry(profile, 24);
          tireGeo.rotateZ(-Math.PI / 2); // Y lathe axis -> X axle, outer bead at +X!
          tireGeo.computeVertexNormals();
          const tire = new THREE.Mesh(tireGeo, tireMat);
          tire.castShadow = true; tire.receiveShadow = true;
          wheelFace.add(tire);
    
          // Raised off-road tread lugs for Desert Pickup
          if (treadLugs) {
            const lugCount = 16;
            for (let i = 0; i < lugCount; i++) {
              const ang = (i / lugCount) * Math.PI * 2;
              const lug = new THREE.Mesh(new THREE.BoxGeometry(w * 0.76, 0.018, 0.045), tireMat);
              lug.position.set(0, Math.cos(ang) * (r + 0.004), Math.sin(ang) * (r + 0.004));
              lug.rotation.x = -ang;
              wheelFace.add(lug);
            }
          }
    
          // Shared rim materials
          const rimSilver = new THREE.MeshStandardMaterial({ color: 0xcfd5dd, metalness: 0.85, roughness: 0.24, flatShading: true });
          const rimGunmetal = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.78, roughness: 0.30, flatShading: true });
          const drumMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.88, metalness: 0.2 });
          const rotorMat = new THREE.MeshStandardMaterial({ color: 0x949ca8, metalness: 0.85, roughness: 0.32, flatShading: true });
          const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe5e9f0, metalness: 0.92, roughness: 0.16 });
    
          // (b) DEEP-DISH ALLOY RIM BARREL (open-ended) + bright stepped outer lip
          const barrel = new THREE.Mesh(
            new THREE.CylinderGeometry(rRim, rRim, w * 0.92, 20, 1, true).rotateZ(-Math.PI / 2),
            rimStyle === 'spoke10' ? rimGunmetal : rimSilver
          );
          wheelFace.add(barrel);
    
          const outerLip = new THREE.Mesh(
            new THREE.TorusGeometry(rRim - 0.008, 0.017, 8, 24).rotateY(Math.PI / 2),
            rimSilver
          );
          outerLip.position.x = hw * 0.88;
          wheelFace.add(outerLip);
    
          // (c) DARK INNER DRUM BACKDROP (recessed deep inside barrel for depth!)
          const drum = new THREE.Mesh(
            new THREE.CylinderGeometry(rRim * 0.96, rRim * 0.96, 0.02, 20).rotateZ(-Math.PI / 2),
            drumMat
          );
          drum.position.x = hw * 0.04;
          wheelFace.add(drum);
    
          // (d) BRAKE ROTOR (rotating with wheel, recessed behind spokes)
          const rotor = new THREE.Mesh(
            new THREE.CylinderGeometry(rRim * 0.80, rRim * 0.80, 0.024, 18).rotateZ(-Math.PI / 2),
            rotorMat
          );
          rotor.position.x = hw * 0.30;
          wheelFace.add(rotor);
    
          // Static BRAKE CALIPER attached to root (NOT spinning with the wheel!)
          const calGroup = new THREE.Group();
          if (!isLeft) calGroup.rotation.y = Math.PI;
          const caliper = new THREE.Mesh(
            new THREE.BoxGeometry(0.052, 0.115, 0.075),
            new THREE.MeshStandardMaterial({ color: caliperColor, roughness: 0.35, metalness: 0.25, flatShading: true })
          );
          caliper.position.set(hw * 0.38, rRim * 0.22, -rRim * 0.56);
          calGroup.add(caliper);
          root.add(calGroup);
    
          // (e) UNIQUE SCULPTED 3D SPOKES & HUB (strictly outward at hw * 0.72..0.84)
          const spokeX = hw * 0.74;
          const addSpoke = (ang, len, thick, mat = rimSilver, xOff = 0) => {
            const sp = new THREE.Mesh(new THREE.BoxGeometry(0.032, len, thick), mat);
            sp.position.set(spokeX + xOff, Math.cos(ang) * (rRim * 0.48), Math.sin(ang) * (rRim * 0.48));
            sp.rotation.x = -ang;
            wheelFace.add(sp);
          };
    
          const addLugs = (count, rad) => {
            for (let i = 0; i < count; i++) {
              const a = (i / count) * Math.PI * 2;
              const lug = new THREE.Mesh(
                new THREE.CylinderGeometry(0.011, 0.011, 0.028, 6).rotateZ(-Math.PI / 2),
                chromeMat
              );
              lug.position.set(spokeX + 0.028, Math.cos(a) * rad, Math.sin(a) * rad);
              wheelFace.add(lug);
            }
          };
    
          if (rimStyle === 'retro6') {
            // '90s Sedan: classic silver 6-hole stamped alloy dish + chrome trim ring
            const dish = new THREE.Mesh(
              new THREE.CylinderGeometry(rRim * 0.94, rRim * 0.94, 0.022, 18).rotateZ(-Math.PI / 2),
              rimSilver
            );
            dish.position.x = spokeX - 0.02;
            wheelFace.add(dish);
            for (let i = 0; i < 6; i++) {
              const a = (i / 6) * Math.PI * 2;
              const hole = new THREE.Mesh(
                new THREE.CylinderGeometry(rRim * 0.14, rRim * 0.14, 0.028, 8).rotateZ(-Math.PI / 2),
                drumMat
              );
              hole.position.set(spokeX - 0.01, Math.cos(a) * (rRim * 0.58), Math.sin(a) * (rRim * 0.58));
              wheelFace.add(hole);
            }
            addLugs(4, rRim * 0.27);
          } else if (rimStyle === 'offroad6') {
            for (let i = 0; i < 6; i++) addSpoke((i / 6) * Math.PI * 2, rRim * 0.90, 0.052, rimSilver);
            addLugs(6, rRim * 0.28);
          } else if (rimStyle === 'twin5') {
            for (let i = 0; i < 5; i++) {
              const a = (i / 5) * Math.PI * 2;
              addSpoke(a - 0.14, rRim * 0.88, 0.028, rimSilver);
              addSpoke(a + 0.14, rRim * 0.88, 0.028, rimSilver);
            }
            addLugs(4, rRim * 0.24);
          } else if (rimStyle === 'spoke10') {
            for (let i = 0; i < 10; i++) addSpoke((i / 10) * Math.PI * 2, rRim * 0.90, 0.024, i % 2 === 0 ? rimSilver : rimGunmetal);
            addLugs(5, rRim * 0.25);
          } else if (rimStyle === 'spoke8') {
            for (let i = 0; i < 8; i++) addSpoke((i / 8) * Math.PI * 2, rRim * 0.90, 0.030, rimSilver);
            addLugs(4, rRim * 0.24);
          } else if (rimStyle === 'split5') {
            for (let i = 0; i < 5; i++) {
              const a = (i / 5) * Math.PI * 2;
              addSpoke(a - 0.11, rRim * 0.90, 0.034, rimSilver);
              addSpoke(a + 0.11, rRim * 0.90, 0.024, rimGunmetal, -0.008);
            }
            addLugs(5, rRim * 0.26);
          } else if (rimStyle === 'steel6') {
            const dish = new THREE.Mesh(
              new THREE.CylinderGeometry(rRim * 0.94, rRim * 0.94, 0.026, 16).rotateZ(-Math.PI / 2),
              new THREE.MeshStandardMaterial({ color: 0xaab2bd, metalness: 0.65, roughness: 0.38, flatShading: true })
            );
            dish.position.x = spokeX - 0.03;
            wheelFace.add(dish);
            addLugs(6, rRim * 0.30);
          } else {
            // slot5 (H-1 Van)
            const dish = new THREE.Mesh(
              new THREE.CylinderGeometry(rRim * 0.94, rRim * 0.94, 0.024, 16).rotateZ(-Math.PI / 2),
              rimSilver
            );
            dish.position.x = spokeX - 0.02;
            wheelFace.add(dish);
            for (let i = 0; i < 5; i++) {
              const a = (i / 5) * Math.PI * 2;
              const slot = new THREE.Mesh(new THREE.BoxGeometry(0.03, rRim * 0.22, rRim * 0.34), drumMat);
              slot.position.set(spokeX - 0.008, Math.cos(a) * (rRim * 0.56), Math.sin(a) * (rRim * 0.56));
              slot.rotation.x = -a;
              wheelFace.add(slot);
            }
            addLugs(5, rRim * 0.26);
          }
    
          // Center hub cap + recessed dark badge
          const hub = new THREE.Mesh(
            new THREE.CylinderGeometry(rRim * 0.22, rRim * 0.25, 0.045, 12).rotateZ(-Math.PI / 2),
            rimStyle === 'steel6' ? rimGunmetal : rimSilver
          );
          hub.position.x = spokeX + 0.018;
          wheelFace.add(hub);
    
          const badge = new THREE.Mesh(
            new THREE.CylinderGeometry(rRim * 0.13, rRim * 0.13, 0.012, 12).rotateZ(-Math.PI / 2),
            drumMat
          );
          badge.position.x = spokeX + 0.040;
          wheelFace.add(badge);
    
          wheelSpins.push(spin);
          if (isFront) steerPivots.push(root);
          return root;
        }
        function buildVehicle(key, opts = {}) {
          const sp = SPECS[key];
          const isTemp = !!opts.isTemp;
          const lightsOn = opts.lights ?? true;
          const dustAmt = (opts.dust ?? 0) / 100;
          const localPanels = [];
    
          const root = new THREE.Group();
          root.name = `SyrianHorizons_${key}`;
    
          const halfL = sp.L / 2;
          const halfW = sp.W / 2;
          const zRear = -halfL;
          const zFront = halfL;
          const wallT = 0.085;
          const floorY = sp.sillY + 0.055;
          const rockerTopY = floorY + 0.10;
    
          const fArch = computeArchArc(sp.frontWheelZ, sp.wheelR, sp.sillY, 0.055, 10);
          const rArch = computeArchArc(sp.rearWheelZ, sp.wheelR, sp.sillY, 0.055, 10);
    
          // Materials
          const baseColor = new THREE.Color(opts.paint ?? '#c8cdd4');
          const dustColor = new THREE.Color('#bfa888');
          const paintMat = new THREE.MeshStandardMaterial({
            color: baseColor.clone().lerp(dustColor, dustAmt * 0.16),
            roughness: 0.40 + dustAmt * 0.36, metalness: 0.18, flatShading: true
          });
          root.userData.paintMat = paintMat;
    
          const trimMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color('#1a1c21').lerp(dustColor, dustAmt * 0.22),
            roughness: 0.84, metalness: 0.08, flatShading: true
          });
          const underMat = new THREE.MeshStandardMaterial({
            color: '#131519', roughness: 0.92, metalness: 0.08, flatShading: true
          });
          const linerMat = new THREE.MeshStandardMaterial({
            color: '#17191f', roughness: 0.92, metalness: 0.05, flatShading: true, side: THREE.DoubleSide
          });
          const chromeMat = new THREE.MeshStandardMaterial({
            color: '#d8dde4', roughness: 0.22, metalness: 0.85, flatShading: true
          });
          const glassMat = new THREE.MeshStandardMaterial({
            color: 0x223344, roughness: 0.12, metalness: 0.22,
            transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false
          });
          const tireMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color('#22252b').lerp(dustColor, dustAmt * 0.36),
            roughness: 0.85, metalness: 0.05, flatShading: true
          });
          
    
          const hlMat = new THREE.MeshStandardMaterial({
            color: 0xfffce8, emissive: 0xffeeb0, emissiveIntensity: lightsOn ? 1.9 : 0.0, roughness: 0.12, flatShading: true
          });
          const amberMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: lightsOn ? 0.95 : 0.0, roughness: 0.2, flatShading: true
          });
          const tlMat = new THREE.MeshStandardMaterial({
            color: 0xb91c1c, emissive: 0xdc2626, emissiveIntensity: lightsOn ? 1.35 : 0.1, roughness: 0.2, flatShading: true
          });
          root.userData.hlMat = hlMat; root.userData.tlMat = tlMat;
    
          const bodyGroup = new THREE.Group();
          bodyGroup.name = 'Body';
          root.add(bodyGroup);
    
          // Canonical door Z bounds: rear door shutline strictly forward of wheelRearZ + wheelArchR + 0.025!
          const rearArchClearZ = sp.rearWheelZ + rArch.archR + 0.025;
          const frontDoorZFront = sp.baseFrontZ - 0.02;
          const midZ = sp.doors === '4door' ? (sp.baseFrontZ + sp.baseRearZ) * 0.46 :
                       sp.doors === 'van'   ? sp.baseFrontZ - 0.92 :
                                              sp.baseRearZ + 0.04;
          const rearDoorZRear = sp.doors === '4door' ? Math.max(sp.baseRearZ + 0.04, rearArchClearZ) :
                                sp.doors === 'van'   ? rearArchClearZ + 0.04 :
                                                       midZ;
    
          // =====================================================================
          // A. HOLLOW LOWER BODY: Front Fenders + Rocker Sills + Rear Quarters
          // =====================================================================
          const frontFenderPts = [
            [frontDoorZFront, sp.sillY],
            [sp.frontWheelZ - fArch.xSpan, sp.sillY],
            ...fArch.pts,
            [zFront, sp.sillY + 0.04],
            [zFront, sp.noseTopY],
            [sp.baseFrontZ, sp.beltY],
            [frontDoorZFront, sp.beltY]
          ];
          [-1, 1].forEach((s) => {
            const ff = extrudeSideProfile(frontFenderPts, wallT, paintMat, `FrontFender_${s < 0 ? 'R' : 'L'}`);
            ff.position.x = s * (halfW - wallT / 2);
            bodyGroup.add(ff);
    
            // Rocker sill rail strictly between front & rear wheel arches
            const sillStart = sp.bodyType === 'flatbed' ? sp.baseRearZ : Math.max(sp.rearWheelZ + rArch.xSpan, sp.doors === '2door' ? sp.baseRearZ : rearDoorZRear);
            const sillLen = Math.max(0.4, frontDoorZFront - sillStart);
            addBox(bodyGroup, wallT, rockerTopY - sp.sillY, sillLen, paintMat, s * (halfW - wallT / 2), (sp.sillY + rockerTopY) / 2, (frontDoorZFront + sillStart) / 2);
    
            // Rear Quarter Panel (except H-100 flatbed cab-over)
            if (sp.bodyType !== 'flatbed') {
              const rqStart = sp.doors === '2door' ? sp.baseRearZ : rearDoorZRear;
              const rqPts = [
                [zRear, sp.sillY + 0.04],
                [sp.rearWheelZ - rArch.xSpan, sp.sillY],
                ...rArch.pts,
                [rqStart, sp.sillY],
                [rqStart, sp.beltYRear],
                [zRear, sp.beltYRear - 0.05]
              ];
              const rq = extrudeSideProfile(rqPts, wallT, paintMat, `RearQuarter_${s < 0 ? 'R' : 'L'}`);
              rq.position.x = s * (halfW - wallT / 2);
              bodyGroup.add(rq);
            }
          });
    
          // Continuous wheel-arch lip flares & capped recessed inner wheel-well liners
          const archPairs = sp.bodyType === 'flatbed'
            ? [{ arch: fArch, z: sp.frontWheelZ }]
            : [{ arch: rArch, z: sp.rearWheelZ }, { arch: fArch, z: sp.frontWheelZ }];
    
          archPairs.forEach(({ arch, z }) => {
            const flarePts = [...arch.pts];
            for (let i = arch.pts.length - 1; i >= 0; i--) {
              const [az, ay] = arch.pts[i];
              const ang = Math.atan2(ay - sp.wheelR, az - z);
              flarePts.push([z + Math.cos(ang) * (arch.archR + 0.036), Math.max(sp.sillY, sp.wheelR + Math.sin(ang) * (arch.archR + 0.036))]);
            }
            const flareMat = sp.cladding ? trimMat : paintMat;
            [-1, 1].forEach((side) => {
              const flare = extrudeSideProfile(flarePts, 0.030, flareMat);
              flare.position.x = side * (halfW + 0.008);
              bodyGroup.add(flare);
    
              const wellDepth = sp.tireW + 0.09;
              for (let i = 0; i < arch.pts.length - 1; i++) {
                bodyGroup.add(beamBetween(
                  new THREE.Vector3(side * (halfW - wellDepth / 2 - 0.01), arch.pts[i][1], arch.pts[i][0]),
                  new THREE.Vector3(side * (halfW - wellDepth / 2 - 0.01), arch.pts[i + 1][1], arch.pts[i + 1][0]),
                  wellDepth, 0.028, linerMat
                ));
              }
              // Solid inner backing plate so you can never see through wheel wells across the car
              const splashH = (sp.wheelR + arch.archR) - sp.sillY;
              addBox(bodyGroup, 0.03, splashH, arch.xSpan * 1.94, linerMat, side * (halfW - wellDepth - 0.01), sp.sillY + splashH / 2, z);
            });
          });
    
          // Continuous dark flat underbody floor pan strictly >= sillY
          const innerClearW = Math.max(0.65, sp.W - 2 * (sp.tireW + 0.16));
          addBox(bodyGroup, innerClearW, 0.05, sp.L - 0.28, underMat, 0, sp.sillY + 0.025, 0, 0, 0, 0, 'FloorPan_Center');
          if (sp.bodyType !== 'flatbed') {
            const cabFloorLen = Math.max(0.6, (sp.frontWheelZ - fArch.xSpan) - (sp.rearWheelZ + rArch.xSpan) - 0.04);
            const cabFloorZ = ((sp.frontWheelZ - fArch.xSpan) + (sp.rearWheelZ + rArch.xSpan)) / 2;
            addBox(bodyGroup, sp.W - wallT * 2 + 0.02, 0.05, cabFloorLen, underMat, 0, sp.sillY + 0.025, cabFloorZ);
          }
    
          // Front fascia wall
          const fFasciaH = sp.noseTopY - (sp.sillY + 0.04);
          addBox(bodyGroup, sp.W, fFasciaH, 0.08, paintMat, 0, sp.sillY + 0.04 + fFasciaH / 2, zFront - 0.04, 0, 0, 0, 'Front_Fascia');
    
          // Exhaust muffler & tailpipe
          addBox(bodyGroup, 0.22, 0.08, 0.42, underMat, 0.28, sp.sillY + 0.03, sp.rearWheelZ + 0.55);
          (sp.dualExhaust ? [-0.46, 0.46] : [halfW - 0.34]).forEach((px) => {
            const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.26, 10).rotateX(Math.PI / 2), chromeMat);
            tip.position.set(px, sp.sillY + 0.03, zRear + 0.06);
            bodyGroup.add(tip);
          });
    
          // =====================================================================
          // B. ENGINE BAY (Revealed when Hood opens)
          // =====================================================================
          if (sp.hasHood) {
            const engLen = Math.max(0.5, zFront - sp.baseFrontZ - 0.14);
            const engZ = (zFront + sp.baseFrontZ) / 2;
            const engW = sp.W - 2 * (sp.tireW + 0.18);
            const engFloorY = sp.sillY + 0.22;
            addBox(bodyGroup, engW, 0.04, engLen, underMat, 0, engFloorY, engZ);
            addBox(bodyGroup, 0.42, 0.26, 0.46, new THREE.MeshStandardMaterial({ color: '#4b5563', roughness: 0.55, metalness: 0.5, flatShading: true }), 0, engFloorY + 0.15, engZ - 0.04);
            addBox(bodyGroup, 0.32, 0.07, 0.38, new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.4, metalness: 0.4, flatShading: true }), 0, engFloorY + 0.30, engZ - 0.04);
            addBox(bodyGroup, engW * 0.86, 0.26, 0.06, new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.6, metalness: 0.6, flatShading: true }), 0, engFloorY + 0.16, zFront - 0.22);
            addBox(bodyGroup, 0.18, 0.16, 0.20, trimMat, -engW * 0.34, engFloorY + 0.10, engZ + 0.10);
            addBox(bodyGroup, 0.14, 0.03, 0.04, new THREE.MeshStandardMaterial({ color: '#dc2626' }), -engW * 0.34, engFloorY + 0.19, engZ + 0.10);
            addBox(bodyGroup, 0.20, 0.14, 0.22, trimMat, engW * 0.32, engFloorY + 0.09, engZ + 0.06);
            addBox(bodyGroup, engW - 0.02, 0.03, 0.04, chromeMat, 0, sp.noseTopY - 0.10, engZ - 0.08);
          }
    
          // =====================================================================
          // C. REAR TRUNK / CARGO BAY / FLATBED
          // =====================================================================
          if (sp.bodyType === 'flatbed') {
            const cabH = sp.roofY - sp.sillY;
            addBox(bodyGroup, sp.W, cabH, 0.07, paintMat, 0, sp.sillY + cabH / 2, sp.baseRearZ - 0.04);
            [-0.36, 0.36].forEach((fx) => addBox(bodyGroup, 0.10, 0.14, 3.25, underMat, fx, sp.sillY + 0.14, -0.82));
            const spare = new THREE.Mesh(new THREE.CylinderGeometry(sp.wheelR * 0.88, sp.wheelR * 0.88, 0.16, 12), tireMat);
            spare.position.set(0, sp.sillY + 0.08, -1.92);
            bodyGroup.add(spare);
            const bedLen = 3.12, bedZ = -0.84, bedFloorY = sp.sillY + 0.44;
            addBox(bodyGroup, sp.W + 0.04, 0.08, bedLen, trimMat, 0, bedFloorY, bedZ);
            [-1, 1].forEach((s) => addBox(bodyGroup, 0.06, 0.38, bedLen, paintMat, s * (halfW - 0.01), bedFloorY + 0.22, bedZ));
            addBox(bodyGroup, sp.W - 0.06, 0.05, 0.05, trimMat, 0, sp.roofY - 0.12, bedZ + bedLen / 2 - 0.03);
            [-0.75, 0, 0.75].forEach((rx) => addBox(bodyGroup, 0.04, 0.65, 0.04, trimMat, rx, bedFloorY + 0.72, bedZ + bedLen / 2 - 0.03));
          } else if (sp.bodyType === 'pickup') {
            addBox(bodyGroup, sp.W - 0.06, sp.beltY - sp.sillY, 0.07, paintMat, 0, (sp.beltY + sp.sillY) / 2, sp.baseRearZ - 0.04);
            const bedLen = sp.baseRearZ - zRear - 0.10;
            const bedZ = (sp.baseRearZ + zRear) / 2;
            addBox(bodyGroup, sp.W - wallT * 2 + 0.02, 0.06, bedLen, trimMat, 0, sp.sillY + 0.32, bedZ);
            if (sp.rollbar) {
              const rbZ = sp.baseRearZ - 0.12;
              [-1, 1].forEach((s) => {
                addBox(bodyGroup, 0.06, 0.62, 0.06, trimMat, s * (halfW - 0.18), sp.beltY + 0.30, rbZ);
                bodyGroup.add(beamBetween(
                  new THREE.Vector3(s * (halfW - 0.18), sp.beltY + 0.58, rbZ),
                  new THREE.Vector3(s * (halfW - 0.18), sp.beltY + 0.04, rbZ - 0.85),
                  0.05, 0.05, trimMat
                ));
              });
              addBox(bodyGroup, sp.W - 0.34, 0.06, 0.06, trimMat, 0, sp.beltY + 0.59, rbZ);
            }
          } else {
            const rFasciaH = (sp.beltYRear - 0.05) - (sp.sillY + 0.04);
            if (sp.rearOpen === 'trunk') {
              addBox(bodyGroup, sp.W, rFasciaH * 0.62, 0.08, paintMat, 0, sp.sillY + 0.04 + rFasciaH * 0.31, zRear + 0.04);
            } else {
              addBox(bodyGroup, sp.W, 0.22, 0.08, paintMat, 0, sp.sillY + 0.15, zRear + 0.04);
            }
            const cargoZ = (sp.baseRearZ + zRear) / 2;
            const cargoLen = Math.max(0.45, Math.abs(sp.baseRearZ - zRear) + 0.1);
            addBox(bodyGroup, sp.W - 0.36, 0.04, cargoLen, new THREE.MeshStandardMaterial({ color: '#222429', roughness: 0.96 }), 0, floorY + 0.02, cargoZ);
            const spare = new THREE.Mesh(new THREE.CylinderGeometry(sp.wheelR * 0.72, sp.wheelR * 0.72, 0.08, 12), tireMat);
            spare.position.set(0, floorY + 0.06, cargoZ);
            bodyGroup.add(spare);
          }
    
          // =====================================================================
          // D. CANONICAL SHARED PILLAR CORNERS (ZERO OVERHANG, FLUSH TO C-PILLAR!)
          // =====================================================================
          const wBot = halfW - 0.04;
          const wTop = halfW - sp.cabinInset;
          const A_bot = { z: sp.baseFrontZ, y: sp.beltY };
          const A_top = { z: sp.roofFrontZ, y: sp.roofY };
          const C_bot = { z: sp.baseRearZ,  y: sp.beltYRear };
          const C_top = { z: sp.roofRearZ,  y: sp.roofY };
    
          const tB = (A_bot.z - midZ) / (A_bot.z - C_bot.z);
          const B_bot = { z: midZ, y: THREE.MathUtils.lerp(A_bot.y, C_bot.y, tB) };
          const B_top = { z: THREE.MathUtils.lerp(A_top.z, C_top.z, tB), y: sp.roofY };
    
          const pt = (side, p, isTop) => new THREE.Vector3(side * (isTop ? wTop : wBot), p.y, p.z);
    
          const roofGroup = new THREE.Group();
          roofGroup.name = 'Roof';
          root.add(roofGroup);
    
          [-1, 1].forEach((s) => {
            roofGroup.add(beamBetween(pt(s, A_bot, false), pt(s, A_top, true), 0.062, 0.072, paintMat));
            roofGroup.add(beamBetween(pt(s, C_bot, false), pt(s, C_top, true), 0.072, 0.090, paintMat));
            roofGroup.add(beamBetween(pt(s, A_top, true),  pt(s, C_top, true), 0.068, 0.065, paintMat));
            if (sp.doors === '4door' || sp.doors === 'van') {
              roofGroup.add(beamBetween(pt(s, B_bot, false), pt(s, B_top, true), 0.052, 0.068, trimMat));
              addBox(bodyGroup, 0.052, sp.beltY - rockerTopY, 0.072, trimMat, s * (halfW - wallT / 2), (sp.beltY + rockerTopY) / 2, midZ);
            }
            if (sp.doors === 'van') {
              addBox(bodyGroup, 0.024, 0.04, 1.35, trimMat, s * (halfW + 0.006), sp.beltY - 0.14, sp.rearWheelZ + 0.25);
            }
          });
    
          roofGroup.add(beamBetween(pt(-1, A_top, true), pt(1, A_top, true), 0.065, 0.07, paintMat));
          roofGroup.add(beamBetween(pt(-1, C_top, true), pt(1, C_top, true), 0.065, 0.07, paintMat));
    
          const roofLen = (A_top.z - C_top.z) + 0.08;
          const roofCenterZ = (A_top.z + C_top.z) / 2;
          addBox(roofGroup, 2 * wTop + 0.07, 0.05, roofLen, paintMat, 0, sp.roofY + 0.01, roofCenterZ);
          addBox(roofGroup, 2 * wTop + 0.02, 0.02, roofLen - 0.04, linerMat, 0, sp.roofY - 0.02, roofCenterZ);
    
          const insetZ = (v, dz) => new THREE.Vector3(v.x, v.y, v.z + dz);
          bodyGroup.add(quadBetween(
            insetZ(pt(-1, A_bot, false), -0.015), insetZ(pt(1, A_bot, false), -0.015),
            insetZ(pt(1, A_top, true), -0.015),   insetZ(pt(-1, A_top, true), -0.015),
            glassMat, 'Windshield'
          ));
          if (sp.rearOpen !== 'liftgate') {
            bodyGroup.add(quadBetween(
              insetZ(pt(1, C_bot, false), 0.015), insetZ(pt(-1, C_bot, false), 0.015),
              insetZ(pt(-1, C_top, true), 0.015), insetZ(pt(1, C_top, true), 0.015),
              glassMat, 'RearWindow'
            ));
          }
    
          // Wipers & flush antenna
          const wsN = new THREE.Vector3(0, A_top.z - A_bot.z, -(A_top.y - A_bot.y)).normalize();
          if (wsN.z < 0) wsN.negate();
          [-0.28, 0.22].forEach((wx) => {
            const wB = new THREE.Vector3(wx, A_bot.y + 0.05, A_bot.z - 0.04).addScaledVector(wsN, 0.02);
            bodyGroup.add(beamBetween(wB, wB.clone().add(new THREE.Vector3(0.32, 0.05, -0.04)), 0.018, 0.018, trimMat));
          });
          if (sp.bodyType !== 'flatbed') {
            const fin = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.09, 4), trimMat);
            fin.scale.set(0.55, 1, 1.5);
            fin.position.set(0, sp.roofY + 0.07, sp.roofRearZ + 0.24);
            roofGroup.add(fin);
          }
    
          // =====================================================================
          // E. COMPLETE DEEP HOLLOW INTERIOR (LHD: +X is driver-left)
          // =====================================================================
          const interior = new THREE.Group();
          interior.name = 'Interior';
          root.add(interior);
    
          const innerW = sp.W - wallT * 2;
          const carpetMat  = new THREE.MeshStandardMaterial({ color: '#24262c', roughness: 0.96, flatShading: true });
          const dashMat    = new THREE.MeshStandardMaterial({ color: '#1f2127', roughness: 0.85, flatShading: true });
          const seatMat    = new THREE.MeshStandardMaterial({ color: '#2f323a', roughness: 0.90, flatShading: true });
          const seatInsMat = new THREE.MeshStandardMaterial({ color: '#3d414c', roughness: 0.90, flatShading: true });
    
          const intBackZ = sp.bodyType === 'flatbed' || sp.bodyType === 'pickup' ? sp.baseRearZ : sp.baseRearZ + 0.06;
          const intLen = Math.max(0.8, sp.baseFrontZ - intBackZ);
          addBox(interior, innerW, 0.02, intLen, carpetMat, 0, floorY, (sp.baseFrontZ + intBackZ) / 2);
    
          if (!isTemp) {
            domeLight = new THREE.PointLight(0xffe7b8, 0, 3.2);
            domeLight.position.set(0, sp.roofY - 0.12, roofCenterZ);
            interior.add(domeLight);
          }
    
          const dashZ = sp.baseFrontZ - 0.24;
          const dashH = (sp.beltY - 0.02) - (floorY + 0.22);
          addBox(interior, innerW - 0.04, dashH, 0.38, dashMat, 0, floorY + 0.22 + dashH / 2, dashZ);
          addBox(interior, 0.42, 0.12, 0.26, dashMat, 0.34, sp.beltY - 0.02, dashZ + 0.02);
          const gaugeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.09), new THREE.MeshBasicMaterial({ map: getGaugeTex() }));
          gaugeScreen.position.set(0.34, sp.beltY - 0.02, dashZ - 0.115);
          gaugeScreen.rotation.y = Math.PI;
          interior.add(gaugeScreen);
          addBox(interior, 0.26, 0.16, 0.04, new THREE.MeshStandardMaterial({ color: '#111827', emissive: '#1e293b', emissiveIntensity: 0.4 }), 0, sp.beltY - 0.14, dashZ - 0.19);
          addBox(interior, 0.24, 0.28, 0.85, dashMat, 0, floorY + 0.14, dashZ - 0.54);
          addBox(interior, 0.03, 0.18, 0.03, chromeMat, 0, floorY + 0.36, dashZ - 0.36, 0.15, 0, 0);
          addBox(interior, 0.05, 0.05, 0.05, trimMat, 0, floorY + 0.46, dashZ - 0.34);
    
          const swGroup = new THREE.Group();
          swGroup.name = 'SteeringWheel';
          swGroup.position.set(0.34, sp.beltY - 0.06, dashZ - 0.26);
          swGroup.rotation.x = -0.42;
          swGroup.add(new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.020, 6, 12), trimMat));
          swGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.045, 8).rotateX(Math.PI / 2), dashMat));
          [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].forEach((ang) => {
            const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.14, 0.022), chromeMat);
            spoke.position.set(Math.sin(ang) * 0.075, -Math.cos(ang) * 0.075, 0);
            spoke.rotation.z = ang;
            swGroup.add(spoke);
          });
          interior.add(swGroup);
          interior.add(beamBetween(
            new THREE.Vector3(0.34, sp.beltY - 0.06, dashZ - 0.26),
            new THREE.Vector3(0.34, sp.beltY - 0.12, dashZ + 0.05),
            0.052, 0.052, chromeMat
          ));
    
          const addSeat = (x, z, w = 0.44) => {
            addBox(interior, w * 0.84, 0.16, 0.42, dashMat, x, floorY + 0.08, z);
            addBox(interior, w, 0.10, 0.46, seatMat, x, floorY + 0.21, z);
            addBox(interior, w * 0.66, 0.02, 0.34, seatInsMat, x, floorY + 0.265, z);
            addBox(interior, w * 0.96, 0.50, 0.11, seatMat, x, floorY + 0.48, z - 0.20, -0.16, 0, 0);
            [-0.06, 0.06].forEach((rx) => addBox(interior, 0.018, 0.12, 0.018, chromeMat, x + rx, floorY + 0.76, z - 0.25));
            addBox(interior, 0.22, 0.15, 0.09, seatMat, x, floorY + 0.86, z - 0.26);
          };
          const frontSeatZ = dashZ - 0.52;
          root.userData.cabin = { seatX: 0.36, seatZ: frontSeatZ, floorY, seatTopY: floorY + 0.275, beltY: sp.beltY, roofY: sp.roofY, dashZ };
          addSeat(0.36, frontSeatZ);
          addSeat(-0.36, frontSeatZ);
    
          const addBench = (z, w) => {
            addBox(interior, w, 0.18, 0.44, dashMat, 0, floorY + 0.09, z);
            addBox(interior, w, 0.11, 0.46, seatMat, 0, floorY + 0.23, z);
            addBox(interior, w, 0.48, 0.12, seatMat, 0, floorY + 0.50, z - 0.20, -0.14, 0, 0);
            [-w * 0.32, 0, w * 0.32].forEach((hx) => addBox(interior, 0.20, 0.14, 0.09, seatMat, hx, floorY + 0.80, z - 0.25));
          };
          if (sp.bodyType === 'van') {
            addBench(frontSeatZ - 0.92, innerW - 0.14);
            addBench(frontSeatZ - 1.84, innerW - 0.14);
          } else if (sp.bodyType !== 'flatbed' && sp.bodyType !== 'pickup') {
            addBench(sp.baseRearZ + 0.38, innerW - 0.14);
          }
    
          const rvTop = new THREE.Vector3(0, sp.roofY - 0.02, sp.roofFrontZ - 0.04);
          const rvPos = new THREE.Vector3(0, sp.roofY - 0.11, sp.roofFrontZ - 0.08);
          interior.add(beamBetween(rvTop, rvPos, 0.02, 0.02, trimMat));
          addBox(interior, 0.20, 0.055, 0.03, trimMat, rvPos.x, rvPos.y, rvPos.z);
    
          // =====================================================================
          // F. EXACT TRAPEZOID DOORS (ZERO WHEEL-ARCH CLIPPING, ZERO C-PILLAR OVERHANG!)
          // =====================================================================
          function makeDoor(id, label, sideSign, zF, zR, cF_bot, cF_top, cR_bot, cR_top, isFront, isSliding = false) {
            const pivot = new THREE.Group();
            pivot.name = `${id}_Pivot`;
            const hBot = rockerTopY;
            const hTop = sp.beltY;
            const doorH = hTop - hBot;
            const doorMidY = (hBot + hTop) / 2;
            const hingeZ = zF;
            pivot.position.set(sideSign * halfW, doorMidY, hingeZ);
            root.add(pivot);
    
            const len = zF - zR;
            const localZ = -len / 2;
    
            // Outer door skin: clean non-overlapping shape strictly forward of wheelRearZ + archR + 0.025
            addBox(pivot, 0.045, doorH, len - 0.02, paintMat, -sideSign * 0.022, 0, localZ);
            // Inner door card + armrest + pull handle
            addBox(pivot, 0.035, doorH - 0.04, len - 0.06, dashMat, -sideSign * 0.062, 0, localZ);
            addBox(pivot, 0.045, 0.055, len * 0.56, seatInsMat, -sideSign * 0.088, 0.04, localZ);
            addBox(pivot, 0.02, 0.028, 0.11, chromeMat, -sideSign * 0.088, 0.16, localZ + len * 0.18);
            // Outer door handle
            addBox(pivot, 0.025, 0.032, 0.13, trimMat, sideSign * 0.012, doorH * 0.24, -len + 0.18);
    
            // Side wing mirror mounted directly on front door so it swings out naturally
            if (isFront) {
              addBox(pivot, 0.12, 0.055, 0.06, trimMat, sideSign * 0.05, doorH * 0.5 + 0.02, -0.14);
              addBox(pivot, 0.14, 0.10, 0.09, paintMat, sideSign * 0.13, doorH * 0.5 + 0.03, -0.16);
              addBox(pivot, 0.10, 0.075, 0.015, chromeMat, sideSign * 0.13, doorH * 0.5 + 0.03, -0.21);
            }
    
            // Exact 4-corner TRAPEZOID upper window frame & glass matching shared pillar coordinates!
            const toLocal = (worldCorner, isTop) => new THREE.Vector3(
              (isTop ? sideSign * wTop : sideSign * wBot) - pivot.position.x,
              worldCorner.y - pivot.position.y,
              worldCorner.z - pivot.position.z
            );
            const pFB = toLocal(cF_bot, false);
            const pFT = toLocal(cF_top, true);
            const pRB = toLocal(cR_bot, false);
            const pRT = toLocal(cR_top, true);
    
            // Slightly inset along Z so edges run strictly parallel & flush inside pillars (zero overhang!)
            const fBot = pFB.clone().lerp(pRB, 0.03);
            const rBot = pRB.clone().lerp(pFB, 0.03);
            const fTop = pFT.clone().lerp(pRT, 0.04).add(new THREE.Vector3(0, -0.025, 0));
            const rTop = pRT.clone().lerp(pFT, 0.04).add(new THREE.Vector3(0, -0.025, 0));
    
            pivot.add(beamBetween(fBot, fTop, 0.032, 0.036, trimMat));
            pivot.add(beamBetween(rBot, rTop, 0.032, 0.036, trimMat));
            pivot.add(beamBetween(fTop, rTop, 0.032, 0.036, trimMat));
            pivot.add(quadBetween(fBot, rBot, rTop, fTop, glassMat));
    
            tagClickable(pivot, id, isTemp);
    
            if (isSliding) {
              localPanels.push({
                id, label, type: 'slide', pivot, side: sideSign,
                slideDist: Math.min(0.95, len * 0.88),
                basePos: pivot.position.clone(),
                currentT: 0, targetT: 0, isDoor: true
              });
            } else {
              localPanels.push({
                id, label, type: 'hingeY', pivot,
                openAngle: sideSign > 0 ? -1.15 : 1.15,
                basePos: pivot.position.clone(),
                currentT: 0, targetT: 0, isDoor: true
              });
            }
          }
    
          if (sp.doors === '4door') {
            makeDoor('Door_FL', 'Front Left',  +1, frontDoorZFront, midZ,          A_bot, A_top, B_bot, B_top, true,  false);
            makeDoor('Door_FR', 'Front Right', -1, frontDoorZFront, midZ,          A_bot, A_top, B_bot, B_top, true,  false);
            makeDoor('Door_RL', 'Rear Left',   +1, midZ,            rearDoorZRear, B_bot, B_top, C_bot, C_top, false, false);
            makeDoor('Door_RR', 'Rear Right',  -1, midZ,            rearDoorZRear, B_bot, B_top, C_bot, C_top, false, false);
          } else if (sp.doors === '2door') {
            makeDoor('Door_FL', 'Front Left',  +1, frontDoorZFront, sp.baseRearZ, A_bot, A_top, C_bot, C_top, true, false);
            makeDoor('Door_FR', 'Front Right', -1, frontDoorZFront, sp.baseRearZ, A_bot, A_top, C_bot, C_top, true, false);
          } else if (sp.doors === 'van') {
            const sBot = { z: rearDoorZRear, y: sp.beltY };
            const sTop = { z: THREE.MathUtils.lerp(B_top.z, C_top.z, 0.35), y: sp.roofY };
            makeDoor('Door_FL', 'Front Left',  +1, frontDoorZFront, midZ,          A_bot, A_top, B_bot, B_top, true,  false);
            makeDoor('Door_FR', 'Front Right', -1, frontDoorZFront, midZ,          A_bot, A_top, B_bot, B_top, true,  false);
            makeDoor('Slide_L', 'Slide Left',  +1, midZ,            rearDoorZRear, B_bot, B_top, sBot,  sTop,  false, true);
            makeDoor('Slide_R', 'Slide Right', -1, midZ,            rearDoorZRear, B_bot, B_top, sBot,  sTop,  false, true);
          }
    
          // Hood
          if (sp.hasHood) {
            const hoodPivot = new THREE.Group();
            hoodPivot.name = 'Hood_Pivot';
            hoodPivot.position.set(0, sp.beltY - 0.015, sp.baseFrontZ);
            root.add(hoodPivot);
            const hLen = Math.hypot(zFront - sp.baseFrontZ, sp.beltY - sp.noseTopY);
            const hAng = Math.atan2(sp.beltY - sp.noseTopY, zFront - sp.baseFrontZ);
            addBox(hoodPivot, sp.W - wallT * 0.25, 0.048, hLen, paintMat, 0, -Math.sin(hAng) * hLen / 2, Math.cos(hAng) * hLen / 2, hAng, 0, 0);
            addBox(hoodPivot, sp.W - wallT * 1.4, 0.02, hLen - 0.14, underMat, 0, -Math.sin(hAng) * hLen / 2 - 0.025, Math.cos(hAng) * hLen / 2, hAng, 0, 0);
            tagClickable(hoodPivot, 'Hood', isTemp);
            localPanels.push({
              id: 'Hood', label: 'Hood', type: 'hingeX', pivot: hoodPivot,
              openAngle: -0.88, basePos: hoodPivot.position.clone(),
              currentT: 0, targetT: 0, isDoor: false
            });
          }
    
          // Trunk / Liftgate / Tailgate
          if (sp.rearOpen === 'trunk') {
            const trPivot = new THREE.Group();
            trPivot.name = 'Trunk_Pivot';
            trPivot.position.set(0, sp.beltYRear - 0.02, sp.baseRearZ);
            root.add(trPivot);
            const tLen = Math.abs(sp.baseRearZ - zRear);
            addBox(trPivot, sp.W - wallT * 0.4, 0.048, tLen, paintMat, 0, 0, -tLen / 2);
            addBox(trPivot, sp.W - wallT * 0.6, 0.24, 0.05, paintMat, 0, -0.12, -tLen + 0.03);
            tagClickable(trPivot, 'Trunk', isTemp);
            localPanels.push({
              id: 'Trunk', label: 'Trunk', type: 'hingeX', pivot: trPivot,
              openAngle: 1.05, basePos: trPivot.position.clone(),
              currentT: 0, targetT: 0, isDoor: false
            });
          } else if (sp.rearOpen === 'liftgate') {
            const lgPivot = new THREE.Group();
            lgPivot.name = 'Liftgate_Pivot';
            lgPivot.position.set(0, sp.roofY, sp.roofRearZ);
            root.add(lgPivot);
            const lgH = sp.roofY - (sp.sillY + 0.26);
            const dz = sp.baseRearZ - sp.roofRearZ;
            addBox(lgPivot, sp.W - wallT * 0.6, lgH * 0.48, 0.06, paintMat, 0, -lgH * 0.76, dz * 0.5);
            addBox(lgPivot, 2 * wTop - 0.08, lgH * 0.50, 0.03, glassMat, 0, -lgH * 0.26, dz * 0.25, Math.atan2(-dz, lgH) * 0.45, 0, 0);
            if (sp.rearWiper) addBox(lgPivot, 0.34, 0.02, 0.02, trimMat, 0.08, -lgH * 0.52, dz * 0.5 - 0.04, 0, 0, 0.12);
            if (sp.roofSpoiler) addBox(lgPivot, 2 * wTop, 0.045, 0.20, paintMat, 0, 0.02, -0.08);
            tagClickable(lgPivot, 'Liftgate', isTemp);
            localPanels.push({
              id: 'Liftgate', label: 'Liftgate', type: 'hingeX', pivot: lgPivot,
              openAngle: 1.45, basePos: lgPivot.position.clone(),
              currentT: 0, targetT: 0, isDoor: false
            });
          } else if (sp.rearOpen === 'tailgate') {
            const bedFloorY = sp.bodyType === 'flatbed' ? sp.sillY + 0.44 : sp.sillY + 0.32;
            const tgH = sp.bodyType === 'flatbed' ? 0.38 : 0.44;
            const tgPivot = new THREE.Group();
            tgPivot.name = 'Tailgate_Pivot';
            tgPivot.position.set(0, bedFloorY, zRear + 0.04);
            root.add(tgPivot);
            addBox(tgPivot, sp.W + 0.02, tgH, 0.06, paintMat, 0, tgH / 2, 0);
            tagClickable(tgPivot, 'Tailgate', isTemp);
            localPanels.push({
              id: 'Tailgate', label: 'Tailgate', type: 'hingeX', pivot: tgPivot,
              openAngle: -Math.PI / 2, basePos: tgPivot.position.clone(),
              currentT: 0, targetT: 0, isDoor: false
            });
          }
    
          // =====================================================================
          // G. WRAP-AROUND BUMPERS, MULTI-ELEMENT LIGHTS & FLAT ROAD LIGHT POOLS
          // =====================================================================
          addBox(bodyGroup, sp.W + 0.08, 0.20, 0.22, trimMat, 0, sp.sillY + 0.18, zFront + 0.04);
          if (sp.bodyType !== 'flatbed') {
            addBox(bodyGroup, sp.W + 0.08, 0.20, 0.22, trimMat, 0, sp.sillY + 0.19, zRear - 0.04);
          }
    
          const hlY = sp.noseTopY - 0.14;
          const gW = sp.grilleStyle === 'tiger' ? 0.82 : sp.grilleStyle === 'tucson' ? 0.96 : 0.78;
          const gH = sp.grilleStyle === 'slat' || sp.grilleStyle === 'tucson' ? 0.24 : 0.16;
          addBox(bodyGroup, gW, gH, 0.05, trimMat, 0, hlY, zFront + 0.015);
          addBox(bodyGroup, gW - 0.06, 0.022, 0.06, chromeMat, 0, hlY + 0.02, zFront + 0.022);
    
          [-1, 1].forEach((s) => {
            const hx = s * (halfW - 0.26);
            addBox(bodyGroup, 0.34, 0.14, 0.06, trimMat, hx, hlY, zFront + 0.01);
            addBox(bodyGroup, 0.24, 0.10, 0.07, hlMat, hx - s * 0.03, hlY, zFront + 0.018);
            addBox(bodyGroup, 0.07, 0.10, 0.07, amberMat, hx + s * 0.11, hlY, zFront + 0.018);
    
            // Flat additive radial gradient light pool on road surface (NO floating octagons!)
            if (!isTemp) {
              const pool = new THREE.Mesh(
                new THREE.PlaneGeometry(1.85, 3.8),
                new THREE.MeshBasicMaterial({
                  map: getRoadPoolTex(), transparent: true, blending: THREE.AdditiveBlending,
                  depthWrite: false
                })
              );
              pool.rotation.x = -Math.PI / 2;
              pool.position.set(hx * 0.88, 0.015, zFront + 2.05);
              pool.visible = lightsOn;
              root.add(pool);
              roadPools.push(pool);
    
              const spot = new THREE.SpotLight(0xfff4d4, lightsOn ? 2.4 : 0, 9, Math.PI / 5, 0.65, 1.4);
              spot.position.set(hx, hlY, zFront + 0.08);
              spot.target.position.set(hx, 0, zFront + 4.5);
              root.add(spot, spot.target);
              headSpots.push(spot);
            }
    
            const tlY = sp.bodyType === 'flatbed' ? sp.sillY + 0.30 : sp.beltYRear - 0.16;
            addBox(bodyGroup, 0.34, sp.bodyType === 'van' ? 0.26 : 0.13, 0.06, trimMat, s * (halfW - 0.24), tlY, zRear - 0.01);
            addBox(bodyGroup, 0.28, sp.bodyType === 'van' ? 0.20 : 0.09, 0.07, tlMat, s * (halfW - 0.24), tlY, zRear - 0.02);
          });
    
          if (sp.bullbar) {
            addBox(bodyGroup, sp.W * 0.62, 0.06, 0.06, trimMat, 0, sp.sillY + 0.48, zFront + 0.20);
            [-0.36, 0.36].forEach((bx) => addBox(bodyGroup, 0.06, 0.40, 0.06, trimMat, bx, sp.sillY + 0.30, zFront + 0.20));
          }
          if (sp.lipSpoiler) addBox(bodyGroup, sp.W - 0.26, 0.045, 0.10, trimMat, 0, sp.beltYRear + 0.02, zRear + 0.08);
          if (sp.roofRails) {
            [-1, 1].forEach((s) => addBox(roofGroup, 0.045, 0.045, roofLen * 0.78, chromeMat, s * (wTop - 0.06), sp.roofY + 0.055, roofCenterZ));
          }
    
          // License Plates
          const plateMat = new THREE.MeshStandardMaterial({ map: getPlateTex(sp.plate), roughness: 0.4 });
          addBox(bodyGroup, 0.42, 0.11, 0.02, plateMat, 0, sp.sillY + 0.19, zFront + 0.155);
          addBox(bodyGroup, 0.42, 0.11, 0.02, plateMat, 0, sp.bodyType === 'flatbed' ? sp.sillY + 0.30 : sp.sillY + 0.20, zRear - 0.155);
    
          // Mudflaps (H-100)
          if (sp.mudflaps) {
            [-1, 1].forEach((s) => {
              const mfH = (sp.sillY + 0.08) - 0.12;
              addBox(bodyGroup, sp.tireW + 0.04, mfH, 0.02, trimMat, s * (halfW - 0.12), 0.12 + mfH / 2, sp.rearWheelZ - rArch.xSpan - 0.02);
            });
          }
    
          // Optional Taxi Sign & Roof Rack / Cargo
          if (opts.taxi) {
            const sign = new THREE.Mesh(
              new THREE.BoxGeometry(0.46, 0.14, 0.16),
              new THREE.MeshStandardMaterial({ map: getTaxiTex(), emissive: 0xeab308, emissiveIntensity: 0.35, roughness: 0.25, flatShading: true })
            );
            sign.position.set(0, sp.roofY + 0.105, roofCenterZ + 0.08);
            sign.castShadow = true;
            roofGroup.add(sign);
          }
          if (opts.rack) {
            if (sp.bodyType === 'flatbed' || sp.bodyType === 'pickup') {
              const woodMat = new THREE.MeshStandardMaterial({ color: '#9c784e', roughness: 0.88, flatShading: true });
              const cargoFloorY = sp.bodyType === 'flatbed' ? sp.sillY + 0.48 : sp.sillY + 0.35;
              addBox(bodyGroup, 0.72, 0.48, 0.82, woodMat, -0.32, cargoFloorY + 0.24, -0.58);
              addBox(bodyGroup, 0.58, 0.42, 0.64, woodMat, 0.36, cargoFloorY + 0.21, -1.28);
            } else {
              [-1, 1].forEach((s) => addBox(roofGroup, 0.04, 0.04, roofLen * 0.72, trimMat, s * (wTop - 0.08), sp.roofY + 0.055, roofCenterZ));
              [-0.36, 0, 0.36].forEach((dz) => addBox(roofGroup, 2 * wTop - 0.12, 0.03, 0.04, trimMat, 0, sp.roofY + 0.08, roofCenterZ + dz));
            }
          }
    
          // =====================================================================
          // H. 4 HOLLOW MULTI-PART WHEELS GROUNDED STRICTLY AT Y = 0.000
          // =====================================================================
          const wx = halfW - sp.tireW / 2 - 0.015;
          const wFL = buildWheel('Wheel_FL', sp.wheelR, sp.tireW, sp.rimRatio, sp.rimStyle, sp.caliperColor, tireMat, !!sp.treadLugs, true, isTemp);
          wFL.position.set( wx, sp.wheelR, sp.frontWheelZ);
          const wFR = buildWheel('Wheel_FR', sp.wheelR, sp.tireW, sp.rimRatio, sp.rimStyle, sp.caliperColor, tireMat, !!sp.treadLugs, true, isTemp);
          wFR.position.set(-wx, sp.wheelR, sp.frontWheelZ);
          const wRL = buildWheel('Wheel_RL', sp.wheelR, sp.tireW, sp.rimRatio, sp.rimStyle, sp.caliperColor, tireMat, !!sp.treadLugs, false, isTemp);
          wRL.position.set( wx, sp.wheelR, sp.rearWheelZ);
          const wRR = buildWheel('Wheel_RR', sp.wheelR, sp.tireW, sp.rimRatio, sp.rimStyle, sp.caliperColor, tireMat, !!sp.treadLugs, false, isTemp);
          wRR.position.set(-wx, sp.wheelR, sp.rearWheelZ);
          root.add(wFL, wFR, wRL, wRR);
    
          if (!isTemp) {
            const sh = new THREE.Mesh(
              new THREE.PlaneGeometry(sp.W + 0.9, sp.L + 0.8),
              new THREE.MeshBasicMaterial({ map: getContactShadowTex(), transparent: true, depthWrite: false })
            );
            sh.rotation.x = -Math.PI / 2; sh.position.y = 0.004; sh.name = 'ContactShadow';
            root.add(sh);
          }
    
          return { root, localPanels };
        }

    // ---- baking -------------------------------------------------------------------------------------------------
    function bake(group, skip) {
      group.updateWorldMatrix(true, true);
      const inv = group.matrixWorld.clone().invert();
      const buckets = new Map(), doomed = [];
      group.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        for (let p = o.parent; p; p = p.parent) { if (skip.has(p)) return; if (p === group) break; }
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (mats.length !== 1) return;
        const m = mats[0];
        let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'uv' && m.map)) g.deleteAttribute(k);
        if (!g.attributes.normal) g.computeVertexNormals();
        if (m.map && !g.attributes.uv) return;
        (buckets.get(m) || buckets.set(m, []).get(m)).push(g);
        doomed.push(o);
      });
      for (const o of doomed) o.parent.remove(o);
      for (const [m, list] of buckets) {
        const merged = mergeGeometries(list, false);
        list.forEach(g => g.dispose());
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, m); mesh.name = 'baked';
        group.add(mesh);
      }
    }

    const cache = {};
    function template(key) {
      if (cache[key]) return cache[key];
      wheelSpins.length = 0; steerPivots.length = 0;
      const built = buildVehicle(key, { isTemp: true, lights: true, paint: '#ffffff' });
      const root = built.root;
      const wheelRoots = new Set();
      root.traverse(o => { if (/^(Steer|Axle)_/.test(o.name) || o.name === 'SteeringWheel') wheelRoots.add(o); });
      bake(root, wheelRoots);
      for (const w of wheelRoots) {
        const spin = w.children.find(c => /^Wheel_/.test(c.name));
        if (spin) bake(spin, new Set());
        bake(w, new Set(spin ? [spin] : []));
      }
      const spec = SPECS[key];
      return (cache[key] = { key, root, spec, paintMat: root.userData.paintMat, hl: root.userData.hlMat, tl: root.userData.tlMat });
    }

    const trafficCache = {};
    // Exact Fleet Studio geometry for every traffic car. Static far-LOD copies are
    // baked from the same full models (not proxy boxes); close cars use instantiate()
    // below so their individual wheels and steering pivots remain animated.
    function trafficParts(key, capacity, scene) {
      let tpl = trafficCache[key];
      if (!tpl) {
        const source = template(key);
        const root = source.root.clone(true);
        bake(root, new Set());
        const meshes = [];
        root.traverse(o => {
          if (o.isMesh && o.geometry) meshes.push({
            geometry: o.geometry, material: o.material,
            paint: o.material === source.paintMat
          });
        });
        tpl = trafficCache[key] = { meshes, spec: source.spec };
      }
      return tpl.meshes.map(part => {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, capacity);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (part.paint) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
        scene.add(mesh);
        return { mesh, paint: part.paint };
      });
    }

    const paintCache = new Map();
    function paintFor(tpl, color) {
      const k = tpl.key + color;
      if (!paintCache.has(k)) { const m = tpl.paintMat.clone(); m.color.set(color); paintCache.set(k, m); }
      return paintCache.get(k);
    }

    /** A fresh drivable copy: shared geometry, per-colour paint, handles for wheel spin and front-wheel steering. */
    function instantiate(key, color) {
      const tpl = template(key);
      const obj = tpl.root.clone(true);
      const paint = paintFor(tpl, color);
      const paintMeshes = [];
      obj.traverse(o => { if (o.isMesh && o.material === tpl.paintMat) { o.material = paint; paintMeshes.push(o); } });
      const wheels = [], steers = [];
      obj.traverse(o => { if (/^Wheel_/.test(o.name)) wheels.push(o); if (/^Steer_/.test(o.name)) steers.push(o); });
      return { obj, wheels, steers, paintMeshes, tpl, spec: tpl.spec, wheelR: tpl.spec.wheelR, wheelbase: tpl.spec.frontWheelZ - tpl.spec.rearWheelZ };
    }

    function recolor(inst, color) { const m = paintFor(inst.tpl, color); for (const o of inst.paintMeshes) o.material = m; }

    function setNight(on) {
      for (const k of Object.keys(cache)) { cache[k].hl.emissiveIntensity = on ? 2.6 : 0.5; cache[k].tl.emissiveIntensity = on ? 1.6 : 0.35; }
    }

    return { SPECS, instantiate, template, trafficParts, recolor, setNight };
}

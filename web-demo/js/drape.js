// Drapes already-built static geometry over the terrain.
//
// Every vertex of every static mesh is raised by the terrain height at its own world position, and every
// instance of an instanced mesh by the height at its own origin, so roads, kerbs, buildings, trees and
// props all follow the same surface and keep their layering. Large horizontal triangles (ground, roads,
// pavements, roofs) are split first so a 100 m road quad can follow a slope instead of cutting across it.
//
// Meshes marked userData.noDrape are skipped (GPU particle systems and anything that positions itself).

const MAX_EDGE = 12;        // terrain is smoothed over ~50 m, so a 12 m facet follows it to a few centimetres
const RELIEF_RADIUS = 580;  // the terrain relief fades to zero here, nothing beyond needs extra vertices

export function drapeScene(THREE, root, heightAt, { maxEdge = MAX_EDGE } = {}) {
  root.updateMatrixWorld(true);
  const users = new Map();
  root.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.geometry) users.set(o.geometry, (users.get(o.geometry) || 0) + 1); });
  const stats = { meshes: 0, instanced: 0, vertsBefore: 0, vertsAfter: 0, lights: 0 };
  const v = new THREE.Vector3(), inv = new THREE.Matrix4(), m = new THREE.Matrix4(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();

  const targets = [];
  root.traverse(o => {
    if (o.userData && o.userData.noDrape) return;
    if (o.isInstancedMesh) targets.push(o);
    else if (o.isMesh && o.geometry && o.geometry.attributes.position) targets.push(o);
    else if ((o.isPointLight || o.isSpotLight) && o.parent) targets.push(o);
  });

  for (const o of targets) {
    if (o.isLight) {
      o.getWorldPosition(v); o.position.y += heightAt(v.x, v.z); stats.lights++; continue;
    }
    if (o.isInstancedMesh) {
      const a = o.instanceMatrix.array, world = o.matrixWorld;
      const identity = world.equals(m.identity());
      inv.copy(world).invert();
      for (let i = 0; i < o.count; i++) {
        const k = i * 16;
        if (identity) a[k + 13] += heightAt(a[k + 12], a[k + 14]);
        else {
          v.set(a[k + 12], a[k + 13], a[k + 14]).applyMatrix4(world);
          const dy = heightAt(v.x, v.z);
          e1.set(0, dy, 0).applyMatrix4(inv); e2.set(0, 0, 0).applyMatrix4(inv); e1.sub(e2);   // world lift -> local offset
          a[k + 12] += e1.x; a[k + 13] += e1.y; a[k + 14] += e1.z;
        }
      }
      o.instanceMatrix.needsUpdate = true;
      o.computeBoundingSphere(); if (o.computeBoundingBox) o.computeBoundingBox();
      stats.instanced++;
      continue;
    }
    // ---- plain mesh ----
    let geo = o.geometry;
    if ((users.get(geo) || 0) > 1) { geo = geo.clone(); o.geometry = geo; users.set(geo, 1); }
    const world = o.matrixWorld;
    stats.vertsBefore += geo.attributes.position.count;
    geo = subdivideGround(THREE, geo, world, maxEdge);
    o.geometry = geo;
    inv.copy(world).invert();
    const pos = geo.attributes.position, arr = pos.array;
    for (let i = 0; i < pos.count; i++) {
      v.set(arr[i * 3], arr[i * 3 + 1], arr[i * 3 + 2]).applyMatrix4(world);
      v.y += heightAt(v.x, v.z);
      v.applyMatrix4(inv);
      arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z;
    }
    pos.needsUpdate = true;
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    stats.vertsAfter += pos.count; stats.meshes++;
  }
  return stats;
}

// Splits triangles that face upward (in world space) and have an edge longer than maxEdge, by repeatedly
// halving the longest edge. Every attribute is interpolated, so UVs and vertex colours stay correct.
function subdivideGround(THREE, geometry, world, maxEdge) {
  // Multi-material geometries (extrusions with groups) keep their layout; they are displaced but not split.
  if (geometry.groups && geometry.groups.length) return geometry;
  const posAttr = geometry.attributes.position;
  const src = geometry.index ? geometry.toNonIndexed() : geometry;
  const names = Object.keys(src.attributes);
  const attrs = names.map(n => src.attributes[n]);
  const sizes = attrs.map(a => a.itemSize);
  const stride = sizes.reduce((a, b) => a + b, 0);
  const triCount = src.attributes.position.count / 3;
  const wp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const out = [];   // flat list of triangles, each 3 * stride numbers
  const readVertex = (t, c) => {
    const row = new Array(stride); let o = 0;
    for (let a = 0; a < attrs.length; a++) for (let k = 0; k < sizes[a]; k++) row[o++] = attrs[a].array[(t * 3 + c) * sizes[a] + k];
    return row;
  };
  const worldOf = (row, target) => target.set(row[0], row[1], row[2]).applyMatrix4(world);   // position is attribute 0
  const posIndex = names.indexOf('position');
  if (posIndex !== 0) return src === geometry ? geometry : src;   // position is always first for the geometries used here
  const mid = (a, b) => { const r = new Array(stride); for (let i = 0; i < stride; i++) r[i] = (a[i] + b[i]) * .5; return r; };
  let split = false;
  const stack = [];
  for (let t = 0; t < triCount; t++) {
    stack.push([readVertex(t, 0), readVertex(t, 1), readVertex(t, 2)]);
    while (stack.length) {
      const tri = stack.pop();
      worldOf(tri[0], wp[0]); worldOf(tri[1], wp[1]); worldOf(tri[2], wp[2]);
      e1.subVectors(wp[1], wp[0]); e2.subVectors(wp[2], wp[0]);
      const n = e1.clone().cross(e2), nl = n.length();
      const d01 = wp[0].distanceTo(wp[1]), d12 = wp[1].distanceTo(wp[2]), d20 = wp[2].distanceTo(wp[0]);
      const longest = Math.max(d01, d12, d20);
      const cx = (wp[0].x + wp[1].x + wp[2].x) / 3, cz = (wp[0].z + wp[1].z + wp[2].z) / 3;
      const nearRelief = Math.hypot(cx, cz) - longest < RELIEF_RADIUS;
      if (nearRelief && nl > 1e-9 && Math.abs(n.y) / nl > .6 && longest > maxEdge && stack.length < 4096) {
        split = true;
        if (d01 >= d12 && d01 >= d20) { const m = mid(tri[0], tri[1]); stack.push([tri[0], m, tri[2]], [m, tri[1], tri[2]]); }
        else if (d12 >= d20) { const m = mid(tri[1], tri[2]); stack.push([tri[0], tri[1], m], [tri[0], m, tri[2]]); }
        else { const m = mid(tri[2], tri[0]); stack.push([tri[0], tri[1], m], [m, tri[1], tri[2]]); }
      } else out.push(tri);
    }
  }
  if (!split) return geometry;   // untouched: keep the original (indexed) geometry
  const g = new THREE.BufferGeometry();
  const total = out.length * 3;
  let off = 0;
  for (let a = 0; a < attrs.length; a++) {
    const Type = attrs[a].array.constructor, arr = new Type(total * sizes[a]);
    let o = 0, col = 0; for (let k = 0; k < a; k++) col += sizes[k];
    for (const tri of out) for (let c = 0; c < 3; c++) for (let k = 0; k < sizes[a]; k++) arr[o++] = tri[c][col + k];
    g.setAttribute(names[a], new THREE.BufferAttribute(arr, sizes[a], attrs[a].normalized));
  }
  return g;
}

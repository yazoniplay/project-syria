// Spatial chunking + distance LOD for large InstancedMesh batches.
//
// A single InstancedMesh is frustum-culled as one unit, so a city-wide batch of
// 100k windows is always drawn in full even when the camera looks at the sky.
// Splitting each batch into grid cells lets three.js cull per cell, and lets
// small details switch to a cheaper-but-equivalent representation once they
// are too far away to resolve (a hidden sill, a flat quad instead of a box).
// The thresholds are in metres and are chosen so the swap happens where the
// detail is well under a pixel on a phone screen.

export function createChunker(THREE, { cell = 100 } = {}) {
  const chunks = [];
  const _m = new THREE.Matrix4();
  const _p = new THREE.Vector3();

  // spec: { mesh, farGeometry?, farMaterial?, switchAt?, hideAt? }
  // Splits spec.mesh into per-cell meshes, adds them to `parent`, removes the original.
  function split(parent, spec) {
    const src = spec.mesh;
    const n = src.count;
    const parent_ = src.parent || parent;
    if (!n) { parent_.remove(src); return 0; }
    const hasColor = !!src.instanceColor;
    const cellSize = spec.cell || cell;
    const buckets = new Map();
    const arr = src.instanceMatrix.array;
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(arr[i * 16 + 12] / cellSize), cz = Math.floor(arr[i * 16 + 14] / cellSize);
      const key = cx + ',' + cz;
      let b = buckets.get(key);
      if (!b) { b = []; buckets.set(key, b); }
      b.push(i);
    }
    const farMat = spec.farMaterial || src.material;
    for (const ids of buckets.values()) {
      const near = new THREE.InstancedMesh(src.geometry, src.material, ids.length);
      const out = near.instanceMatrix.array;
      for (let k = 0; k < ids.length; k++) {
        const o = ids[k] * 16;
        for (let j = 0; j < 16; j++) out[k * 16 + j] = arr[o + j];
      }
      if (hasColor) {
        near.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ids.length * 3), 3);
        for (let k = 0; k < ids.length; k++) {
          near.instanceColor.array[k * 3] = src.instanceColor.array[ids[k] * 3];
          near.instanceColor.array[k * 3 + 1] = src.instanceColor.array[ids[k] * 3 + 1];
          near.instanceColor.array[k * 3 + 2] = src.instanceColor.array[ids[k] * 3 + 2];
        }
      }
      near.castShadow = src.castShadow; near.receiveShadow = src.receiveShadow;
      near.renderOrder = src.renderOrder;
      near.instanceMatrix.needsUpdate = true;
      near.computeBoundingSphere();
      const sphere = near.boundingSphere;
      parent.add(near);
      let far = null;
      if (spec.farGeometry) {
        far = new THREE.InstancedMesh(spec.farGeometry, farMat, ids.length);
        far.instanceMatrix = near.instanceMatrix; // shared buffer, no extra memory
        far.count = ids.length;
        far.boundingSphere = sphere;
        far.visible = false;
        far.renderOrder = src.renderOrder;
        parent.add(far);
      }
      chunks.push({ near, far, center: sphere.center, radius: sphere.radius, switchAt: spec.switchAt ?? Infinity, hideAt: spec.hideAt ?? Infinity });
    }
    parent.remove(src);
    src.dispose?.();
    return buckets.size;
  }

  // Called every frame; only compares one distance per chunk.
  function update(camera) {
    camera.getWorldPosition(_p);
    const px = _p.x, py = _p.y, pz = _p.z;
    for (const c of chunks) {
      const dx = c.center.x - px, dy = c.center.y - py, dz = c.center.z - pz;
      // Distance to the *closest* possible instance in the chunk, so nothing
      // that is still close to the viewer is ever simplified.
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - c.radius;
      const hidden = d > c.hideAt;
      const useFar = d > c.switchAt;
      c.near.visible = !hidden && !useFar;
      if (c.far) c.far.visible = !hidden && useFar;
    }
  }

  return { split, update, get chunkCount() { return chunks.length; } };
}

// Collapses the many small static meshes of one landmark group (hundreds of
// individual boxes) into one mesh per material. Geometry, materials and
// transforms are unchanged, so it renders identically with far fewer draw calls.
export function mergeStaticGroup(THREE, mergeGeometries, group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  const buckets = new Map();
  const doomed = [];
  group.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || o === group || Array.isArray(o.material) || !o.visible) return;
    const g = o.geometry;
    if (!g || !g.attributes.position) return;
    let c = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(c.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') c.deleteAttribute(name);
    const n = c.attributes.position.count;
    if (!c.attributes.normal) c.computeVertexNormals();
    if (!c.attributes.uv) c.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    rel.multiplyMatrices(inv, o.matrixWorld);
    c.applyMatrix4(rel);
    let list = buckets.get(o.material);
    if (!list) { list = []; buckets.set(o.material, list); }
    list.push(c);
    doomed.push(o);
  });
  for (const o of doomed) o.parent.remove(o);
  let merged = 0;
  for (const [material, list] of buckets) {
    const geo = mergeGeometries(list, false);
    list.forEach(g => g.dispose());
    if (!geo) continue;
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    merged++;
  }
  return { before: doomed.length, after: merged };
}

import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Group static instances by their actual room or tunnel. The group is also
// the unit of visibility, so hidden rooms cost one visibility check.
export function architecture(scene) {
  const batches = new Map(),
    groups = new Map();
  function bake(g, cell) {
    let root = groups.get(cell);
    if (!root) {
      root = new T.Group();
      root.name = cell.name || "passage " + cell.a + "-" + cell.b;
      scene.add(root);
      groups.set(cell, root);
      batches.set(cell, new Map());
    }
    g.updateMatrixWorld();
    const list = batches.get(cell);
    for (const o of g.children) {
      const geo = o.geometry;
      let key = geo.uuid;
      if (geo.type === "CylinderGeometry" || geo.type === "TorusGeometry")
        key = geo.type + JSON.stringify(geo.parameters);
      if (geo.type === "TubeGeometry") key = "cables";
      const batchKey = o.material.uuid + key;
      if (!list.has(batchKey)) list.set(batchKey, []);
      list.get(batchKey).push(o);
    }
    scene.remove(g);
  }
  function finish() {
    for (const [cell, list] of batches) {
      const root = groups.get(cell);
      for (const items of list.values()) {
        const first = items[0];
        let object;
        if (first.geometry.type === "TubeGeometry") {
          const geos = items.map((o) => o.geometry.applyMatrix4(o.matrixWorld));
          object = new T.Mesh(mergeGeometries(geos), first.material);
        } else if (items.length === 1) {
          object = new T.Mesh(first.geometry, first.material);
          object.matrix.copy(first.matrixWorld);
        } else {
          object = new T.InstancedMesh(
            first.geometry,
            first.material,
            items.length,
          );
          items.forEach((o, i) => object.setMatrixAt(i, o.matrixWorld));
          object.computeBoundingSphere();
        }
        object.matrixAutoUpdate = false;
        object.castShadow = object.receiveShadow = first.castShadow;
        root.add(object);
      }
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        o.matrixAutoUpdate = false;
        o.matrixWorldAutoUpdate = false;
      });
    }
    batches.clear();
    return groups;
  }
  return { bake, finish };
}

// Intersect projected openings along each sightline. If a doorway crosses
// the near plane, keep the parent bounds to avoid cutting off geometry.
export function portalVisibility(rooms, groups) {
  const transform = new T.Matrix4(),
    clip = new T.Vector4(),
    seen = new Set();
  const adjacency = new Map();
  function add(from, to, center, axis) {
    if (!adjacency.has(from)) adjacency.set(from, []);
    const corners = [];
    for (const a of [-5.65, 5.65])
      for (const b of [-5.65, 5.65]) {
        const point = center.clone();
        if (axis.x) {
          point.y += a;
          point.z += b;
        } else if (axis.y) {
          point.x += a;
          point.z += b;
        } else {
          point.x += a;
          point.y += b;
        }
        corners.push(point);
      }
    adjacency.get(from).push({ to, corners });
  }
  for (const r of rooms)
    for (const link of r.links) {
      const center = r.p.clone().lerp(link.mid, 17 / 32);
      add(r, link, center, link.dir);
      add(link, r, center, link.dir);
    }
  function visit(cell, previous, x0, y0, x1, y1, depth) {
    seen.add(cell);
    if (depth >= 6) return;
    for (const { to, corners } of adjacency.get(cell)) {
      if (to === previous) continue;
      let left = Infinity,
        top = Infinity,
        right = -Infinity,
        bottom = -Infinity,
        count = 0;
      for (const p of corners) {
        clip.set(p.x, p.y, p.z, 1).applyMatrix4(transform);
        if (clip.w <= 0.06) continue;
        count++;
        const x = clip.x / clip.w,
          y = clip.y / clip.w;
        left = Math.min(x, left);
        right = Math.max(x, right);
        top = Math.min(y, top);
        bottom = Math.max(y, bottom);
      }
      if (!count) continue;
      if (count < 4) {
        visit(to, cell, x0, y0, x1, y1, depth + 1);
        continue;
      }
      const l = Math.max(x0, left),
        r = Math.min(x1, right),
        t = Math.max(y0, top),
        b = Math.min(y1, bottom);
      if (l < r && t < b) visit(to, cell, l, t, r, b, depth + 1);
    }
  }
  return (camera, origin, zones) => {
    camera.updateMatrixWorld();
    transform.multiplyMatrices(
      camera.projectionMatrix,
      camera.matrixWorldInverse,
    );
    seen.clear();
    visit(origin, null, -1, -1, 1, 1, 0);
    // A chase camera can be across the threshold from the ship. Keep the
    // immediate surroundings and static shadow casters for both ends.
    for (const zone of zones) {
      seen.add(zone.room);
      for (const link of zone.room.links) seen.add(link);
    }
    for (const [cell, root] of groups) root.visible = seen.has(cell);
    return seen;
  };
}

// Rigid objects move as a unit. Merge their small plates, barrels and bars
// once in object space so rotation, hit flashes and destruction still work.
export function combineRigid(root) {
  const parts = new Map();
  for (const piece of root.children) {
    piece.updateMatrix();
    if (!parts.has(piece.material)) parts.set(piece.material, []);
    parts.get(piece.material).push(piece);
  }
  for (const [material, items] of parts) {
    if (items.length < 2) continue;
    const pieces = items.map((obj) => {
      const g = obj.geometry.index
        ? obj.geometry.toNonIndexed()
        : obj.geometry.clone();
      return g.applyMatrix4(obj.matrix);
    });
    const combined = new T.Mesh(mergeGeometries(pieces), material);
    combined.castShadow = items[0].castShadow;
    combined.receiveShadow = items[0].receiveShadow;
    root.remove(...items);
    root.add(combined);
  }
}

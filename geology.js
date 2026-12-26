import { rockMaps, rim } from "./materials.js";
import * as T from "three";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";

export function geology() {
  const noise = new ImprovedNoise();
  const basalt = new T.MeshStandardMaterial({
    ...rockMaps,
    roughness: 1,
    flatShading: true,
  });
  const sandstone = basalt.clone();
  rim(basalt, 0.34);
  rim(sandstone, 0.34);
  sandstone.color.set(0xc98263);
  const shapes = [];
  for (let i = 0; i < 5; i++) {
    const geo = new T.IcosahedronGeometry(1, 5);
    const p = geo.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const a = new T.Vector3().fromBufferAttribute(p, j);
      const { x, y, z } = a;
      const r =
        1 +
        0.3 * noise.noise(x * 2 + i * 12, y * 2, z * 2) +
        0.13 * noise.noise(x * 6, y * 6, z * 6);
      a.multiplyScalar(r);
      p.setXYZ(j, a.x, a.y, a.z);
    }
    geo.computeVertexNormals();
    shapes.push(geo);
  }
  return {
    basalt,
    sandstone,
    shape: () => shapes[Math.floor(Math.random() * shapes.length)],
  };
}

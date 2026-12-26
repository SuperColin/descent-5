import { armorMaps, rim } from "./materials.js";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const vec = (...p) => new T.Vector3(...p);
const tau = 2 * Math.PI;
// Cross-sections run from nose to tail. The chamfered shoulders catch the gantry lights.
function shell(rows) {
  const points = [],
    uv = [];
  const rings = rows.map(([z, x, y, w, h]) =>
    [
      [-0.63, 1],
      [-1, 0.35],
      [-0.94, -0.52],
      [-0.56, -1],
      [0.56, -1],
      [0.94, -0.52],
      [1, 0.35],
      [0.63, 1],
    ].map(([a, b]) => vec(x + a * w, y + b * h, z)),
  );
  function face(a, b, c) {
    for (let p of [a, b, c]) {
      points.push(...p.toArray());
      uv.push(p.x * 0.65 + p.y * 0.33, p.z * 0.61 + p.y * 0.23);
    }
  }
  for (let j = 1; j < rings.length; j++)
    for (let i = 0; i < 8; i++) {
      let k = (i + 1) % 8,
        A = rings[j - 1],
        B = rings[j];
      face(A[i], A[k], B[k]);
      face(A[i], B[k], B[i]);
    }
  for (let i = 1; i < 7; i++) {
    let A = rings[0],
      B = rings.at(-1);
    face(A[0], A[i + 1], A[i]);
    face(B[0], B[i], B[i + 1]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
export function vessel(ship) {
  const maps = armorMaps;
  function alloy(color, metalness, roughness) {
    return rim(
      new T.MeshStandardMaterial({
        color,
        metalness,
        ...maps,
        roughness: roughness * 2.23,
        normalScale: new T.Vector2(0.38, 0.38),
        envMapIntensity: 2.4,
      }),
      1.35,
    );
  }
  const ivory = alloy(0xc9c4b8, 0.52, 0.37),
    red = alloy(0xf34b0d, 0.39, 0.32),
    black = alloy(0x151a21, 0.68, 0.32),
    titanium = alloy(0x66747f, 0.82, 0.26),
    glass = alloy(0x123241, 0.75, 0.13);
  const neon = (r, g, b) =>
    new T.MeshBasicMaterial({ color: new T.Color(r, g, b) });
  const arc = neon(0.72, 3.2, 6),
    amber = neon(6, 1, 0.03),
    blue = neon(0.015, 1.6, 4);
  let batches = new Map();
  function add(mat, geometry, position = [0, 0, 0], rot = [0, 0, 0]) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry;
    geo
      .applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)))
      .translate(...position);
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(geo);
  }
  function flush(parent) {
    for (let [mat, geos] of batches) {
      const mesh = new T.Mesh(mergeGeometries(geos), mat);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    }
    batches.clear();
  }
  const body = (m, ...rows) => add(m, shell(rows));
  const block = (m, p, size, rot) => add(m, new T.BoxGeometry(...size), p, rot);
  const barrel = (m, x, y, z, r, length, end = r) =>
    add(
      m,
      new T.CylinderGeometry(end, r, length, 16),
      [x, y, z],
      [Math.PI / 2, 0, 0],
    );
  // Central fuselage, underslung keel, long spear nose and armored canopy.
  body(
    black,
    [-2.14, 0, -0.13, 0.04, 0.045],
    [-0.76, 0, 0, 0.38, 0.205],
    [0.2, 0, 0, 0.53, 0.31],
    [1.03, 0, 0.05, 0.34, 0.215],
  );
  body(
    ivory,
    [-2.25, 0, -0.1, 0.018, 0.02],
    [-1.67, 0, 0, 0.2, 0.061],
    [-0.86, 0, 0.13, 0.34, 0.112],
    [-0.56, 0, 0.19, 0.25, 0.07],
  );
  body(
    red,
    [-2.07, 0, -0.054, 0.011, 0.01],
    [-1, 0, 0.224, 0.095, 0.016],
    [-0.72, 0, 0.256, 0.11, 0.014],
  );
  body(
    glass,
    [-0.83, 0, 0.193, 0.24, 0.06],
    [-0.26, 0, 0.316, 0.316, 0.18],
    [0.28, 0, 0.315, 0.31, 0.16],
  );
  body(
    ivory,
    [-0.59, 0, 0.412, 0.058, 0.022],
    [-0.15, 0, 0.493, 0.283, 0.053],
    [0.45, 0, 0.377, 0.328, 0.097],
    [0.89, 0, 0.29, 0.165, 0.053],
  );
  body(
    red,
    [-0.15, 0, 0.546, 0.042, 0.007],
    [0.46, 0, 0.473, 0.062, 0.015],
    [0.88, 0, 0.343, 0.033, 0.008],
  );
  for (let j = 0; j < 7; j++)
    block(
      titanium,
      [0, 0.285 - j * 0.012, 0.64 + j * 0.068],
      [0.38 - j * 0.018, 0.045, 0.031],
      [0.25, 0, 0],
    );
  flush(ship);
  // A single articulated side assembly is mirrored around the keel.
  const wing = new T.Group();
  body(
    titanium,
    [-1.2, 0.24, -0.04, 0.084, 0.053],
    [-0.43, 0.49, 0, 0.24, 0.13],
    [0.54, 0.56, 0.01, 0.32, 0.23],
    [1.02, 0.57, 0.04, 0.14, 0.125],
  );
  body(
    ivory,
    [-1.5, 0.21, -0.005, 0.01, 0.01],
    [-0.34, 0.42, 0.142, 0.097, 0.106],
    [0.37, 0.44, 0.254, 0.094, 0.08],
  );
  body(
    arc,
    [-0.8, 0.13, 0.252, 0.022, 0.012],
    [-0.41, 0.293, 0.327, 0.019, 0.018],
    [-0.23, 0.31, 0.366, 0.012, 0.01],
  );
  body(
    black,
    [-0.7, 0.74, 0, 0.26, 0.214],
    [0.26, 0.747, 0.04, 0.335, 0.31],
    [0.93, 0.725, 0.041, 0.282, 0.238],
  );
  body(
    ivory,
    [-0.84, 0.714, 0.132, 0.075, 0.027],
    [-0.31, 0.72, 0.248, 0.266, 0.11],
    [0.24, 0.74, 0.315, 0.32, 0.114],
    [0.68, 0.79, 0.26, 0.24, 0.104],
  );
  body(
    red,
    [-0.75, 0.72, 0.18, 0.024, 0.009],
    [-0.29, 0.72, 0.368, 0.06, 0.01],
    [0.245, 0.747, 0.43, 0.085, 0.011],
    [0.67, 0.76, 0.37, 0.04, 0.012],
  );
  // Swept vanes with inset leading edge and contrasting control surfaces.
  body(
    black,
    [-0.24, 0.92, 0.1, 0.19, 0.08],
    [0.54, 1.25, 0.08, 0.41, 0.09],
    [1.27, 2.16, -0.14, 0.026, 0.02],
  );
  body(
    ivory,
    [-0.26, 0.934, 0.166, 0.055, 0.039],
    [0.38, 1.296, 0.21, 0.288, 0.073],
    [1.27, 2.18, -0.118, 0.008, 0.009],
  );
  body(
    red,
    [0.01, 1.15, 0.243, 0.058, 0.007],
    [0.4, 1.4, 0.272, 0.089, 0.009],
    [1.13, 2.065, -0.045, 0.012, 0.008],
  );
  body(
    titanium,
    [0.29, 1.08, 0.06, 0.119, 0.063],
    [0.84, 1.32, -0.014, 0.18, 0.07],
    [1.37, 1.82, -0.32, 0.01, 0.012],
  );
  body(
    black,
    [0.03, 0.78, 0.235, 0.156, 0.13],
    [0.747, 0.95, 0.492, 0.191, 0.231],
    [1.614, 1.3, 1.16, 0.018, 0.01],
  );
  body(
    ivory,
    [0.29, 0.836, 0.39, 0.081, 0.094],
    [0.844, 1.01, 0.666, 0.118, 0.12],
    [1.645, 1.3, 1.195, 0.005, 0.005],
  );
  body(
    red,
    [0.61, 1.04, 0.527, 0.066, 0.044],
    [0.902, 1.11, 0.66, 0.052, 0.08],
    [1.52, 1.27, 1.085, 0.009, 0.016],
  );
  body(
    ivory,
    [0.54, 0.45, 0.14, 0.071, 0.067],
    [1.012, 0.486, 0.522, 0.052, 0.097],
    [1.41, 0.504, 0.904, 0.008, 0.007],
  );
  for (let i = 0; i < 7; i++) {
    block(
      titanium,
      [1.021, 0.08, 0.11 + i * 0.076],
      [0.038, 0.19, 0.028],
      [-0.28, 0, 0],
    );
    block(
      amber,
      [0.439, 0.034, 0.38 + i * 0.059],
      [0.038, 0.157, 0.016],
      [-0.36, 0, 0],
    );
  }
  // Split cowls leave the driver pistons visible behind the forward armor.
  for (let i = 0; i < 6; i++) {
    const z = -0.62 + i * 0.069;
    block(
      black,
      [0.487, 0.153 + i * 0.014, z],
      [0.08, 0.143, 0.047],
      [-0.18, 0, 0.17],
    );
    block(
      i % 3 === 0 ? amber : titanium,
      [0.483, 0.219 + i * 0.014, z],
      [0.059, 0.074, 0.021],
      [-0.18, 0, 0.17],
    );
    block(titanium, [0.996, 0.012, z], [0.042, 0.12, 0.024], [0.26, 0, 0.08]);
  }
  body(
    titanium,
    [-1.49, 0.22, -0.014, 0.028, 0.022],
    [-0.93, 0.355, 0.067, 0.05, 0.038],
    [-0.5, 0.43, 0.075, 0.069, 0.059],
  );
  body(
    black,
    [-1.09, 0.375, 0.043, 0.02, 0.023],
    [-0.83, 0.419, 0.074, 0.077, 0.055],
    [-0.57, 0.482, 0.109, 0.102, 0.073],
  );
  block(arc, [0.416, 0.096, -0.911], [0.103, 0.032, 0.027], [-0.35, 0.19, 0]);
  body(
    black,
    [-0.33, 0.94, 0.188, 0.07, 0.042],
    [0.01, 1.06, 0.19, 0.11, 0.091],
    [0.39, 1.137, 0.21, 0.085, 0.019],
  );
  for (let j = 0; j < 6; j++)
    block(
      titanium,
      [0.965 + j * 0.027, 0.227 + j * 0.012, -0.23 + j * 0.063],
      [0.09, 0.019, 0.036],
      [-0.08, -0.34, 0.25],
    );
  // Rotary cannon with six bored tubes and retaining collars.
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    block(
      i % 4 === 1 ? red : titanium,
      [0.792 + 0.218 * Math.cos(a), -0.114 + 0.218 * Math.sin(a), -0.596],
      [0.032, 0.041, 0.148],
      [0, 0, a],
    );
  }
  barrel(black, 0.792, -0.114, -0.39, 0.209, 0.79);
  for (const z of [-0.79, -0.7, -0.5, -0.19])
    barrel(z === -0.7 ? red : titanium, 0.792, -0.114, z, 0.217, 0.051);
  for (let i = 0; i < 6; i++) {
    let x = 0.792 + 0.106 * Math.cos((i * tau) / 6),
      y = -0.114 + 0.106 * Math.sin((i * tau) / 6);
    barrel(titanium, x, y, -1.143, 0.043, 0.773);
    barrel(black, x, y, -1.534, 0.032, 0.012);
  }
  for (let z of [-1.413, -1.08, -0.853])
    barrel(black, 0.792, -0.114, z, 0.161, 0.069);
  for (let [x, y, z, r] of [
    [0.704, 0.025, 1.09, 0.228],
    [0.324, -0.135, 0.926, 0.104],
  ]) {
    barrel(black, x, y, z - 0.237, r * 1.18, 0.468, r);
    for (let j = 0; j < 4; j++)
      barrel(
        j === 2 ? red : titanium,
        x,
        y,
        z - 0.24 + j * 0.067,
        r * 1.085,
        0.024,
      );
    for (let j = 0; j < 16; j++) {
      const a = (j * tau) / 16;
      block(
        j % 2 ? titanium : black,
        [x + r * 0.93 * Math.cos(a), y + r * 0.93 * Math.sin(a), z + 0.024],
        [r * 0.18, r * 0.31, r * 0.9],
        [0, 0, a],
      );
    }
    barrel(blue, x, y, z + 0.035, r * 0.83, 0.06);
    barrel(arc, x, y, z + 0.074, r * 0.54, 0.03);
  }
  // Rear-facing intercoolers, armored engine covers and actuator linkages.
  for (let i = 0; i < 5; i++) {
    block(
      titanium,
      [0.925 + i * 0.067, 0.19 - i * 0.017, 0.73 + i * 0.037],
      [0.035, 0.079, 0.283],
      [-0.27, 0.32, 0.04],
    );
    block(
      black,
      [0.748, 0.285 - i * 0.026, 0.58 + i * 0.035],
      [0.26, 0.038, 0.025],
      [0.42, 0, 0],
    );
  }
  body(
    ivory,
    [0.4, 0.684, 0.263, 0.23, 0.061],
    [0.753, 0.685, 0.288, 0.202, 0.062],
    [1.015, 0.7, 0.218, 0.108, 0.033],
  );
  body(
    red,
    [0.522, 0.674, 0.338, 0.057, 0.015],
    [0.743, 0.69, 0.352, 0.061, 0.014],
    [0.98, 0.7, 0.267, 0.033, 0.009],
  );
  body(
    titanium,
    [0.617, 0.795, 0.33, 0.05, 0.081],
    [1.25, 1.13, 0.79, 0.069, 0.041],
    [1.484, 1.24, 1.033, 0.009, 0.01],
  );
  body(
    ivory,
    [0.436, 0.381, 0.272, 0.062, 0.069],
    [0.811, 0.385, 0.101, 0.074, 0.069],
    [1.31, 0.382, 0.026, 0.019, 0.017],
  );
  for (let i = 0; i < 4; i++)
    block(amber, [0.439, 0.09 + i * 0.037, 0.893], [0.04, 0.017, 0.044]);
  flush(wing);
  const opposite = wing.clone();
  opposite.scale.x = -1;
  ship.add(wing, opposite);
  const exhaust = [];
  for (let s of [-1, 1]) {
    for (let [x, y, z, r] of [
      [0.704, 0.025, 1.19, 0.155],
      [0.324, -0.135, 1.03, 0.064],
    ]) {
      const jet = new T.Mesh(
        new T.ConeGeometry(r, 1, 24, 1, true).translate(0, 0.5, 0),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          vertexShader:
            "varying vec2 st; void main(){st=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
          fragmentShader:
            "varying vec2 st;void main(){gl_FragColor=vec4(.23,1.4,3.,pow(1.-st.y,2.1));}",
        }),
      );
      jet.position.set(s * x, y, z);
      jet.rotation.x = Math.PI / 2;
      ship.add(jet);
      exhaust.push({ jet, r });
    }
  }
  return (speed, boost) => {
    const thrust = 1 + speed * 0.017;
    blue.color.setRGB(0.015, boost ? 3 : 1.6, boost ? 8 : 4);
    for (const { jet, r } of exhaust)
      jet.scale.y = r * (boost ? 8 : 3.8) * thrust;
  };
}

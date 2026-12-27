import { createBlasts } from "./blasts.js";
import { architecture, portalVisibility, combineRigid } from "./visibility.js";
import { createMap } from "./minimap.js";
import { metalMaps, rim, diffuser } from "./materials.js";
import { geology } from "./geology.js";
import { vessel } from "./vessel.js";
import { lighting, surroundings } from "./lighting.js";
import { foundry } from "./foundry.js";
import * as T from "three";
const v = (...a) => new T.Vector3(...a),
  axes = [v(1), v(0, 1), v(0, 0, 1)],
  Z = axes[2];
const rnd = Math.random,
  cube = new T.BoxGeometry(),
  stone = new T.DodecahedronGeometry(1, 0);
const rooms = [
  ["Dock 05", 0, 0, 0, 0x42bcff],
  ["Refinery", 0, 0, -1, 0xff5724],
  ["Khepri mine", -1, 0, -1, 0xff9824],
  ["Deep bore", -1, -1, -1, 0xff4411],
  ["Pump station", 0, -1, -1, 0x27dada],
  ["Detention", 1, 0, -1, 0x9966ff],
  ["Research lab", 1, 1, -1, 0x12ffcc],
  ["Defense grid", 0, 1, -1, 0xff2244],
  ["Crater outpost", 0, 1, -2, 0xffa358],
  ["Orbital array", 0, 2, -2, 0x55bbff],
  ["Freight hub", 1, 0, 0, 0xffb039],
  ["Coolant vault", 1, -1, -1, 0x44aaff],
  ["Survey rig", -1, 1, -1, 0x44ddff],
  ["Scrapyard", -1, 0, 0, 0xff6522],
].map(([name, x, y, z, color], id) => ({
  name,
  id,
  p: v(x, y, z).multiplyScalar(64),
  color,
  links: [],
}));
const links = [
  [0, 1],
  [1, 2],
  [2, 3, 2],
  [3, 4],
  [4, 1, 1],
  [1, 5],
  [5, 6, 1],
  [6, 7],
  [7, 1, 1],
  [7, 8],
  [8, 9, 1],
  [0, 10, 1],
  [10, 5, 2],
  [5, 11, 1],
  [11, 4],
  [2, 12, 2],
  [12, 7, 1],
  [0, 13, 2],
  [13, 2],
];
function texture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  let grad = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [i, a] of [
    [0, 1],
    [0.1, 0.58],
    [0.32, 0.18],
    [1, 0],
  ])
    grad.addColorStop(i, "rgba(255,255,255," + a + ")");
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function createGame($, play, end, combat = false) {
  const renderer = new T.WebGLRenderer({ antialias: false });
  document.body.prepend(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(79, 1, 0.06, 340);
  let quality;
  function resize() {
    quality = $("quality").value;
    const budget =
      quality === "lite" ? 518400 : quality === "fast" ? 1152000 : 2080000;
    const ratio =
      quality === "high"
        ? Math.min(1.6, devicePixelRatio)
        : Math.min(
            devicePixelRatio,
            quality === "balanced" ? 1.3 : 1,
            Math.sqrt(budget / (innerWidth * innerHeight)),
          );
    renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  window.onresize = resize;
  resize();
  scene.background = new T.Color(0x050c17);
  scene.fog = new T.FogExp2(0x142734, 0.022);
  const panel = metalMaps.map,
    dustMap = texture(),
    mats = new Map(),
    { bake, finish } = architecture(scene);
  panel.colorSpace = T.SRGBColorSpace;
  panel.anisotropy = 8;

  const core = diffuser(0xff5216, 1.72),
    cell = diffuser(0x15ffac, 1.21);
  const plate = rim(
    new T.MeshStandardMaterial({
      ...metalMaps,
      normalScale: new T.Vector2(0.94, 0.94),
      roughness: 1,
      metalness: 0.65,
    }),
    0.24,
  );
  function material(color) {
    if (color.isMaterial) return color;
    if (!mats.has(color))
      mats.set(
        color,
        typeof color === "string"
          ? new T.MeshBasicMaterial({
              color: new T.Color(color).multiplyScalar(
                color === "#abfaff" ? 3.3 : 2.35,
              ),
            })
          : rim(
              new T.MeshStandardMaterial({
                color: new T.Color(color).multiplyScalar(2.7),
                ...metalMaps,
                normalScale: new T.Vector2(0.53, 0.53),
                roughness: 1,
                metalness: 0.61,
                flatShading: true,
              }),
              0.43,
            ),
      );
    return mats.get(color);
  }
  function mesh(g, geo, col, x, y, z, w = 1, h = 1, d = 1) {
    let m = new T.Mesh(geo, material(col));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = m.receiveShadow = !m.material.isMeshBasicMaterial;
    g.add(m);
    return m;
  }
  const box = (g, ...a) => mesh(g, cube, ...a);
  function group(p, parent = scene) {
    let g = new T.Group();
    g.position.copy(p);
    parent.add(g);
    return g;
  }
  const dark = 0x28323b,
    steel = 0x69747c,
    orange = 0xe24b12,
    ice = "#abfaff",
    hot = "#ff611a";
  const { basalt, sandstone, shape } = geology();
  const detail = foundry({
    mesh,
    box,
    plate,
    dark,
    steel,
    orange,
    ice,
    hot,
  });
  const areas = [],
    targets = [],
    drops = [],
    bolts = [],
    sparks = [];
  function volume(p, size, room) {
    areas.push({ bounds: new T.Box3().setFromCenterAndSize(p, size), room });
  }
  function target(g, type, hp, r, room) {
    combineRigid(g);
    let t = {
      g,
      type,
      hp,
      r,
      room,
      base: g.position.clone(),
      cool: 2 + rnd() * 2,
    };
    targets.push(t);
    return t;
  }
  function frame(g, z, color) {
    for (let i of [-1, 1]) {
      box(g, dark, 5.25 * i, 0, z, 0.85, 11.4, 0.9);
      box(g, steel, 0, 5.25 * i, z, 10, 0.85, 0.9);
      box(g, color, 5 * i, 0, z + 0.47, 0.08, 2, 0.08);
      box(g, color, 5 * i, 0, z - 0.47, 0.08, 2, 0.08);
      for (let j of [-1, 1])
        box(g, dark, i * 4.47, j * 4.47, z, 2.35, 0.77, 1).rotation.z =
          (i * j * Math.PI) / 4;
    }
  }
  function sign(g, text, y) {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 128;
    let ctx = c.getContext("2d");
    ctx.fillStyle = "#0c161d";
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = "#e1f4ff";
    ctx.font = "bold 82px monospace";
    ctx.textAlign = "center";
    ctx.fillText(text.toUpperCase(), 512, 94);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    mesh(
      g,
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({ map }),
      0,
      y,
      0.7,
      12,
      1.5,
      1,
    );
  }
  for (let [a, b, kind] of links) {
    const A = rooms[a],
      B = rooms[b],
      dir = B.p.clone().sub(A.p).normalize(),
      mid = A.p.clone().lerp(B.p, 0.5);
    const link = {
      a,
      b,
      dir,
      mid,
      secret: [10, 11, 12, 13].includes(a) || [10, 11, 12, 13].includes(b),
    };
    A.links.push(link);
    B.links.push(link);
    volume(
      mid,
      v(10, 10, 10).addScaledVector(
        dir.clone().set(Math.abs(dir.x), Math.abs(dir.y), Math.abs(dir.z)),
        26,
      ),
      link,
    );
    const g = group(mid);
    g.quaternion.setFromUnitVectors(Z, dir);
    for (let s of [-1, 1])
      for (let z of [-10, 0, 10]) {
        box(g, plate, 5.25 * s, 0, z, 0.5, 10, 10);
        box(g, plate, 0, 5.25 * s, z, 10, 0.5, 10);
        box(g, orange, 4.8 * s, 3, z, 0.34, 0.34, 10);
        box(g, ice, 2 * s, 4.92, z, 0.15, 0.15, 6);
      }
    for (let z = -15; z <= 15; z += 5) {
      frame(g, z, z % 10 ? dark : ice);
      for (let s of [-1, 1]) {
        box(g, z % 10 ? hot : ice, s * 4.68, 0, z, 0.1, 4, 0.23);
      }
    }
    detail.tunnel(g, a, b);
    bake(g, link);
    if (kind) {
      const gate = group(mid.clone().addScaledVector(dir, -14));
      gate.quaternion.copy(g.quaternion);
      if (kind === 1) {
        for (let j = -5; j <= 5; j++)
          box(gate, plate, 0, j * 0.88, 0, 9.8, 0.7, 0.58).rotation.x = 0.4;
        for (let s of [-1, 1]) box(gate, orange, s * 3, 0, 0, 0.42, 10, 1);
        box(gate, hot, 0, 0, -0.55, 2, 0.25, 0.1);
      } else
        for (let x = -4; x <= 4; x += 2)
          for (let y = -4; y <= 4; y += 2)
            mesh(
              gate,
              shape(),
              basalt,
              x,
              y,
              rnd(),
              1.85,
              1.7,
              1.7,
            ).rotation.z = rnd() * 6;
      link.gate = target(gate, "gate", kind * 4, 5, A);
      link.gate.dir = dir;
      link.gate.rubble = kind === 2;
      link.gate.cell = link;
    }
  }
  // Each sector has a different set of industrial fixtures around the flight space.
  const obstacles = [];
  function fixtures(r) {
    const g = group(r.p),
      tone = "#" + r.color.toString(16).padStart(6, "0");
    for (let x of [-1, 1])
      for (let z of [-1, 1]) {
        const a = x * 10,
          b = z * 10;
        if ([2, 3, 13].includes(r.id)) {
          for (let i = -2; i <= 2; i++) {
            const rock = mesh(
              g,
              shape(),
              i % 2 ? sandstone : basalt,
              a * 1.3,
              i * 6,
              b * 1.3,
              5,
              5,
              5,
            );
            rock.rotation.set(rnd(), rnd(), rnd());
            if (i % 2)
              box(g, hot, a * 1.02, i * 6, b * 1.02, 0.24, 3, 0.24).rotation.z =
                0.34;
          }
        } else if ([5, 6, 10, 11].includes(r.id)) {
          for (let i = -2; i <= 2; i++) {
            box(g, dark, a, i * 5.5, b, 4, 5.3, 4);
            box(g, plate, a, i * 5.5, b - z * 2, 3.7, 5, 0.25);
            for (let k = -2; k <= 2; k++)
              box(
                g,
                r.id === 5 ? steel : tone,
                a + k * 0.62,
                i * 5.5,
                b - z * 2.2,
                0.16,
                3.4,
                0.21,
              );
            box(g, tone, a, i * 5.5 + 2, b - z * 2.2, 3, 0.14, 0.16);
          }
        } else if (r.id !== 8 && r.id !== 9 && r.id !== 0) {
          mesh(g, new T.CylinderGeometry(2, 2, 34, 24), plate, a, 0, b);
          for (let i = -2; i <= 2; i++) {
            mesh(
              g,
              new T.CylinderGeometry(2.7, 2.7, 2.8, 24),
              plate,
              a,
              i * 6,
              b,
            );
            mesh(
              g,
              new T.CylinderGeometry(2.54, 2.54, 0.18, 24),
              tone,
              a,
              i * 6 + 1.8,
              b,
            );
            for (let k = 0; k < 14; k++) {
              const theta = (k * 2 * Math.PI) / 14;
              const x = a + Math.sin(theta) * 2.65,
                z = b + Math.cos(theta) * 2.65;
              box(g, dark, x, i * 6, z, 0.26, 3.36, 0.28).rotation.y = theta;
              box(
                g,
                k % 4 === 0 ? orange : steel,
                x,
                i * 6 + 0.73,
                z,
                0.52,
                0.47,
                0.39,
              ).rotation.y = theta;
              if (k % 3 === 0) box(g, steel, x, i * 6 + 3, z, 0.14, 3.28, 0.16);
            }
          }
        } else continue;
        let rock = [2, 3, 13].includes(r.id);
        obstacles.push(
          new T.Box3().setFromCenterAndSize(
            r.p.clone().add(v(a, 0, b).multiplyScalar(rock ? 1.3 : 1)),
            v(rock ? 8 : 4.5, 33, rock ? 8 : 4.5),
          ),
        );
      }
    bake(g, r);
  }
  for (let r of rooms) {
    fixtures(r);
    volume(r.p, v(34, 34, 34), r);
    const tint = "#" + r.color.toString(16).padStart(6, "0");
    for (let ax of axes)
      for (let s of [-1, 1]) {
        const n = ax.clone().multiplyScalar(s);
        const passage = r.links.find(
          (l) => l.dir.dot(n) * (l.a === r.id ? 1 : -1) > 0.9,
        );
        const g = group(r.p.clone().addScaledVector(n, 17));
        g.quaternion.setFromUnitVectors(Z, n.clone().negate());
        const sky = (r.id === 8 || r.id === 9) && !passage && n.y !== -1;
        for (let x of [-11, 0, 11])
          for (let y of [-11, 0, 11]) {
            if ((x || y || !passage) && !sky)
              box(g, plate, x, y, -0.35, x ? 12 : 10, y ? 12 : 10, 0.7);
          }
        if (passage) {
          frame(g, 0.26, passage.secret ? "#4e565a" : tint);
          if (!passage.secret)
            sign(
              g,
              rooms[passage.a === r.id ? passage.b : passage.a].name,
              6.8,
            );
        }
        detail.wall(g, r, n, passage, sky, tint);
        bake(g, r);
      }
    if ([3, 6, 8].includes(r.id)) {
      const g = group(r.p);
      mesh(g, new T.IcosahedronGeometry(1.47, 3), core, 0, 0, 0);
      for (let i = -4; i <= 4; i++) {
        mesh(
          g,
          new T.TorusGeometry(1.97, 0.067, 8, 32),
          i % 3 ? steel : hot,
          0,
          i * 0.36,
          0,
        ).rotation.x = Math.PI / 2;
      }
      for (let i = 0; i < 12; i++) {
        let theta = (i * Math.PI) / 6;
        for (let s of [-1, 1]) {
          box(
            g,
            plate,
            Math.sin(theta) * 2.33,
            1.93 * s,
            Math.cos(theta) * 2.33,
            0.77,
            1.27,
            0.58,
          ).rotation.y = theta;
          box(
            g,
            hot,
            Math.sin(theta) * 2.64,
            1.93 * s,
            Math.cos(theta) * 2.64,
            0.36,
            0.092,
            0.08,
          ).rotation.y = theta;
        }
      }
      for (let s of [-1, 1]) {
        mesh(g, new T.CylinderGeometry(2.6, 2.6, 0.7, 12), dark, 0, s * 2.3, 0);
        mesh(
          g,
          new T.TorusGeometry(2.4, 0.12, 8, 32),
          hot,
          0,
          s * 1.7,
          0,
        ).rotation.x = Math.PI / 2;
      }
      for (let j = 0; j < 6; j++)
        box(
          g,
          steel,
          Math.sin(j * 1.047) * 2.3,
          0,
          Math.cos(j * 1.047) * 2.3,
          0.35,
          5,
          0.35,
        );
      target(g, "relay", 14, 2.55, r);
    }
    if (combat && r.id !== 0)
      for (let j = 0; j < (r.id === 9 ? 1 : 2); j++) robot(r, j);
    if ([0, 4, 10, 11, 12, 13, 7, 8].includes(r.id))
      pickup(r.p.clone().add(v(6, -3, 6)));
  }
  const visibleCells = portalVisibility(rooms, finish());
  function robot(r, j) {
    const boss = r.id === 9,
      heavy = r.id === 5 || r.id === 7,
      turret = heavy && j === 1,
      miner = [2, 3, 13].includes(r.id);
    const g = group(
      r.p
        .clone()
        .add(
          boss
            ? v()
            : turret
              ? v(7, 7, 14)
              : v(j ? 6 : -5, j ? 3 : -2, j ? -5 : 5),
        ),
    );
    mesh(g, stone, heavy ? 0x9f3430 : steel, 0, 0, 0, 1, 0.83, 0.8);
    box(g, dark, 0, 0, 0.67, 1.5, 0.52, 0.3);
    box(g, "#ff2211", 0, 0, 0.86, 1.16, 0.2, 0.1);
    for (let s of [-1, 1]) {
      for (let j = 0; j < 4; j++) {
        box(
          g,
          plate,
          s * (0.58 + j * 0.064),
          0.38 - j * 0.113,
          0.61,
          0.39,
          0.089,
          0.43,
        ).rotation.z = s * 0.4;
        mesh(
          g,
          new T.CylinderGeometry(0.22, 0.22, 0.084, 12),
          j === 2 ? orange : steel,
          1.1 * s,
          -0.28,
          0.62 + j * 0.14,
        ).rotation.x = Math.PI / 2;
      }
      box(g, orange, s * 1.05, 0.2, 0, 0.56, 0.95, 1.3).rotation.z = -s * 0.45;
      mesh(
        g,
        new T.CylinderGeometry(0.2, 0.3, 1.4, 8),
        dark,
        s * 1.1,
        -0.28,
        0.53,
      ).rotation.x = Math.PI / 2;
      box(g, hot, s * 1.1, -0.28, 1.25, 0.23, 0.23, 0.1);
      box(g, steel, s * 1.44, 0.6, -0.3, 0.16, 1.5, 0.46).rotation.z =
        -s * 0.55;
      if (boss || heavy)
        for (let k of [-1, 1])
          box(g, dark, s * 1.35, k * 0.97, 0, 0.45, 1.5, 0.9).rotation.z =
            -s * k * 0.67;
    }
    if (miner)
      for (let s of [-1, 1]) {
        mesh(
          g,
          new T.ConeGeometry(0.35, 1.5, 8),
          0xf79527,
          s * 0.85,
          -0.51,
          1.38,
        ).rotation.x = Math.PI / 2;
      }
    if (turret)
      mesh(
        g,
        new T.CylinderGeometry(1.8, 1.8, 3, 12),
        dark,
        0,
        0,
        -1.65,
      ).rotation.x = Math.PI / 2;
    if (boss) g.scale.setScalar(2.75);
    target(
      g,
      boss ? "warden" : "bot",
      boss ? 60 : heavy ? 8 : 4,
      boss ? 3.8 : 1.38,
      r,
    ).turret = turret;
  }
  function pickup(p) {
    const g = group(p);
    mesh(g, new T.CylinderGeometry(0.42, 0.42, 0.94, 32), cell, 0, 0, 0);
    for (let s of [-1, 1])
      mesh(
        g,
        new T.CylinderGeometry(0.55, 0.55, 0.26, 12),
        plate,
        0,
        0.54 * s,
        0,
      );
    for (let i = 0; i < 6; i++)
      box(
        g,
        steel,
        0.42 * Math.cos(i * 1.047),
        0,
        0.42 * Math.sin(i * 1.047),
        0.085,
        1,
        0.085,
      );
    mesh(g, new T.TorusGeometry(0.86, 0.06, 6, 20), "#70ffaa", 0, 0, 0);
    combineRigid(g);
    g.traverse((o) => (o.castShadow = false));
    drops.push(g);
  }
  const ship = group(v());
  const engines = vessel(ship);
  const render = lighting(scene, camera, renderer);
  const dynamicCasters = [];
  for (const obj of [
    ship,
    ...targets.filter((t) => t.type !== "gate").map((t) => t.g),
  ])
    obj.traverse((o) => {
      if (o.castShadow) dynamicCasters.push(o);
    });
  let liveShadows;

  const stars = Array.from({ length: 10000 }, () =>
    v().randomDirection().multiplyScalar(260),
  );
  const skyGroup = group(v());
  const points = new T.Points(
    new T.BufferGeometry().setFromPoints(stars),
    new T.PointsMaterial({ color: 0xffffff, size: 0.6, fog: false }),
  );
  skyGroup.add(points);
  const bands = document.createElement("canvas");
  bands.width = 1024;
  bands.height = 512;
  const paint = bands.getContext("2d");
  for (let y = 0; y < 512; y++) {
    const l = 45 + 9 * Math.sin(y / 24) + 3 * Math.sin(y / 3) + rnd() * 6;
    paint.fillStyle = "hsl(" + (20 + 6 * Math.sin(y / 31)) + ",47%," + l + "%)";
    paint.fillRect(0, y, 1024, 1);
  }
  const bandMap = new T.CanvasTexture(bands);
  bandMap.colorSpace = T.SRGBColorSpace;
  const planet = mesh(
    skyGroup,
    new T.SphereGeometry(54, 64, 48),
    new T.MeshStandardMaterial({ map: bandMap, fog: false }),
    50,
    12,
    -134,
  );
  planet.rotation.z = 0.18;
  for (let j = 0; j < 12; j++)
    mesh(
      skyGroup,
      new T.RingGeometry(66 + j * 1.9, 67.5 + j * 1.9, 128),
      new T.MeshBasicMaterial({
        color: 0xca8a55,
        transparent: true,
        opacity: 0.24 + rnd() * 0.37,
        side: T.DoubleSide,
        fog: false,
      }),
      50,
      12,
      -134,
    ).rotation.x = 1.34;
  const landscape = group(rooms[8].p);
  for (let i = 0; i < 100; i++) {
    let a = rnd() * Math.PI * 2,
      d = 29 + rnd() * 28;
    mesh(
      landscape,
      shape(),
      sandstone,
      Math.cos(a) * d,
      -18,
      Math.sin(a) * d,
      9,
      6 + rnd() * 19,
      9,
    );
  }
  const dust = new T.Points(
    new T.BufferGeometry().setFromPoints(
      Array.from({ length: 2400 }, () =>
        v(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(48),
      ),
    ),
    new T.PointsMaterial({
      color: 0xffdea1,
      map: dustMap,
      depthWrite: false,
      size: 0.075,
      transparent: true,
      opacity: 0.65,
    }),
  );
  const secondDust = dust.clone();
  secondDust.material = dust.material.clone();
  const clouds = [dust, secondDust];
  scene.add(...clouds);
  const skyMaterials = skyGroup.children.map((o) => {
    o.material.transparent = true;
    return { material: o.material, opacity: o.material.opacity };
  });
  // Terrain shares its source material with interior rockfalls.
  const terrain = sandstone.clone();
  terrain.onBeforeCompile = sandstone.onBeforeCompile;
  terrain.customProgramCacheKey = sandstone.customProgramCacheKey;
  terrain.transparent = true;
  // Only fade during the tunnel crossover. Opaque mountains benefit from
  // front-to-back depth rejection in the outpost.
  const mountains = new Map();
  for (const rock of landscape.children) {
    rock.updateMatrix();
    if (!mountains.has(rock.geometry)) mountains.set(rock.geometry, []);
    mountains.get(rock.geometry).push(rock);
  }
  landscape.clear();
  for (const [geo, rocks] of mountains) {
    rocks.sort((a, b) => a.position.lengthSq() - b.position.lengthSq());
    const batch = new T.InstancedMesh(geo, sandstone, rocks.length);
    rocks.forEach((rock, i) => batch.setMatrixAt(i, rock.matrix));
    batch.receiveShadow = true;
    landscape.add(batch);
  }
  mountains.clear();
  landscape.updateMatrixWorld(true);
  landscape.traverse((o) => {
    o.matrixAutoUpdate = false;
    o.matrixWorldAutoUpdate = false;
  });
  skyGroup.traverse((o) => (o.castShadow = false));

  scene.add(new T.HemisphereLight(0xb4d8ff, 0x808a9b, 0.21));
  const sun = new T.DirectionalLight(0xffddbb, 0.42);
  sun.position.set(-5, 6, 2);
  scene.add(sun);
  const light = (color, power, dist) => {
    let l = new T.PointLight(color, power, dist, 1.65);
    scene.add(l);
    return l;
  };
  const lamp = light(0xb6e6ff, 6, 32),
    flash = light(0x42eaff, 0, 11);
  const blasts = createBlasts(scene, flash),
    drift = v();
  let finale = 0;
  const pos = v(0, 0, 10),
    vel = v(),
    q = new T.Quaternion(),
    ray = new T.Ray();
  let marker = 0,
    hp = 100,
    cores = 0,
    time = 0,
    fire = 0,
    heavyCooldown = 0,
    hurt = 0,
    notice = 0,
    area = areas.find((a) => a.room.id === 0),
    room = rooms[0],
    won = false,
    kills = 0;
  const visited = new Set([0]);
  let gateRevision = 0;
  const map = createMap($("minimap"), rooms, visited);
  function say(t) {
    $("notice").textContent = t;
    notice = time + 3;
  }
  say(
    combat
      ? "Combat   •   Destroy the three relay cores"
      : "Free flight   •   Explore all 14 rooms",
  );
  function turn(x, y) {
    const speed = $("sense").value * 0.002;
    rotate(1, -x * speed);
    rotate(0, y * speed * ($("invert").checked ? 1 : -1));
  }
  const rotation = new T.Quaternion(),
    forward = v(),
    thrust = v(),
    candidate = v(),
    offset = v(),
    sample = v();
  function rotate(i, a) {
    if (a !== 0) q.multiply(rotation.setFromAxisAngle(axes[i], a)).normalize();
  }
  function inside(p, pad = 0) {
    for (let i = 0; i < areas.length; i++) {
      const { min, max } = areas[i].bounds;
      if (
        p.x >= min.x + pad &&
        p.x <= max.x - pad &&
        p.y >= min.y + pad &&
        p.y <= max.y - pad &&
        p.z >= min.z + pad &&
        p.z <= max.z - pad
      )
        return areas[i];
    }
  }
  const solids = targets.filter((t) => t.type === "relay" || t.type === "gate");
  function blocked(p, pad) {
    if (!inside(p, pad)) return true;
    for (const box of obstacles) if (box.distanceToPoint(p) < pad) return true;
    for (const t of solids) {
      if (t.hp <= 0) continue;
      const d2 = p.distanceToSquared(t.base);
      if (t.type === "gate") {
        if (
          d2 < 64 &&
          Math.abs(
            (p.x - t.base.x) * t.dir.x +
              (p.y - t.base.y) * t.dir.y +
              (p.z - t.base.z) * t.dir.z,
          ) <
            1 + pad
        )
          return true;
      } else if (d2 < (2.3 + pad) ** 2) return true;
    }
    return false;
  }
  function trace(origin, dir, max) {
    ray.set(origin, dir);
    let dist = max,
      hit = null;
    for (let t of targets) {
      if (t.hp <= 0) continue;
      let pt;
      if (t.type === "gate") {
        pt = ray.intersectPlane(
          new T.Plane().setFromNormalAndCoplanarPoint(t.dir, t.base),
          v(),
        );
        if (pt && pt.distanceTo(t.base) > 6.9) pt = null;
      } else pt = ray.intersectSphere(new T.Sphere(t.g.position, t.r), v());
      if (pt && pt.distanceTo(origin) < dist) {
        dist = pt.distanceTo(origin);
        hit = t;
      }
    }
    for (let o of obstacles) {
      const p = ray.intersectBox(o, v());
      if (p && p.distanceTo(origin) < dist) {
        dist = p.distanceTo(origin);
        hit = null;
      }
    }
    for (let i = 0.24; i < dist; i += 0.24)
      if (!inside(ray.at(i, sample))) {
        dist = i;
        hit = null;
        break;
      }
    return { point: ray.at(dist, v()), hit, contact: dist < max };
  }
  // One fixed-capacity instance buffer replaces individual meshes for
  // transient lasers and shrapnel. Reuse entries as their lifetimes expire.
  const capacity = 320;
  const effects = new T.InstancedMesh(
    cube,
    new T.MeshBasicMaterial(),
    capacity,
  );
  effects.frustumCulled = false;
  effects.instanceMatrix.setUsage(T.DynamicDrawUsage);
  effects.count = 0;
  scene.add(effects);
  const free = [];
  function effect(color, life) {
    if (sparks.length === capacity) free.push(sparks.pop());
    const e = free.pop() ?? { m: new T.Object3D(), delta: v() };
    e.color = material(color).color;
    e.life = life;
    e.presented = false;
    e.fragment = false;
    sparks.push(e);
    return e;
  }
  function burst(p, n, color, size = 0) {
    for (let i = 0; i < n; i++) {
      const chunk = size && i % 5 === 0;
      const e = effect(
        chunk ? "#a54a25" : i % 4 === 0 ? "#ffdf90" : color,
        (size ? 0.36 : 0.1) + rnd() * (size ? 0.72 : 0.25),
      );
      e.fragment = true;
      e.delta.randomDirection().multiplyScalar(3 + rnd() * (size ? 19 : 10));
      e.m.position.copy(p);
      if (size) e.m.position.addScaledVector(e.delta, rnd() * 0.08);
      const w = chunk ? size * (0.035 + rnd() * 0.055) : 0.025 + rnd() * 0.045;
      e.m.scale.set(
        w,
        chunk ? w * 0.45 : w,
        chunk ? w * 1.45 : w * (3 + rnd() * 8),
      );
      e.m.lookAt(sample.copy(e.m.position).add(e.delta));
      e.spin = chunk ? rnd() * 18 - 9 : 0;
    }
  }
  function shoot(dir, heavy = false) {
    const aim = ship.visible
      ? trace(camera.position, dir, 90).point.sub(pos).normalize()
      : dir;
    const { point, hit, contact } = trace(pos, aim, 90);
    play("gun", heavy ? 0.68 : 0.35);
    blasts.impact(contact ? point : null, aim, hit);
    for (let s of [-1, 1]) {
      let start = v(s * 0.78, -0.46, -0.95)
        .applyQuaternion(q)
        .add(pos);
      const { m, delta } = effect(
        heavy ? "#ff8126" : ice,
        heavy ? 0.12 : 0.065,
      );
      delta.set(0, 0, 0);
      m.position.copy(start).lerp(point, 0.5);
      const width = heavy ? 0.12 : 0.035;
      m.scale.set(width, width, start.distanceTo(point));
      m.lookAt(point);
    }
    if (contact) burst(point, heavy ? 28 : 11, hit || heavy ? hot : ice);
    if (!hit) return;
    if (hit.type === "warden" && cores < 3) {
      say("Warden shielded  /  Destroy all relays");
      return;
    }
    hit.hp = Math.max(0, hit.hp - (heavy ? 4 : 1));
    hit.blink = 0.09;
    marker = time + 0.11;
    if (hit.hp > 0) return;
    scene.remove(hit.g);
    const duration = blasts.detonate(hit, pos);
    burst(
      hit.g.position,
      hit.type === "bot" ? 58 : 108,
      hit.type === "relay" ? ice : hot,
      hit.r,
    );
    if (hit.type === "gate") {
      // Scatter fragments across the full width of the shutter.
      for (const side of [-3, 3]) {
        const edge = v(side, 0, 0)
          .applyQuaternion(hit.g.quaternion)
          .add(hit.base);
        burst(edge, 28, hot, 3);
      }
    }
    play("boom", 0.7);
    if (hit.type === "relay") {
      cores++;
      hp = 100;
      say(
        combat && cores === 3
          ? "Warden exposed  /  Reach orbital array"
          : "Relay offline  /  Shields restored",
      );
    } else if (hit.type === "gate") {
      gateRevision++;
      rooms[hit.cell.a].shadowDirty = true;
      rooms[hit.cell.b].shadowDirty = true;
      say("Passage cleared");
    } else if (hit.type === "warden") {
      won = true;
      finale = time + duration;
    } else {
      kills++;
      if (kills % 2 === 0) pickup(hit.g.position);
    }
  }
  let routeRoom, routeCores, routeArea, routeVersion, guidance;
  function route() {
    routeRoom = room;
    routeArea = area;
    routeCores = cores;
    routeVersion = gateRevision;
    const queue = [[room]],
      seen = new Set();
    let path, goal;
    while (queue.length) {
      path = queue.shift();
      let r = path.at(-1);
      if (seen.has(r)) continue;
      seen.add(r);
      goal = !combat
        ? !visited.has(r.id)
          ? r
          : null
        : targets.find(
            (t) =>
              t.room === r &&
              t.hp > 0 &&
              t.type === (cores === 3 ? "warden" : "relay"),
          );
      if (goal) break;
      for (let l of r.links)
        if (!combat || !l.secret || [10, 11, 12, 13].includes(r.id))
          queue.push([...path, rooms[l.a === r.id ? l.b : l.a]]);
    }
    if (!goal) return null;
    let dest = combat ? goal.g.position : goal.p,
      label = cores === 3 ? "Warden" : "Relay";
    if (path.length > 1) {
      let next = path[1],
        link = room.links.find((l) => [l.a, l.b].includes(next.id));
      dest = room.p.clone().lerp(next.p, 0.32);
      if (area.room === link) dest = next.p;
      label = next.name;
      if (link.gate?.hp > 0) {
        label = "Blast";
        dest = link.gate.base;
      }
    }
    if (
      area.room.mid &&
      (!path[1] || ![area.room.a, area.room.b].includes(path[1].id))
    ) {
      dest = room.p;
      label = room.name;
    }
    return { dest, label };
  }
  const local = v(),
    inverse = new T.Quaternion();
  function guide() {
    if (
      routeRoom !== room ||
      routeArea !== area ||
      routeCores !== cores ||
      routeVersion !== gateRevision
    )
      guidance = route();
    if (!guidance || !$("route").checked) {
      $("guide").hidden = true;
      return;
    }
    $("guide").hidden = false;
    const { dest, label } = guidance;
    local
      .subVectors(dest, camera.position)
      .applyQuaternion(inverse.copy(q).invert());
    let x = local.x / (camera.aspect * 0.824),
      y = -local.y / 0.824;
    if (local.z >= 0 && Math.hypot(x, y) < 0.01) x = 1;
    let scale = Math.max(
      0.01,
      -local.z,
      Math.abs(x) / 0.84,
      Math.abs(y) / 0.73,
    );
    let el = $("guide");
    el.style.left = 50 + (50 * x) / scale + "%";
    el.style.top = 50 + (50 * y) / scale + "%";
    if (el.textContent !== label) el.textContent = label;
    el.style.marginTop = (Math.hypot(x, y) / scale < 0.15 ? -154 : 0) + "px";
  }
  const boss = targets.find((t) => t.type === "warden");
  let lastArea,
    lastRoom,
    lastDeck,
    lastCores,
    lastHp,
    lastGun,
    lastBoss,
    lastCount;
  let chase = $("chase").checked,
    lastInspect = false,
    boom = 1;
  function tick(dt, k) {
    if (quality !== $("quality").value) resize();
    if (liveShadows !== (quality === "high")) {
      liveShadows = quality === "high";
      for (const o of dynamicCasters) o.castShadow = liveShadows;
      for (const r of rooms) r.shadowDirty = true;
    }
    if (dt > 0.05) {
      dt *= 0.5;
      step(dt, k, true);
    }
    step(dt, k, false);
  }
  function step(dt, k, intermediate) {
    time += dt;
    fire -= dt;
    heavyCooldown -= dt;
    hurt -= dt;
    const key = (a, b) => (k[a] || 0) - (k[b] || 0);
    rotate(2, key("KeyQ", "KeyE") * dt * 2.1);
    rotate(1, key("ArrowLeft", "ArrowRight") * dt * 1.75);
    rotate(0, key("ArrowUp", "ArrowDown") * dt * 1.75);
    const boost = k.KeyB > 0.5;
    const dir = forward.set(0, 0, -1).applyQuaternion(q);
    const move = thrust
      .set(key("KeyD", "KeyA"), key("Space", "ShiftLeft"), key("KeyS", "KeyW"))
      .clampLength(0, 1)
      .applyQuaternion(q);
    vel.lerp(move.multiplyScalar(boost ? 29 : 15), 1 - Math.exp(-dt * 7));
    blasts.drift(dt, drift);
    for (let i = 0; i < 3; i++) {
      const step = vel.getComponent(i) * dt + drift.getComponent(i);
      if (Math.abs(step) < 1e-7) continue;
      const p = candidate.copy(pos).addScaledVector(axes[i], step);
      if (!blocked(p, 0.92)) pos.copy(p);
    }
    area = inside(pos);
    if (area.room.id !== undefined) {
      room = area.room;
      if (!visited.has(room.id)) {
        visited.add(room.id);
        if (!combat && visited.size === rooms.length)
          say("All 14 rooms explored");
      }
    }
    if (!intermediate && !$("minimap").hidden)
      map(pos, dir, area.room, gateRevision);

    camera.position.copy(pos);
    camera.quaternion.copy(q);
    const inspect = k.KeyC > 0.5;
    if (chase !== $("chase").checked) {
      chase = $("chase").checked;
      const hint = $("chaseShortcut").hidden
        ? ""
        : chase
          ? "   •   V for cockpit"
          : "   •   V for chase";
      say((chase ? "Chase view" : "Cockpit view") + hint);
      boom = 1;
    }
    if (lastInspect !== inspect) boom = 1;
    lastInspect = inspect;
    ship.visible = inspect || chase;
    if (ship.visible) {
      ship.quaternion.copy(q);
      ship.rotateZ(-0.16 * key("KeyD", "KeyA"));
      engines(vel.length(), boost);
      (inspect
        ? offset.set(-2.8, 1.53, -4.15)
        : offset.set(0, 2.36, 5.98)
      ).applyQuaternion(q);
      // Sweep the camera arm, then refine the first contact to avoid visible steps.
      let limit = 1;
      for (let i = 1; i <= 10; i++) {
        if (!blocked(candidate.copy(pos).addScaledVector(offset, i / 10), 0.65))
          continue;
        limit = (i - 1) / 10;
        let high = i / 10;
        for (let j = 0; j < 6; j++) {
          const mid = (limit + high) / 2;
          if (blocked(candidate.copy(pos).addScaledVector(offset, mid), 0.65))
            high = mid;
          else limit = mid;
        }
        break;
      }
      // Pull in immediately at walls, ease back out when the path clears.
      boom = Math.min(limit, boom + (1 - boom) * (1 - Math.exp(-9 * dt)));
      camera.position.addScaledVector(offset, boom);
      // Preserve the hull's projected size. Physics and weapons still use pos.
      const scale = Math.max(0.08, boom);
      ship.scale.setScalar(scale);
      ship.position.copy(pos).addScaledVector(offset, boom - scale);
    }
    if (inspect) {
      camera.up.copy(axes[1]).applyQuaternion(q);
      camera.lookAt(ship.position);
    }
    const fov = inspect ? 47 : 79;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (!won && !inspect && k.secondary > 0.5 && heavyCooldown <= 0) {
      shoot(dir, true);
      heavyCooldown = 0.85;
    } else if (
      !won &&
      !inspect &&
      (k.fire || k.tap || k.KeyF > 0.5) &&
      fire <= 0
    ) {
      shoot(dir);
      fire = 0.132;
    }
    for (let t of targets) {
      if (won || t.hp <= 0 || t.type === "gate") continue;
      const g = t.g;
      t.blink = Math.max(0, (t.blink || 0) - dt);
      if (t.type === "relay") {
        g.rotation.y += dt;
        g.scale.setScalar(t.blink ? 1.08 : 1);
        continue;
      }
      if (t.room !== room || pos.distanceTo(t.room.p) > 28) continue;
      const boss = t.type === "warden";
      if (!t.turret)
        g.position
          .copy(t.base)
          .add(
            v(
              Math.sin(time + t.base.z) * 3,
              Math.cos(time * 1.4) * 2,
              Math.sin(time * 0.6) * 2,
            ),
          );
      g.lookAt(pos);
      g.rotateZ(Math.sin(time) * 0.18);
      g.scale.setScalar((boss ? 2.75 : 1) * (t.blink ? 1.12 : 1));
      t.cool -= dt;
      if (t.cool < 0) {
        t.cool = boss ? 0.65 : 2.2 + rnd();
        const m = mesh(
          scene,
          stone,
          "#ff391b",
          ...g.position.toArray(),
          0.23,
          0.23,
          0.23,
        );
        bolts.push({
          m,
          delta: pos
            .clone()
            .sub(m.position)
            .normalize()
            .multiplyScalar(boss ? 16 : 12),
          life: 4,
        });
      }
    }
    for (let list of [bolts, sparks])
      for (let i = list.length - 1; i >= 0; i--) {
        let b = list[i];
        // A laser can be shorter than a display frame on a slow GPU.
        if (list === bolts || b.fragment || b.presented) b.life -= dt;
        b.m.position.addScaledVector(b.delta, dt);
        if (list === sparks && b.fragment) {
          b.delta.multiplyScalar(Math.exp(-dt * 2.4));
          if (b.spin) b.m.rotateX(dt * b.spin);
          if (b.life < 0.2)
            b.m.scale.multiplyScalar(Math.max(0, b.life / (b.life + dt)));
        }
        if (list === bolts) {
          if (blocked(b.m.position, 0.06)) b.life = 0;
          if (!won && b.m.position.distanceTo(pos) < 1.12) {
            hp -= 8;
            hurt = 0.45;
            b.life = 0;
            play("boom", 0.22);
          }
        }
        if (b.life <= 0) {
          if (list === sparks) free.push(b);
          else scene.remove(b.m);
          list[i] = list.at(-1);
          list.pop();
        }
      }
    effects.visible = sparks.length !== 0;
    effects.count = sparks.length;
    if (!intermediate && effects.visible) {
      for (let i = 0; i < sparks.length; i++) {
        sparks[i].presented = true;
        const { m, color } = sparks[i];
        m.updateMatrix();
        effects.setMatrixAt(i, m.matrix);
        effects.setColorAt(i, color);
      }
      effects.instanceMatrix.needsUpdate = true;
      effects.instanceColor.needsUpdate = true;
    }
    for (let d of drops) {
      if (!d.visible) continue;
      d.rotation.y += dt * 2;
      if (hp < 100 && pos.distanceTo(d.position) < 2.5) {
        hp = Math.min(100, hp + 35);
        d.visible = false;
        say("Shield cell recovered");
      }
    }
    lamp.position
      .copy(pos)
      .addScaledVector(dir, 2.8)
      .add(v(1.6, 2, 0).applyQuaternion(q));
    lamp.intensity = inspect ? 9 : 12;
    blasts.update(dt, camera, pos, dir, $("shake").checked);
    if (intermediate) return;
    const zones = surroundings(rooms, area.room, pos);
    let skyWeight = 0,
      terrainWeight = 0;
    for (let i = 0; i < clouds.length; i++) {
      const cloud = clouds[i],
        zone = zones[i];
      cloud.visible = !!zone && zone.weight > 0;
      if (!cloud.visible) continue;
      cloud.position.copy(zone.room.p);
      cloud.material.opacity = 0.65 * zone.weight;
      cloud.rotation.y = time * 0.012;
      if (zone.room.id === 8 || zone.room.id === 9) skyWeight += zone.weight;
      if (zone.room.id === 8) terrainWeight += zone.weight;
    }
    skyGroup.position.copy(pos);
    skyGroup.visible = skyWeight > 0;
    for (const { material, opacity } of skyMaterials)
      material.opacity = opacity * skyWeight;
    landscape.visible = terrainWeight > 0;
    terrain.opacity = terrainWeight;
    if (landscape.visible)
      for (const batch of landscape.children)
        batch.material = terrainWeight === 1 ? sandstone : terrain;
    scene.fog.density = T.MathUtils.lerp(0.015, 0.009, skyWeight);
    $("damage").style.opacity = Math.max(hurt, 0);
    $("aim").style.borderColor = marker > time ? "#ff692b" : "";
    if (lastRoom !== room || lastBoss !== boss?.hp || lastCores !== cores) {
      $("boss").hidden = !boss || room.id !== 9;
      if (boss) {
        $("boss").textContent =
          cores < 3
            ? "Warden   /   Shielded"
            : "Warden   " + Math.round((100 * boss.hp) / 60) + "%";
        $("boss").style.setProperty("--health", (100 * boss.hp) / 60 + "%");
        lastBoss = boss.hp;
      }
      lastRoom = room;
    }
    const current = area.room,
      deck = Math.round(pos.y / 64) + 2;
    if (lastArea !== area || lastDeck !== deck) {
      $("location").textContent = current.mid
        ? rooms[current.a].name + " ↔ " + rooms[current.b].name
        : (room.id + 1).toString().padStart(2, "0") + "  /  " + room.name;
      $("minimap").setAttribute(
        "aria-label",
        "Deck " + deck + " · " + $("location").textContent,
      );
      lastArea = area;
      lastDeck = deck;
    }
    if (lastCount !== visited.size || lastCores !== cores) {
      $("goal").textContent = !combat
        ? "Explored  " + visited.size + " / " + rooms.length
        : cores === 3
          ? "Destroy the Warden"
          : "Relays   " + cores + " / 3";
      lastCount = visited.size;
      lastCores = cores;
    }
    if (lastHp !== hp) {
      $("shield").textContent = "Shield   " + Math.max(0, hp);
      $("shield").style.setProperty("--hp", hp * 2 + "px");
      lastHp = hp;
    }
    const gun =
      heavyCooldown > 0
        ? "Heavy  /  Charging"
        : boost
          ? "Boost  »"
          : "Pulse  /  ∞";
    if (lastGun !== gun) {
      $("gun").textContent = lastGun = gun;
    }
    $("notice").hidden = time > notice;
    guide();
    $("aim").hidden = !!inspect;
    if (inspect) {
      $("guide").hidden = true;
      $("notice").hidden = true;
    }
    const visible = visibleCells(
      camera,
      inside(camera.position)?.room ?? current,
      zones,
    );
    for (const t of targets) t.g.visible = visible.has(t.cell ?? t.room);
    render(zones, time, $("bloom").valueAsNumber, quality);
    if ((won && time >= finale) || hp <= 0)
      end(
        (won ? "Mission complete" : "Ship destroyed") +
          "  /  " +
          kills +
          " drones down",
      );
  }
  return { tick, turn };
}

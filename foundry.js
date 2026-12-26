import * as T from "three";
const v = (...a) => new T.Vector3(...a);
const signs = [-1, 1];
export function foundry({ mesh, box, plate, dark, steel, orange, ice, hot }) {
  const pipe = new T.CylinderGeometry(1, 1, 1, 12),
    ring = new T.TorusGeometry(1, 0.066, 6, 32);
  let seed = 402;
  function roll() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function tube(g, m, a, b, r) {
    const delta = b.clone().sub(a);
    const o = mesh(
      g,
      pipe,
      m,
      ...a.clone().lerp(b, 0.5).toArray(),
      r,
      delta.length(),
      r,
    );
    o.quaternion.setFromUnitVectors(v(0, 1, 0), delta.normalize());
  }
  function line(g, m, a, b, w) {
    const delta = b.clone().sub(a);
    const o = box(
      g,
      m,
      ...a.clone().lerp(b, 0.5).toArray(),
      w,
      w,
      delta.length(),
    );
    o.quaternion.setFromUnitVectors(v(0, 0, 1), delta.normalize());
  }
  function cable(g, a, b, sag, r) {
    let path = new T.QuadraticBezierCurve3(
      a,
      a
        .clone()
        .lerp(b, 0.5)
        .add(v(0, -sag, 1)),
      b,
    );
    mesh(g, new T.TubeGeometry(path, 16, r, 6, false), dark, 0, 0, 0);
  }
  function light(g, x, y, z, h, c = hot) {
    box(g, dark, x, y, z, 0.49, h + 0.5, 0.24);
    box(g, c, x, y, z + 0.15, 0.117, h, 0.08);
  }
  function turbine(g, x, y, r, c) {
    tube(g, dark, v(x, y, 0.05), v(x, y, 0.44), r);
    for (let i of [0.4, 0.79, 0.94, 1])
      mesh(g, ring, i === 0.79 ? c : steel, x, y, 0.66, r * i, r * i, 0.9);
    for (let j = 0; j < 15; j++) {
      const a = (j * Math.PI * 2) / 15;
      box(
        g,
        steel,
        x + Math.sin(a) * r * 0.55,
        y + Math.cos(a) * r * 0.55,
        0.5,
        r * 0.21,
        r * 0.62,
        0.18,
      ).rotation.set(0.24, 0.32, -a + 0.36);
    }
    tube(g, plate, v(x, y, 0.35), v(x, y, 0.93), r * 0.31);
    for (let i of signs)
      line(
        g,
        dark,
        v(x - r * 0.7, y + i * r * 0.7, 1.06),
        v(x + r * 0.7, y - i * r * 0.7, 1.06),
        0.18,
      );
  }
  function truss(g, y, z, start = -16, end = 16) {
    for (let k of signs)
      box(g, dark, (start + end) / 2, y + 0.72 * k, z, end - start, 0.21, 0.47);
    for (let i = start; i < end - 1; i += 2) {
      line(g, steel, v(i, y - 0.72, z), v(i + 1, y + 0.72, z), 0.105);
      line(g, steel, v(i + 1, y + 0.72, z), v(i + 2, y - 0.72, z), 0.105);
    }
  }
  function conduit(g, x, w) {
    const y = roll() * 12 - 6;
    for (let j = 0; j < 3; j++) {
      let u = x + j * (w * 2 + 0.12),
        r = w * (1 - j * 0.24);
      tube(g, j === 1 ? 0x933f23 : steel, v(u, -17, 0.7), v(u, 17, 0.7), r);
      for (let k = y - 18; k < 17; k += 6)
        if (k > -17) tube(g, dark, v(u, k, 0.7), v(u, k + 0.36, 0.7), r * 1.28);
    }
  }
  function wall(g, r, n, passage, sky, tint) {
    const mode =
      (r.id * 7 + Math.round((n.x + 2 * n.y + 3 * n.z) * 5) + 24) % 5;
    const overhead = n.y > 0,
      deck = n.y < 0;
    if (sky) {
      truss(g, 12, 0.45);
      for (let s of signs) box(g, dark, 15 * s, 0, 0.3, 0.65, 34, 0.9);
      return;
    }
    if (passage) {
      for (let s of signs) {
        box(g, plate, s * 6.03, 0, 0.44, 1.18, 12, 1);
        light(
          g,
          s * 5.68,
          1.4,
          1.05,
          passage.secret ? 0.36 : 2.6,
          passage.secret ? "#773016" : hot,
        );
        for (let j of signs) {
          box(g, dark, s * 5.42, j * 5.44, 0.81, 4.29, 1.36, 0.78).rotation.z =
            -s * j * 0.785;
          for (let i = 0; i < 5; i++)
            box(
              g,
              orange,
              s * (4.5 + i * 0.42),
              j * (6.39 - i * 0.42),
              1.216,
              0.28,
              1.1,
              0.06,
            ).rotation.z = -s * j * 0.34;
        }
        box(g, steel, 0, s * 5.4, 0.27, 9, 0.49, 0.7);
      }
    } else if (overhead || deck) {
      for (let i = -11; i <= 11; i += 2)
        box(g, dark, i, 0, 0.18, 0.25, 33, 0.4);
      if (overhead) {
        for (let k of [-8, 1, 9]) {
          box(g, dark, 0, k, 0.41, 14, 1.8, 0.51);
          for (let j of [-1, 1]) box(g, ice, 3 * j, k, 0.78, 4.97, 0.24, 0.1);
          for (let i = -6; i <= 6; i++) box(g, steel, i, k, 0.9, 0.09, 2, 0.12);
        }
      } else {
        for (let i of signs)
          for (let j = -6; j < 7; j++)
            box(g, orange, i * 4.5, j * 2.36, 0.04, 0.16, 1.55, 0.07);
      }
    } else if (mode < 2) turbine(g, 0, 0, 4 + roll(), tint);
    else if (mode === 2) {
      for (let i of signs)
        for (let j of signs) turbine(g, i * 3.12, j * 3.12, 2.55, dark);
    } else {
      for (let i = -3; i < 4; i++) {
        box(g, plate, i * 1.64, 0, 0.24, 1.52, 11, 0.43);
        for (let j = -4; j < 5; j++)
          box(
            g,
            j === 0 && roll() > 0.55 ? tint : dark,
            i * 1.64,
            j * 1.09,
            0.55,
            1.26,
            0.19,
            0.28,
          );
      }
    }
    const height = passage ? 9 : 7 + roll() * 4;
    truss(g, height, 1.1);
    if (!deck && mode !== 2) truss(g, -height - 0.73, 0.88);
    for (let s of signs) {
      let x = s * (8 + roll() * 3);
      box(g, plate, 14.95 * s, 0, 0.28, 2.85, 34, 0.8);
      for (let k of [-1, 1])
        box(g, dark, 14.95 * s + k * 1.21, 0, 0.81, 0.23, 34, 0.33);
      if (!deck) {
        if (roll() > 0.3) conduit(g, s < 0 ? x - 1.8 : x, 0.24 + roll() * 0.26);
        else
          for (let j = -2; j <= 2; j++)
            box(g, plate, x, j * 5, 0.4, 3.88, 4.74, 0.81);
        for (let k = 0; k < 3; k++) {
          let a = v(s * 15, 14 - k * 0.31, 1.04),
            b = v(s * (4 + roll() * 3), height + 1, 1.1);
          cable(g, a, b, 5 + roll() * 7, 0.049 + k * 0.019);
        }
        light(
          g,
          13 * s,
          roll() * 11 - 6,
          1.01,
          roll() * 2 + 0.5,
          mode === 1 ? tint : hot,
        );
        for (let j of signs) {
          let u = s * (6.7 + roll()),
            y = j * (6.8 + roll() * 5);
          box(g, dark, u, y, 0.47, 1.21, 2.18, 0.97);
          for (let k = -2; k <= 2; k++)
            box(
              g,
              roll() > 0.6 ? hot : steel,
              u,
              y + k * 0.29,
              1.01,
              0.79,
              0.066,
              0.09,
            );
        }
      }
      if (!overhead && !deck) {
        for (let j of signs) {
          line(g, dark, v(16 * s, 7 * j, 0.88), v(7 * s, 16 * j, 0.88), 1.28);
          line(g, steel, v(16 * s, 7 * j, 1.56), v(7 * s, 16 * j, 1.56), 0.14);
        }
      }
    }
  }
  function tunnel(g, a, b) {
    const color = a % 3 === 0 ? ice : hot;
    for (let s of signs) {
      for (let i of [-1, 1]) {
        tube(
          g,
          steel,
          v(s * 4.63, i * 3.65, -15),
          v(s * 4.63, i * 3.65, 15),
          0.22,
        );
        tube(
          g,
          dark,
          v(s * 4.59, i * 3.09, -15),
          v(s * 4.59, i * 3.09, 15),
          0.14,
        );
      }
      for (let j = -12; j <= 12; j += 6) {
        box(g, plate, s * 4.92, 0.42, j, 0.54, 4.5, 3.8);
        box(g, dark, s * 4.62, 0.42, j, 0.16, 1.75, 2.66);
        for (let i = -3; i <= 3; i++)
          box(
            g,
            i === 1 ? color : steel,
            s * 4.51,
            0.42 + i * 0.21,
            j,
            0.08,
            0.054,
            1.93,
          );
      }
    }
    if (b % 2 === 0)
      for (let i = -1; i <= 1; i++)
        tube(g, dark, v(i * 0.54, 4.72, -15), v(i * 0.54, 4.72, 15), 0.22);
  }
  return { wall, tunnel };
}

import * as T from "three";

// Derive tangent normals and a linear occlusion/roughness/metalness atlas
// from the same texels as the color layer. Share one set across all instances.
export function surfaceMaps(albedo, kind) {
  const normal = new T.Texture(),
    orm = new T.Texture();
  for (const map of [normal, orm]) {
    map.wrapS = albedo.wrapS;
    map.wrapT = albedo.wrapT;
    map.anisotropy = 4;
  }
  function bake() {
    const { width: w, height: h } = albedo.image;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(albedo.image, 0, 0);
    const pixels = ctx.getImageData(0, 0, w, h).data;
    const normals = ctx.createImageData(w, h),
      packed = ctx.createImageData(w, h);
    const heights = new Float32Array(w * h);
    const clamp = (x) => Math.max(0, Math.min(1, x));
    const rock = kind === "rock",
      paint = kind === "paint";
    for (let i = 0; i < w * h; i++) {
      const k = 4 * i;
      let grey = (pixels[k] + 2 * pixels[k + 1] + pixels[k + 2]) / 1020;
      // Compress highlights to keep scratches shallow relative to recessed seams.
      heights[i] = rock
        ? grey
        : paint
          ? grey * 0.7
          : clamp((grey - 0.045) * 3.6);
    }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = x + y * w,
          k = i * 4;
        const h0 = heights[i],
          l = heights[x ? i - 1 : i + w - 1],
          r = heights[x < w - 1 ? i + 1 : i - w + 1];
        const up = heights[y ? i - w : i + w * (h - 1)],
          down = heights[y < h - 1 ? i + w : i - w * (h - 1)];
        const scale = rock ? 2.7 : 1.45;
        const nx = (l - r) * scale,
          ny = (down - up) * scale,
          inv = 127.5 / Math.sqrt(1 + nx * nx + ny * ny);
        normals.data[k] = 127.5 + nx * inv;
        normals.data[k + 1] = 127.5 + ny * inv;
        normals.data[k + 2] = 127.5 + inv;
        normals.data[k + 3] = 255;
        let recess = 0;
        for (let d = 2; d <= 16; d *= 2) {
          const mean =
            (heights[y * w + ((x + d) % w)] +
              heights[y * w + ((x + w - d) % w)] +
              heights[x + w * ((y + d) % h)] +
              heights[x + w * ((y + h - d) % h)]) *
            0.25;
          recess += Math.max(0, mean - h0 - 0.025);
        }
        const stain =
          rock || paint ? 0 : clamp((pixels[k] - pixels[k + 2] - 6) / 40);
        const grit = clamp(Math.abs(h0 - (l + r + up + down) * 0.25) * 4);
        const pit = clamp(recess * 0.72);
        packed.data[k] = 255 * (1 - 0.86 * pit);
        packed.data[k + 1] =
          255 *
          (rock
            ? 0.76 + 0.2 * grit
            : paint
              ? 0.37 + 0.4 * grit + 0.2 * pit
              : 0.31 + 0.53 * stain + 0.26 * grit + 0.25 * pit);
        packed.data[k + 2] = rock
          ? 0
          : 255 * (1 - 0.91 * stain) * (1 - 0.54 * pit);
        packed.data[k + 3] = 255;
      }
    ctx.putImageData(normals, 0, 0);
    normal.image = canvas;
    normal.needsUpdate = true;
    const other = document.createElement("canvas");
    other.width = w;
    other.height = h;
    other.getContext("2d").putImageData(packed, 0, 0);
    orm.image = other;
    orm.needsUpdate = true;
  }
  if (albedo.image) bake();
  return {
    bake,
    maps: {
      map: albedo,
      normalMap: normal,
      roughnessMap: orm,
      metalnessMap: orm,
      aoMap: orm,
    },
  };
}

function wear() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#faf9f7";
  ctx.fillRect(0, 0, 512, 512);
  const rand = () => T.MathUtils.seededRandom();
  for (let i = 0; i < 4300; i++) {
    ctx.fillStyle = i % 4 ? "#100d0b20" : "#291c0d64";
    ctx.fillRect(rand() * 512, rand() * 512, rand() * 2, rand() * 9);
  }
  for (let i = 0; i < 17; i++) {
    const x = rand() * 512,
      y = rand() * 512;
    ctx.strokeStyle = "#1c1c23c0";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(x, y, 96, 200);
    for (let j = 0; j < 4; j++) ctx.fillRect(x + 6 + j * 6, y + 6, 3, 9);
  }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
function strata() {
  const noise = new ImprovedNoise();
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d"),
    pixels = ctx.createImageData(512, 512);
  // Fractured mineral bands, with a finer layer for chipped edges.
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      let f = 0,
        warp = noise.noise(x * 0.018, y * 0.018, 17) * 16;
      for (let j = 1; j <= 64; j *= 2) {
        const sample = noise.noise(x * 0.031 * j, (y + warp) * 0.041 * j, 24);
        f += Math.abs(sample) * Math.pow(j, -0.45);
      }
      const i = (y * 512 + x) * 4,
        l = 41 + f * 103 + Math.random() * 19;
      pixels.data.set([l, l * 0.93, l * 0.84, 255], i);
    }
  ctx.putImageData(pixels, 0, 0);
  const stone = new T.CanvasTexture(c);
  stone.colorSpace = T.SRGBColorSpace;
  return stone;
}
window.bake = async (url) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  const textures = {
    steel: new T.Texture(image),
    paint: wear(),
    rock: strata(),
  };
  const output = {};
  for (const [id, texture] of Object.entries(textures)) {
    const { maps } = surfaceMaps(texture, id);
    if (id !== "steel") output[id] = texture.image.toDataURL();
    output[id + "-normal"] = maps.normalMap.image.toDataURL();
    output[id + "-orm"] = maps.aoMap.image.toDataURL();
  }
  return output;
};

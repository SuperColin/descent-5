import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER,
  args: process.env.METAL
    ? ["--enable-gpu", "--use-angle=metal"]
    : ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 500));
  });
  await page.addInitScript(() => {
    let seed = 31;
    Math.random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  });
  await page.goto(pathToFileURL("Descent 5.html").href);
  assert.equal(await page.title(), "Descent 5");
  await page.click("#start", { timeout: 60000 });
  await page.waitForTimeout(1400);
  const stats = await page.evaluate(async () => {
    const canvas = document.querySelector("canvas"),
      gl = canvas.getContext("webgl2");
    const { width: w, height: h } = canvas;
    const raf = requestAnimationFrame;
    const bytes = new Uint8Array(w * h * 4);
    // Measure the same engine and overhead strip in consecutive frames.
    const frames = [];
    const sample = () => {
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
      const sum = (x, y, dx, dy) => {
        let s = 0;
        for (let j = y; j < y + dy; j++)
          for (let i = x; i < x + dx; i++) {
            const k = 4 * ((h - j - 1) * w + i);
            s += bytes[k] + bytes[k + 1] + bytes[k + 2];
          }
        return s / (dx * dy * 3);
      };
      frames.push([sum(257, 274, 50, 53), sum(238, 39, 124, 30)]);
    };
    for (let i = 0; i < 12; i++) {
      if (i >= 6)
        window.dispatchEvent(new MouseEvent("mousemove", { movementX: 2 }));
      await new Promise((resolve) =>
        raf(() => {
          sample();
          resolve();
        }),
      );
    }
    const slider = document.querySelector("#bloom");
    slider.value = 0;
    slider.dispatchEvent(new Event("input"));
    await new Promise((resolve) =>
      raf(() => {
        sample();
        resolve();
      }),
    );
    return frames;
  });
  console.log(stats.map((a) => a.map((x) => x.toFixed(2))));
  assert.deepEqual(errors, []);
  assert.ok(stats.every(([v]) => v > 10));
  for (let i = 0; i < 2; i++) {
    const idle = stats.slice(0, 6).map((frame) => frame[i]);
    assert.ok(
      Math.max(...idle) - Math.min(...idle) < 0.3,
      "Unstable idle lighting",
    );
    assert.ok(
      stats[12][i] < stats[11][i],
      "Glow slider did not reduce brightness",
    );
  }
  assert.equal(
    await page.evaluate(() => JSON.parse(localStorage.d5).bloom),
    "0",
  );
} finally {
  await browser.close();
}

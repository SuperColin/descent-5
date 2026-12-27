import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER,
  args: process.env.METAL
    ? ["--enable-gpu", "--use-angle=metal"]
    : ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 540 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && errors.length < 4)
      errors.push(m.text().slice(0, 500));
  });
  await page.route("**/game.js*", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      "return { tick, turn };",
      `
      window.state=()=>({time,z:pos.z,beams:sparks.filter(e=>!e.fragment).length,shadows:renderer.shadowMap.enabled});
      return {tick,turn};`,
    );
    await route.fulfill({ response, body });
  });
  await page.addInitScript(() => {
    const raf = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (fn) => {
      if (fn.name !== "frame") return raf(fn);
      window.fly = fn;
    };
  });
  await page.goto("http://localhost:5175/?quality=lite");
  assert.equal(await page.title(), "Descent 5");
  assert.equal(await page.inputValue("#quality"), "lite");
  await page.click("#start");
  await page.waitForFunction(() => window.fly && window.state);
  await page.keyboard.down("w");
  await page.keyboard.down("f");
  const result = await page.evaluate(() => {
    const now = performance.now();
    fly(now);
    const start = state();
    let shots = 0;
    for (let i = 1; i <= 15; i++) {
      fly(now + (i * 1000) / 15);
      if (state().beams) shots++;
    }
    const canvas = document.querySelector("body > canvas");
    return {
      seconds: state().time - start.time,
      distance: start.z - state().z,
      shots,
      pixels: canvas.width * canvas.height,
      shadows: state().shadows,
    };
  });
  console.log(result);
  assert.ok(
    Math.abs(result.seconds - 1) < 0.001 &&
      result.distance > 12 &&
      result.distance <= 15.01,
  );
  assert.ok(result.shots >= 7 && result.pixels <= 518400 && !result.shadows);
  await page.keyboard.up("w");
  await page.keyboard.up("f");
  for (const quality of ["balanced", "lite"]) {
    await page.keyboard.press("p");
    await page.click("[data-page=options]");
    await page.selectOption("#quality", quality);
    assert.equal(await page.isVisible("#bloom"), quality !== "lite");
    await page.click("#back");
    await page.click("#start");
    await page.evaluate(() => fly(performance.now()));
    assert.equal(
      await page.evaluate(() => state().shadows),
      quality !== "lite",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

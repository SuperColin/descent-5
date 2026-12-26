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
      /return\s*\{\s*tick,\s*turn,?\s*\}/,
      `window.flight = {pos, q, camera, ship, tick, vel};
      return {tick,turn}`,
    );
    await route.fulfill({ response, body });
  });
  await page.goto("http://localhost:5175");
  assert.equal(await page.title(), "Descent 5");
  await page.click("#start");
  await page.waitForFunction(() => window.flight?.camera.fov === 79);
  const check = async (chase) =>
    page.evaluate((chase) => {
      const { pos, camera, ship, tick, vel, q } = window.flight;
      vel.set(0, 0, 0);
      q.identity();
      for (const z of [10, 14, 16, 16.07, 12, 0, -14, -16, -18, -22, -32, 16]) {
        pos.set(0, 0, z);
        tick(1 / 60, {});
        if (ship.visible !== chase) throw Error("View changed at " + z);
        if (chase) {
          const relative = camera.position
            .clone()
            .sub(ship.position)
            .divideScalar(ship.scale.x);
          if (Math.abs(relative.z - 5.98) > 0.001 || camera.position.z > 16.36)
            throw Error("Framing at " + z);
        } else if (!camera.position.equals(pos)) throw Error("Cockpit offset");
      }
    }, chase);
  await check(true);
  await page.screenshot({ path: "/tmp/d5-wall.jpg" });
  await page.keyboard.press("v");
  await check(false);
  await page.keyboard.down("c");
  await page.waitForFunction(
    () => flight.ship.visible && flight.camera.fov === 47,
  );
  await page.keyboard.up("c");
  await page.waitForFunction(
    () => !flight.ship.visible && flight.camera.fov === 79,
  );
  await page.reload();
  assert.equal(await page.isChecked("#chase"), false);
  await page.click("#start");
  await page.waitForFunction(() => window.flight?.camera.fov === 79);
  await check(false);
  await page.keyboard.press("v");
  await check(true);
  assert.deepEqual(errors, []);
  console.log(
    "Camera framing, V toggle, temporary inspection and persistence passed",
  );
} finally {
  await browser.close();
}

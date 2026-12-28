import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER,
  args: ["--enable-gpu", "--use-angle=metal"],
});
try {
  for (let file of process.argv.slice(2).length
    ? process.argv.slice(2)
    : ["Descent 5.html"]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 500));
    });
    await page.addInitScript(() => {
      const old = requestAnimationFrame;
      window.intervals = [];
      let last;
      window.requestAnimationFrame = (fn) =>
        old((t) => {
          if (last && last !== t) intervals.push(t - last);
          last = t;
          fn(t);
        });
    });
    const session = await page.context().newCDPSession(page);
    await session.send("Performance.enable");
    const metrics = async () =>
      Object.fromEntries(
        (await session.send("Performance.getMetrics")).metrics.map((x) => [
          x.name,
          x.value,
        ]),
      );
    await page.goto(pathToFileURL(file).href);
    assert.equal(await page.title(), "Descent 5");
    const updated = await page.locator("#quality").count();
    await page.click("#start", { timeout: 45000 });
    await page.waitForTimeout(1600);
    if (updated) {
      assert.ok(await page.isVisible("#metrics"));
      assert.equal(await page.textContent("#syncMode"), "V-Sync");
      await page.keyboard.press("F3");
      await page.waitForSelector("#metrics", { state: "hidden" });
      await page.keyboard.press("F3");
      await page.waitForSelector("#metrics");
    }
    await page.evaluate(() => (intervals.length = 0));
    const begin = await metrics();
    await page.keyboard.down("w");
    await page.waitForTimeout(3600);
    await page.keyboard.up("w");
    const end = await metrics();
    console.log(
      file,
      await page.evaluate(() => {
        const sorted = intervals.slice().sort((a, b) => a - b);
        return {
          samples: sorted.length,
          avg: sorted.reduce((a, b) => a + b, 0) / sorted.length,
          p95: sorted[Math.floor(0.95 * sorted.length)],
          location: document.querySelector("#location").textContent,
        };
      }),
      "renderer main-thread task time (ms/s)",
      (1000 * (end.TaskDuration - begin.TaskDuration)) /
        (end.Timestamp - begin.Timestamp),
    );
    if (updated) {
      await page.keyboard.press("p");
      await page.click("[data-page=options]");
      await page.selectOption("#quality", "fast");
      await page.selectOption("#limit", "30");
      await page.click("#back");
      await page.click("#start");
      await page.waitForTimeout(1800);
      assert.equal(await page.textContent("#syncMode"), "30 cap");
      const fps = await page.textContent("#rate");
      console.log("After preset change", fps);
      assert.ok(parseInt(fps) <= 32 && parseInt(fps) > 0);
      await page.keyboard.press("p");
      await page.waitForTimeout(150);
      await page.evaluate(() => (intervals.length = 0));
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(() => intervals.length), 0);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}

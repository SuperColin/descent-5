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
  const page = await browser.newPage({
    viewport: { width: 1280, height: 760 },
  });
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 1200));
  });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("requestfailed", (r) => errors.push(r.url().slice(0, 80)));
  await page.goto(pathToFileURL("Descent 5.html").href);
  if ((await page.title()) !== "Descent 5")
    throw Error("Incorrect project. Check the server URL.");
  await page.waitForTimeout(500);
  await page.click("#start", { timeout: 45000 });
  await page.waitForSelector("#minimap[data-deck='2']", { timeout: 45000 });
  await page.keyboard.press("m");
  assert.equal(await page.isVisible("#minimap"), false);
  await page.keyboard.press("m");
  assert.equal(await page.isVisible("#minimap"), true);
  await page.keyboard.press("v");
  await page.keyboard.press("v");
  await page.waitForTimeout(800);
  await page.screenshot({ path: "/tmp/d5-final.jpg" });
  await page.keyboard.down("b");
  await page.waitForTimeout(450);
  await page.screenshot({ path: "/tmp/d5-boost.jpg" });
  await page.keyboard.up("b");
  await page.keyboard.down("c");
  await page.waitForTimeout(850);
  await page.screenshot({ path: "/tmp/d5-inspect.jpg" });
  await page.keyboard.up("c");
  await page.keyboard.press("p");
  await page.waitForSelector("#start");
  assert.deepEqual(errors, []);
  console.log("Standalone launch, view change and pause passed");
} finally {
  await browser.close();
}

import { build } from "vite";
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
const result = await build({
  logLevel: "error",
  build: {
    lib: { entry: "tools/bake-source.js", formats: ["iife"], name: "Baker" },
    write: false,
  },
});
const browser = await chromium.launch({ executablePath: process.env.BROWSER });
try {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    let seed = 31;
    Math.random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  });
  await page.goto("about:blank");
  await page.addScriptTag({ content: (result[0] ?? result).output[0].code });
  const source =
    "data:image/png;base64," +
    readFileSync("public/steel.png").toString("base64");
  const maps = await page.evaluate((url) => window.bake(url), source);
  for (const [name, data] of Object.entries(maps)) {
    writeFileSync(
      "public/" + name + ".png",
      Buffer.from(data.split(",")[1], "base64"),
    );
  }
} finally {
  await browser.close();
}

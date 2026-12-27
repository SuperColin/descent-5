import { withOcclusion } from "./ao-probe.mjs";
// Production build injected in memory only. Run with the same browser and
// viewport for comparisons. readPixels fences batches, never individual frames.
import { build } from "vite";
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import assert from "node:assert/strict";
const prefix = process.argv[2] || "bench";
const N = Number(process.env.FRAMES || 18);
const combat = !!process.env.COMBAT;
const instrument = `
 renderer.info.autoReset=false
 const gl=renderer.getContext()
 const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
 const renderFrame=(id,step,draw)=>{
    pos.copy(rooms[id].p).add(v(0,0,id===0?9:10))
    vel.set(0,0,0)
    q.setFromAxisAngle(axes[1],Math.sin(step*.12)*.18)

    if(id===0&&window.corridor)pos.z=-32-step*.12
    tick(1/60,{},draw)
 }
 window.probe={
   device:gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL),
   size:[gl.drawingBufferWidth,gl.drawingBufferHeight], 
   ready:()=>!!panel.image,
   sim(id,n){
    const t=performance.now()
    for(let i=0;i<n;i++)renderFrame(id,i,false)
    return (performance.now()-t)/n
   },
   measure(id,n){
    renderer.info.reset()
    const start=performance.now()
    for(let i=0;i<n;i++)renderFrame(id,i,true)
    const submit=performance.now()
    sync()
    const end=performance.now()
    const {calls,triangles}=renderer.info.render
    return {ms:(end-start)/n,submit:(submit-start)/n,calls:calls/n,triangles:triangles/n}
   },
   snap(id){renderFrame(id,0,true);return renderer.domElement.toDataURL("image/png")},
   flag(name,value){if(name==="shadow")renderer.shadowMap.enabled=value;else $(name).value=value},
 }
`;
const out = await build({
  logLevel: "error",
  build: { write: false },
  plugins: [
    {
      name: "bench",
      enforce: "pre",
      transform(source, id) {
        if (process.env.SSAO && id.endsWith("/lighting.js"))
          return withOcclusion(source);
        if (id.endsWith("/main.js"))
          return source.replaceAll("requestAnimationFrame(frame);", "");
        if (id.endsWith("/game.js")) {
          const changed = source
            .replace(
              "function tick(dt, k) {",
              "let draw=true; function tick(dt, k, present=true) { draw=present;",
            )
            .replace("render(zones, time,", "if(draw)render(zones, time,")
            .replace(
              "return { tick, turn };",
              instrument + "return { tick, turn };",
            );
          if (
            !changed.includes("if(draw)") ||
            !changed.includes("window.probe")
          )
            throw Error("Benchmark hooks missing");
          return changed;
        }
      },
    },
  ],
});
const assets = new Map(
  (out[0] ?? out).output.map((a) => ["/" + a.fileName, a.code ?? a.source]),
);
const browser = await chromium.launch({
  executablePath: process.env.BROWSER,
  args: ["--use-angle=metal", "--enable-gpu"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: Number(process.env.DPR || 2),
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 500));
  });
  await page.route("http://descent.test/**", (route) => {
    let path = new URL(route.request().url()).pathname;
    if (path === "/") path = "/index.html";
    const body = assets.get(path) ?? readFileSync("public/" + basename(path));
    return route.fulfill({
      body: Buffer.from(body),
      contentType:
        {
          html: "text/html",
          js: "text/javascript",
          css: "text/css",
          png: "image/png",
          mp3: "audio/mpeg",
          woff2: "font/woff2",
        }[path.split(".").pop()] || "application/octet-stream",
    });
  });
  await page.addInitScript(() => {
    let seed = 31;
    Math.random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
  });
  await page.goto("http://descent.test/");
  assert.equal(await page.title(), "Descent 5");
  if (process.env.QUALITY)
    await page.selectOption("#quality", process.env.QUALITY, {
      force: true,
      timeout: 3000,
    });
  if (!combat) await page.click("[data-page=brief]");
  await page.click(combat ? "#start" : "#practice", { timeout: 60000 });
  await page.waitForFunction(() => window.probe?.ready());
  const meta = await page.evaluate(() => ({
    device: probe.device,
    size: probe.size,
  }));
  console.log(meta);
  let data = { meta };
  for (const [name, id] of Object.entries({
    dock: 0,
    tunnel: 0,
    refinery: 1,
    mine: 3,
    crater: 8,
  })) {
    await page.evaluate((name) => (window.corridor = name === "tunnel"), name);
    const snap = await page.evaluate((id) => probe.snap(id), id);
    writeFileSync(
      "/tmp/" + prefix + "-" + name + ".png",
      Buffer.from(snap.split(",")[1], "base64"),
    );
    const r = await page.evaluate(
      ({ id, N }) => {
        probe.measure(id, 5);
        const samples = Array.from({ length: 3 }, () => probe.measure(id, N));
        const sim = Array.from({ length: 3 }, () => probe.sim(id, 120)).sort(
          (a, b) => a - b,
        )[1];
        return { ...samples.sort((a, b) => a.ms - b.ms)[1], sim };
      },
      { id, N },
    );
    data[name] = r;
    console.log(name, r);
  }
  if (process.env.ABLATE) {
    const r = await page.evaluate((N) => {
      window.corridor = false;
      const run = () => {
        probe.measure(1, 6);
        return probe.measure(1, N);
      };
      const all = run();
      probe.flag("bloom", 0);
      const noBloom = run();
      probe.flag("shadow", false);
      const noShadowsOrBloom = run();
      return { all, noBloom, noShadowsOrBloom };
    }, N);
    console.log(r);
    data.ablation = r;
  }
  assert.deepEqual(errors, []);
  writeFileSync("/tmp/" + prefix + ".json", JSON.stringify(data, null, 2));
} finally {
  await browser.close();
}

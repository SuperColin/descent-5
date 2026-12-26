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
      `window.runBlast=(kind,chase)=>{
        const t=kind==="gate"?rooms[0].links.find(l=>l.b===10).gate:targets.find(x=>x.type===kind&&x.hp>0)
        const d=kind==="gate"?v(1,0,0):v(0,0,-1)
        pos.copy(t.g.position).addScaledVector(d,-9)
        vel.set(0,0,0)
        q.setFromUnitVectors(v(0,0,-1),d)
        $("chase").checked=chase
        tick(0,{})
        const start=pos.clone()
        t.hp=1
        shoot(d)
        if(t.hp>0)throw Error("missed "+kind)
        window.advance=(n)=>{
          for(let i=0;i<n;i++)tick(1/30,{})
          if(blocked(pos,.92))throw Error('ship inside wall')
          return {push:start.clone().sub(pos).dot(d),shake:q.angleTo(camera.quaternion),count:sparks.length}
        }
        return advance(3)
      }
      return {tick(){},turn}`,
    );
    await route.fulfill({ response, body });
  });
  await page.goto("http://localhost:5175");
  assert.equal(await page.title(), "Descent 5");
  await page.click("#start");
  await page.waitForFunction(() => window.runBlast !== undefined);
  for (const [kind, chase] of [
    ["gate", true],
    ["relay", false],
  ]) {
    const first = await page.evaluate(
      ([kind, chase]) => window.runBlast(kind, chase),
      [kind, chase],
    );
    console.log(kind, first);
    await page.screenshot({ path: "/tmp/d5-" + kind + "-blast.jpg" });
    assert.ok(first.shake > 0 && first.push > 0 && first.count > 50);
    await page.evaluate(() => window.advance(5));
    await page.screenshot({ path: "/tmp/d5-" + kind + "-wave.jpg" });
    const last = await page.evaluate(() => window.advance(40));
    console.log(last);
    assert.ok(
      last.shake < 1e-6 &&
        last.count === 0 &&
        last.push > first.push &&
        last.push < 2,
    );
  }
  const steady = await page.evaluate(() => {
    document.getElementById("shake").checked = false;
    return window.runBlast("relay", false);
  });
  assert.ok(steady.shake < 1e-6 && steady.push > 0);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

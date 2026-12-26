import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER,
  args: process.env.METAL
    ? ["--enable-gpu", "--use-angle=metal"]
    : ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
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
      `
 window.checkTransitions=()=>{
 let paths=0
 for(const [a,b] of links)for(const [start,end] of [[a,b],[b,a]]){
 let prior=0
 for(let step=0;step<=256;step++){
 const p=rooms[start].p.clone().lerp(rooms[end].p,step/256)
 const zones=surroundings(rooms,inside(p).room,p)
 const weight=zones.find(z=>z.room.id===end)?.weight??0
 if(weight<prior-1e-6||weight-prior>.013||Math.abs(zones.reduce((s,z)=>s+z.weight,0)-1)>1e-6)throw Error("Lighting step "+start+" "+end)
 prior=weight
 }
 if(prior!==1)throw Error("Incomplete fade")
 paths++
 }
 return paths
 }
 window.frames=(start,end)=>{
 $("chase").checked=false
 for(const t of targets)if(t.type==='gate'){t.hp=0;t.g.visible=false;scene.remove(t.g)}
 const direction=rooms[end].p.clone().sub(rooms[start].p).normalize()
 q.setFromUnitVectors(v(0,0,-1),direction)
 const gl=renderer.getContext()
 let last
 return [49.999,50.001].map(distance=>{
 pos.copy(rooms[start].p).addScaledVector(direction,distance)
 vel.set(0,0,0)
 tick(0,{})
 let data=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4)
 gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,data)
 const change=last?data.reduce((sum,n,i)=>sum+Math.abs(n-last[i]),0)/(data.length*.75):0
 const mean=data.reduce((sum,n,i)=>sum+(i%4===3?0:n),0)/(data.length*.75)
 last=data
 return {change,mean}
 })
 }
 return {tick,turn}`,
    );
    await route.fulfill({ response, body });
  });
  await page.goto(process.env.URL || "http://localhost:5175");
  assert.equal(await page.title(), "Descent 5");
  await page.click("#start", { timeout: 60000 });
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => window.checkTransitions()), 38);
  for (const path of [
    [0, 1],
    [1, 0],
    [2, 3],
    [3, 2],
    [7, 8],
    [8, 7],
  ]) {
    const frames = await page.evaluate((path) => window.frames(...path), path);
    console.log(path, frames);
    assert.ok(frames[1].mean > 5 && frames[1].change < 1);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

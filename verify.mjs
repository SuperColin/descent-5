import { chromium } from "playwright";
const combatTest = process.argv.includes("--combat");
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
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 900));
  });
  await page.route("**/game.js*", async (route) => {
    const response = await route.fetch();
    let code = await response.text();
    code = code.replace(
      /return\s*\{\s*tick,\s*turn,?\s*\}/,
      `
 window.verify=()=>{
 ship.visible=false;
 const passed=[]
 for(const [a,b] of links){
 for(const [from,to] of [[a,b],[b,a]]){
 let start=rooms[from].p,finish=rooms[to].p
 const dir=finish.clone().sub(start).normalize()
 pos.copy(start).addScaledVector(dir,9)
 const l=rooms[from].links.find(l=>[l.a,l.b].includes(to))
 if(l.gate){
 l.gate.hp=4;scene.add(l.gate.g)
 if(trace(pos,dir,60).hit!==l.gate)throw Error('cannot hit gate '+from+' '+to)
 for(let j=0;j<4;j++)shoot(dir)
 }
 for(let i=9;i<=55;i+=.25)if(blocked(start.clone().addScaledVector(dir,i),.92))throw Error('blocked '+from+' '+to+' '+i)
 passed.push([from,to])
 }
 }
 for(let t of targets.filter(t=>t.type==='relay'||t.type==='warden').sort((a,b)=>a.type.localeCompare(b.type))){
 pos.copy(t.base).add(v(0,0,8))
 for(let j=0;j<65&&t.hp>0;j++)shoot(v(0,0,-1))
 }
 return {connections:passed.length,won,cores,hostiles:targets.filter(t=>t.type==='bot'||t.type==='warden').length,bolts:bolts.length}
 }
 window.preview=id=>{pos.copy(rooms[id].p).add(v(0,0,9));vel.set(0,0,0);q.identity()}
 return {tick,turn}`,
    );
    await route.fulfill({ response, body: code });
  });
  await page.goto(process.env.URL || "http://localhost:5175");
  if ((await page.title()) !== "Descent 5")
    throw Error("Incorrect project. Check the server URL.");
  await page.click("[data-page=controls]");
  await page.click("#back");
  if (!combatTest) {
    await page.click("[data-page=brief]");
    await page.click("#practice", { timeout: 60000 });
  } else await page.click("#start", { timeout: 60000 });
  await page.waitForTimeout(800);
  for (const i of combatTest ? [1] : [0, 1, 3, 8, 9]) {
    await page.evaluate((id) => window.preview(id), i);
    await page.waitForFunction(
      (id) =>
        document
          .querySelector("#location")
          .textContent.startsWith(String(id + 1).padStart(2, "0")),
      i,
    );
    const expected = { 0: 2, 1: 2, 3: 1, 8: 3, 9: 4 };
    if (
      (await page.getAttribute("#minimap", "data-deck")) !== String(expected[i])
    )
      throw Error("Incorrect deck");
    if (!combatTest && (await page.isVisible("#boss")))
      throw Error("Unexpected boss HUD");

    await page.screenshot({
      path: "/tmp/d5-" + (combatTest ? "combat" : "map") + "-" + i + ".jpg",
    });
  }
  await page.waitForTimeout(450);
  const result = await page.evaluate(() => window.verify());
  if (errors.length) throw Error(errors.join("\n"));
  console.log(result);
  if (
    result.won !== combatTest ||
    (combatTest && result.hostiles !== 25) ||
    (!combatTest && (result.hostiles || result.bolts)) ||
    result.cores !== 3 ||
    result.connections !== 38
  )
    throw Error("Mission verification failed");
} finally {
  await browser.close();
}

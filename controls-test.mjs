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
  await page.addInitScript(() => {
    window.stick = {
      connected: true,
      index: 0,
      id: "Test Flight Stick",
      mapping: "",
      axes: [0, 0, 0, 0, 3.28, 0],
      buttons: Array.from({ length: 16 }, () => ({ value: 0, pressed: false })),
    };
    window.pads = [stick];
    Object.defineProperty(navigator, "getGamepads", { value: () => pads });
  });
  await page.route("**/game.js*", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /function tick\(dt, k\) \{/,
      "function tick(dt, k) { window.frameInputs={...k}; window.velocity=vel; window.rotation=q;",
    );
    await route.fulfill({ response, body });
  });
  await page.goto("http://localhost:5175");
  assert.equal(await page.title(), "Descent 5");
  page.setDefaultTimeout(8000);
  await page.click("[data-page=controls]");
  await page.selectOption("#layout", "flight");
  await page.click('[aria-label="Bank right binding 2"]');
  await page.keyboard.press("j");
  await page.click("[data-input=devices]");
  await page.waitForSelector(".device");
  const action = (k) => page.locator('[data-action="' + k + '"]');
  await action("ArrowUp").click();
  await page.evaluate(() => (stick.axes[1] = 0.09));
  await page.waitForTimeout(180);
  assert.equal(await action("ArrowUp").getAttribute("aria-pressed"), "true");
  await page.screenshot({ path: "/tmp/d5-controls.jpg" });
  const before = await action("ArrowUp").boundingBox();
  await page.evaluate(() => (stick.axes[1] = 0.86));
  await page.waitForSelector('[data-action="ArrowUp"].assigned');
  assert.equal((await action("ArrowUp").boundingBox()).y, before.y);
  assert.match(await action("ArrowUp").textContent(), /Axis 2 \+/);
  assert.match(await action("ArrowDown").textContent(), /Axis 2 −/);
  await action("KeyB").click();
  await page.evaluate(() => (stick.axes[1] = 0.39));
  await page.waitForTimeout(130);
  await page.evaluate(() => (stick.axes[1] = 0));
  assert.equal(await action("KeyB").getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await action("KeyB").getAttribute("aria-pressed"), "false");
  await action("KeyB").click();
  await page.keyboard.press("Delete");
  assert.match(await action("KeyB").textContent(), /Unassigned/);
  await page.getByText("Undo", { exact: true }).click();
  assert.match(await action("KeyB").textContent(), /Button 3/);
  await action("KeyM").click();
  await page.evaluate(() => (stick.buttons[10].value = 1));
  await page.waitForSelector('[data-action="KeyM"].assigned');
  assert.match(await action("KeyM").textContent(), /Button 11/);
  await action("KeyD").click();
  await page.waitForTimeout(100);
  assert.equal(await action("KeyD").getAttribute("aria-pressed"), "true");
  await page.evaluate(() => {
    stick.buttons[10].value = 0;
    stick.axes[4] = -3 / 7;
  });
  await page.waitForSelector('[data-action="KeyD"].assigned');
  await page.evaluate(() => (stick.axes[4] = 3.28));
  await page.getByText("Advanced setup").click();
  await page.evaluate(() => (stick.buttons[14].value = 1));
  await page.waitForFunction(() =>
    document.querySelector(".lastInput").textContent.includes("Button 15"),
  );
  await page.click(".lastInput");
  assert.equal(
    await page.evaluate(() =>
      document.activeElement.getAttribute("aria-label"),
    ),
    "Button 15",
  );
  const axis = page.locator(".axis").nth(1);
  if (!(await axis.locator(".tuning").isVisible()))
    await axis.locator("button").first().click();
  assert.ok(await axis.locator("input[type=checkbox]").isChecked());
  assert.equal(await page.inputValue('[aria-label="Button 11"]'), "KeyM");
  await page.selectOption('[aria-label="Axis 6 mode"]', "split");
  await page.selectOption('[aria-label="Axis 6 Positive"]', "KeyB");
  await page.reload();
  await page.click("#start", { timeout: 60000 });
  await page.waitForFunction(() => window.frameInputs);
  await page.evaluate(() => {
    stick.axes = [0.03, -0.55, 0.55, -0.55, 3.28, 0];
  });
  await page.waitForFunction(
    () =>
      frameInputs.ArrowDown > 0.49 &&
      frameInputs.KeyE > 0.49 &&
      frameInputs.KeyW > 0.49,
  );
  assert.ok(
    await page.evaluate(
      () =>
        !frameInputs.ArrowRight &&
        frameInputs.KeyW < 0.51 &&
        velocity.length() < 8,
    ),
  );
  await page.evaluate(() => {
    stick.axes = [0, 0, 0, 0, -5 / 7, 1];
    stick.buttons[10].value = 1;
  });
  await page.waitForFunction(
    () =>
      frameInputs.Space &&
      frameInputs.KeyD &&
      frameInputs.KeyB &&
      document.querySelector("#minimap").hidden,
  );
  await page.waitForTimeout(150);
  assert.equal(await page.isVisible("#minimap"), false);
  await page.evaluate(() => {
    stick.axes.fill(0);
    stick.buttons[1].value = 1;
  });
  await page.waitForFunction(() =>
    document.querySelector("#gun").textContent.includes("Heavy"),
  );
  await page.evaluate(() => {
    window.pads = [];
  });
  await page.waitForFunction(
    () => !frameInputs.secondary && !frameInputs.KeyB && !frameInputs.Space,
  );
  for (const [key, action] of Object.entries({
    a: "KeyW",
    z: "KeyS",
    Control: "KeyF",
    s: "KeyB",
    Space: "secondary",
    j: "KeyE",
    Numpad4: "KeyA",
  })) {
    await page.keyboard.down(key);
    await page.waitForFunction((k) => frameInputs[k] === 1, action);
    await page.keyboard.up(key);
  }
  await page.evaluate(() => {
    stick.buttons[1].value = 0;
    stick.buttons[0].value = 1;
    window.pads = [
      stick,
      { ...stick, index: 1, id: "Throttle", axes: [0, 0, 0, 1], buttons: [] },
    ];
  });
  await page.waitForFunction(() => frameInputs.KeyF && frameInputs.KeyS);
  assert.deepEqual(errors, []);
  console.log(
    "Axis tuning, throttle, POV, split axis, buttons, toggle edges, hotplug, keyboard and multi-device passed",
  );
} finally {
  await browser.close();
}

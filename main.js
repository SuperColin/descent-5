import { controls } from "./controls.js";
import {
  createIcons,
  ChevronsRight,
  CornerDownLeft,
  Settings,
  Gamepad2,
  FileText,
  Maximize,
  ArrowLeft,
  Volume2,
  VolumeX,
} from "lucide";
import { createGame } from "./game.js";
const $ = (id) => document.getElementById(id);
const menu = document.querySelector("main");
const inputs = controls($, toggle);
const settings = [
  "quality",
  "limit",
  "fps",
  "sense",
  "invert",
  "route",
  "chase",
  "shake",
  "bloom",
  "volume",
];
const prefs = JSON.parse(localStorage.d5 || "{}");
for (const key of settings) {
  const input = $(key),
    attr = input.type === "checkbox" ? "checked" : "value";
  input[attr] = prefs[key] ?? input[attr];
  input.oninput = () => {
    prefs[key] = input[attr];
    localStorage.d5 = JSON.stringify(prefs);
    if (key === "volume") ambience.volume = prefs.mute ? 0 : +input.value;
  };
}
// The share link is a session override. Keep the player's saved preset.
if (new URLSearchParams(location.search).get("quality") === "lite") {
  $("quality").value = "lite";
  $("fps").checked = true;
}
function syncGlow() {
  $("bloom").disabled = $("quality").value === "lite";
  $("bloom").closest("label").hidden = $("bloom").disabled;
}
$("quality").addEventListener("input", syncGlow);
syncGlow();
const ambience = new Audio("./amb.mp3");
ambience.loop = true;
const sounds = { gun: new Audio("./gun.mp3"), boom: new Audio("./boom.mp3") };
function save() {
  localStorage.d5 = JSON.stringify(prefs);
  ambience.volume = prefs.mute ? 0 : +$("volume").value;
  $("sound").innerHTML =
    '<i data-lucide="' + (prefs.mute ? "volume-x" : "volume-2") + '"></i>';
  createIcons({
    icons: {
      ChevronsRight,
      CornerDownLeft,
      Settings,
      Gamepad2,
      FileText,
      Maximize,
      ArrowLeft,
      Volume2,
      VolumeX,
    },
  });
}
save();
function play(name, gain = 1) {
  if (!ambience.volume) return;
  let a = sounds[name].cloneNode();
  a.volume = ambience.volume * gain;
  a.play().catch(() => {});
}
$("sound").onclick = () => {
  prefs.mute = !prefs.mute;
  save();
  if (!prefs.mute) ambience.play();
};
$("fullscreen").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
function page(id) {
  inputs.show(id === "controls" ? "keyboard" : null);
  menu.classList.toggle("sub", !!id);
  $("menu").hidden = !!id;
  $("panel").hidden = !id;
  document.querySelectorAll("article").forEach((a) => (a.hidden = a.id !== id));
}
$("back").onclick = () => page();
document
  .querySelectorAll("[data-page]")
  .forEach((b) => (b.onclick = () => page(b.dataset.page)));
let combat = true,
  game,
  finished = false,
  running = false;
function pause(result) {
  running = false;
  inputs.reset();
  menu.hidden = false;
  $("hud").hidden = true;
  document.exitPointerLock?.();
  ambience.pause();
  finished = !!result;
  $("status").textContent =
    result || (combat ? "Mission paused" : "Free flight paused");
  $("start").querySelector("span").textContent = result
    ? "Fly again"
    : "Resume";
}
$("practice").onclick = () => {
  combat = false;
  page();
  $("start").click();
};
$("start").onclick = () => {
  if (finished) {
    location.reload();
    return;
  }
  game ??= createGame($, play, pause, combat);
  $("practice").hidden = true;
  running = true;
  startFrames();
  menu.hidden = true;
  $("hud").hidden = false;
  ambience.play().catch(() => {});
  document.body.requestPointerLock?.()?.catch(() => {});
};
document.onpointerlockchange = () => {
  if (!document.pointerLockElement && running) pause();
};
window.onblur = () => {
  if (running) pause();
};
window.onkeydown = (e) => {
  if (e.repeat) return;
  if (!running && inputs.bind(e.code)) {
    e.preventDefault();
    return;
  }
  if (!running) {
    if (e.code === "Escape") page();
    if (
      e.code === "Enter" &&
      $("panel").hidden &&
      document.activeElement.tagName !== "BUTTON"
    )
      $("start").click();
    return;
  }
  e.preventDefault();
  if (e.code === "Escape") return pause();
  inputs.input(e.code, true);
};
function toggle(code) {
  if (code === "KeyP") return pause();
  if (code === "KeyM") {
    $("minimap").hidden = !$("minimap").hidden;
    return;
  }
  const input = $(code === "KeyG" ? "route" : code === "F3" ? "fps" : "chase");
  input.checked = !input.checked;
  input.oninput();
}
window.onkeyup = (e) => inputs.input(e.code, false);
window.onmousedown = (e) => {
  const code = "Mouse" + e.button;
  if (running) {
    e.preventDefault();
    inputs.input(code, true);
  } else if (e.button === 0 && e.target.closest("button,select,input"))
    inputs.cancelKeyboard();
  else if (inputs.bind(code)) e.preventDefault();
};
window.oncontextmenu = (e) => {
  if (running || (!$("controls").hidden && !$("panel").hidden))
    e.preventDefault();
};
window.onmouseup = (e) => inputs.input("Mouse" + e.button, false);
window.onmousemove = (e) => {
  if (running) game.turn(e.movementX, e.movementY);
};
// Run only while flying. Use a deadline rather than rounding a frame
// interval to a whole number of display refreshes (e.g. 60 on 144 Hz).
let last,
  deadline,
  windowStart,
  frames,
  scheduled = false;
function schedule() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(frame);
}
function startFrames() {
  const limit = Number($("limit").value);
  $("syncMode").textContent = limit ? limit + " cap" : "V-Sync";
  $("rate").textContent = "— FPS";
  $("frameTime").textContent = "— ms";
  $("metrics").hidden = !$("fps").checked;
  last = deadline = windowStart = performance.now();
  frames = 0;
  schedule();
}
function frame(now) {
  scheduled = false;
  if (!running) return;
  const limit = Number($("limit").value);
  if (limit && now < deadline - 0.75) {
    schedule();
    return;
  }
  if (limit) deadline = Math.max(deadline + 1000 / limit, now + 0.1);
  const dt = Math.max(0, (now - last) / 1000);
  last = now;
  const keys = inputs.poll();
  if (!running) return;
  // At 10–20 FPS keep simulation steps collision-safe and present only once.
  game.tick(Math.min(0.1, dt), keys);
  const stats = $("metrics");
  if (stats.hidden === $("fps").checked) stats.hidden = !$("fps").checked;
  frames++;
  if (now - windowStart >= 500) {
    if (!stats.hidden) {
      const ms = (now - windowStart) / frames;
      $("rate").textContent = Math.round(1000 / ms) + " FPS";
      $("frameTime").textContent = ms.toFixed(1) + " ms";
    }
    frames = 0;
    windowStart = now;
  }
  if (running) schedule();
}

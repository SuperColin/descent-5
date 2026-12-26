// Both keyboard presets and all devices feed the same ship-local actions.
const actions = {
  ArrowUp: "Pitch up",
  ArrowDown: "Pitch down",
  ArrowLeft: "Yaw left",
  ArrowRight: "Yaw right",
  KeyQ: "Bank left",
  KeyE: "Bank right",
  KeyW: "Thrust forward",
  KeyS: "Reverse",
  KeyA: "Slide left",
  KeyD: "Slide right",
  Space: "Slide up",
  ShiftLeft: "Slide down",
  KeyB: "Afterburner",
  KeyF: "Primary fire",
  secondary: "Secondary fire",
  KeyV: "Cockpit / chase",
  KeyC: "Inspect (hold)",
  KeyM: "Map",
  KeyG: "Guidance",
  F3: "FPS",
  KeyP: "Pause",
};
const pairs = {
  pitch: ["ArrowUp", "ArrowDown"],
  yaw: ["ArrowLeft", "ArrowRight"],
  bank: ["KeyQ", "KeyE"],
  thrust: ["KeyW", "KeyS"],
  horizontal: ["KeyA", "KeyD"],
  vertical: ["Space", "ShiftLeft"],
};
const modes = {
  off: "Unassigned",
  pitch: "Pitch",
  yaw: "Yaw / heading",
  bank: "Bank / roll",
  thrust: "Thrust / reverse",
  horizontal: "Slide left / right",
  vertical: "Slide up / down",
  split: "Separate directions",
  hat: "POV hat (8-way)",
};
const choices = { "": "Unassigned", ...actions };
const toggles = new Set(["KeyV", "KeyM", "KeyG", "F3", "KeyP"]);
const classic = Object.fromEntries(Object.keys(actions).map((k) => [k, [k]]));
classic.secondary = ["KeyR", "Mouse2"];
classic.KeyF.push("Mouse0");
classic.KeyB.push("ControlLeft");
const flight = {
  ...structuredClone(classic),
  KeyW: ["KeyA"],
  KeyS: ["KeyZ"],
  KeyA: ["Numpad4"],
  KeyD: ["Numpad6"],
  Space: ["Numpad8"],
  ShiftLeft: ["Numpad2"],
  KeyB: ["KeyS"],
  KeyF: ["ControlLeft", "Mouse0"],
  secondary: ["Space", "Mouse2"],
};
const presets = { classic, flight };
const directions = ["Space", "KeyD", "ShiftLeft", "KeyA"];
function defaults(pad, standard = pad.mapping === "standard") {
  const axes = standard
    ? ["horizontal", "thrust", "yaw", "pitch"]
    : ["yaw", "pitch", "bank", "thrust"];
  const buttons = standard
    ? [
        "KeyB",
        "KeyC",
        "KeyV",
        "KeyG",
        "KeyQ",
        "KeyE",
        "secondary",
        "KeyF",
        "KeyM",
        "KeyP",
        "",
        "",
        "Space",
        "ShiftLeft",
        "KeyA",
        "KeyD",
      ]
    : [
        "KeyF",
        "secondary",
        "KeyB",
        "KeyV",
        "KeyQ",
        "KeyE",
        "KeyM",
        "KeyG",
        "KeyC",
        "KeyP",
        "",
        "",
        "Space",
        "ShiftLeft",
        "KeyA",
        "KeyD",
      ];
  return {
    enabled: true,
    axes: pad.axes.map((value, i) => ({
      mode: axes[i] ?? (Math.abs(value) > 1 ? "hat" : "off"),
      invert: false,
      dead: 0.1,
      gain: 1,
      center: 0,
      split: ["", ""],
      hat: [...directions],
    })),
    buttons: pad.buttons.map((_, i) => buttons[i] ?? ""),
  };
}
const clamp = (x) => Math.min(1, Math.max(-1, x));
function add(out, action, value) {
  if (action && value > 0) out[action] = Math.max(out[action] || 0, value);
}
export function readPad(pad, profile, out) {
  if (!profile.enabled) return;
  for (let i = 0; i < pad.buttons.length; i++) {
    const b = pad.buttons[i];
    if (b.pressed || b.value > 0.12) add(out, profile.buttons[i], b.value || 1);
  }
  for (let i = 0; i < pad.axes.length; i++) {
    const a = profile.axes[i],
      raw = pad.axes[i];
    if (a.mode === "off" || Math.abs(raw) > 1) continue;
    if (a.mode === "hat") {
      // Common HID hats encode N, NE, E ... NW as eight stops, rest outside [-1,1].
      const n = (raw + 1) * 3.5,
        stop = Math.round(n);
      if (Math.abs(n - stop) > 0.16) continue;
      add(out, a.hat[stop >> 1], 1);
      if (stop % 2) add(out, a.hat[((stop >> 1) + 1) % 4], 1);
      continue;
    }
    const centered =
      (raw - a.center) / (1 - Math.sign(raw - a.center) * a.center);
    const magnitude = clamp(
      ((Math.abs(centered) - a.dead) * a.gain) / (1 - a.dead),
    );
    if (magnitude <= 0) continue;
    const pair = a.mode === "split" ? a.split : pairs[a.mode];
    add(out, pair[Number(centered > 0 !== a.invert)], magnitude);
  }
}

// Return assignments in physical order, independent of the invert checkbox.
function physicalSides(axis) {
  const sides =
    axis.mode === "split" ? axis.split : (pairs[axis.mode] ?? ["", ""]);
  return axis.invert ? [sides[1], sides[0]] : [...sides];
}
function setSides(axis, sides) {
  axis.mode = sides.some(Boolean) ? "split" : "off";
  axis.split = sides;
  axis.invert = false;
}
function assignments(profile) {
  const names = {};
  function addName(action, name) {
    if (action) (names[action] ??= []).push(name);
  }
  profile.axes.forEach((a, i) => {
    const hat = a.mode === "hat";
    (hat ? a.hat : physicalSides(a)).forEach((action, j) => {
      addName(
        action,
        hat
          ? "Hat " + (i + 1) + " " + ["↑", "→", "↓", "←"][j]
          : "Axis " + (i + 1) + (j ? " +" : " −"),
      );
    });
  });
  profile.buttons.forEach((action, i) => addName(action, "Button " + (i + 1)));
  return names;
}
function assign(profile, action, source) {
  const mode =
    source?.kind === "axis" &&
    Object.keys(pairs).find((m) => pairs[m].includes(action));
  // Remove the old binding on this device. Keep alternative buttons when
  // learning a continuous axis (e.g. roll on twist and shoulder buttons).
  const remove = (x) => (x === action ? "" : x);
  if (!mode) profile.buttons = profile.buttons.map(remove);
  for (const a of profile.axes) {
    if (a.mode === "hat") {
      if (!mode) a.hat = a.hat.map(remove);
      continue;
    }
    const sides = physicalSides(a);
    const replaced = mode ? pairs[mode] : [action];
    if (sides.some((x) => replaced.includes(x)))
      setSides(
        a,
        sides.map((x) => (replaced.includes(x) ? "" : x)),
      );
  }
  if (!source) return;
  const { kind, index, side } = source;
  if (kind === "button") {
    profile.buttons[index] = action;
    return;
  }
  const axis = profile.axes[index];
  if (kind === "hat") {
    axis.hat[side] = action;
  } else if (mode) {
    axis.mode = mode;
    axis.invert = pairs[mode][side] !== action;
  } else {
    const sides = physicalSides(axis);
    sides[side] = action;
    setSides(axis, sides);
  }
}

// Snapshot each control when listening starts. Ignore held buttons, small
// stick drift and the return of a displaced spring-loaded stick to neutral.
function listen(pad, profile) {
  const held = pad.buttons.map((b) => b.pressed || b.value > 0.3);
  const start = [...pad.axes];
  return (current) => {
    for (let i = 0; i < current.buttons.length; i++) {
      const b = current.buttons[i];
      if (!b.pressed && b.value < 0.2) held[i] = false;
      else if (!held[i] && (b.pressed || b.value > 0.55))
        return { kind: "button", index: i };
    }
    let best,
      largest = 0.34;
    for (let i = 0; i < current.axes.length; i++) {
      const a = profile.axes[i],
        raw = current.axes[i];
      if (a.mode === "hat") {
        if (raw === start[i]) continue;
        const stop = (raw + 1) * 1.75,
          side = Math.round(stop);
        if (Math.abs(raw) <= 1 && Math.abs(stop - side) < 0.08)
          return { kind: "hat", index: i, side };
        start[i] = raw;
        continue;
      }
      if (Math.abs(raw) > 1) continue;
      const delta = raw - start[i];
      if (
        a.mode !== "thrust" &&
        (Math.abs(raw - a.center) < 0.14 || (raw - a.center) * delta < 0)
      ) {
        start[i] = raw;
        continue;
      }
      if (Math.abs(delta) > largest) {
        largest = Math.abs(delta);
        best = { kind: "axis", index: i, side: Number(delta > 0) };
      }
    }
    return best;
  };
}

export function controls($, toggle) {
  const saved = JSON.parse(localStorage.getItem("d5.controls") || "{}");
  saved.devices ??= {};
  saved.layout ??= "classic";
  saved.keys ??= structuredClone(presets);
  const save = () => localStorage.setItem("d5.controls", JSON.stringify(saved));
  const held = new Set(),
    taps = new Set(),
    result = {},
    previous = new Set();
  let capture,
    selected,
    signature,
    timer,
    meters = [],
    devices = [],
    keymap;
  const pads = () => {
    try {
      return navigator.getGamepads?.() ?? [];
    } catch {
      return [];
    }
  };
  function scan() {
    const connected = pads();
    let slot = 0;
    for (const pad of connected) {
      if (!pad?.connected) continue;
      if (
        devices[slot]?.pad.index === pad.index &&
        devices[slot].pad.id === pad.id &&
        devices[slot].profile.axes.length === pad.axes.length &&
        devices[slot].profile.buttons.length === pad.buttons.length
      ) {
        devices[slot++].pad = pad;
        continue;
      }
      let duplicate = 0;
      for (let i = 0; i < slot; i++)
        if (devices[i].pad.id === pad.id) duplicate++;
      const id = JSON.stringify([
        pad.id,
        pad.axes.length,
        pad.buttons.length,
        duplicate,
      ]);
      const profile = (saved.devices[id] ??= defaults(pad));
      devices[slot++] = { id, pad, profile };
    }
    devices.length = slot;
  }
  function reset() {
    held.clear();
    taps.clear();
    previous.clear();
  }
  function input(code, down) {
    if (!down) {
      held.delete(code);
      return;
    }
    if (held.has(code)) return;
    held.add(code);
    const action = keymap[code];
    if (toggles.has(action)) toggle(action);
    else if (action === "KeyF" || action === "secondary") taps.add(action);
  }
  function poll() {
    for (const k in result) result[k] = 0;
    scan();
    for (const d of devices) readPad(d.pad, d.profile, result);
    for (const action of toggles) {
      if (result[action] > 0.5) {
        if (!previous.has(action)) toggle(action);
        previous.add(action);
      } else previous.delete(action);
    }
    for (const code of held) add(result, keymap[code], 1);
    for (const k of taps) add(result, k, 1);
    taps.clear();
    return result;
  }

  function el(parent, tag, text, cls) {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    parent.append(e);
    return e;
  }
  function select(parent, items, current, change, label) {
    const s = el(parent, "select");
    s.setAttribute("aria-label", label);
    for (const [value, name] of Object.entries(items))
      s.add(new Option(name, value));
    s.value = current;
    s.onchange = () => {
      change(s.value);
      save();
    };
    return s;
  }
  function button(parent, text, fn) {
    const b = el(parent, "button", text);
    b.onclick = fn;
    return b;
  }
  function keyboard() {
    capture = null;
    const box = $("keys");
    box.replaceChildren();
    const map = saved.keys[saved.layout];
    $("chaseShortcut").hidden = !map.KeyV.includes("KeyV");
    $("fpsShortcut").hidden = !map.F3.includes("F3");
    keymap = Object.create(null);
    for (const [action, label] of Object.entries(actions)) {
      const row = el(box, "div");
      el(row, "span", label);
      for (let i = 0; i < 2; i++) {
        const code = map[action][i];
        if (code) keymap[code] = action;
        const name = code
          ?.replace(/^Key/, "")
          .replace(/^Arrow/, "")
          .replace("Control", "Ctrl ")
          .replace("ShiftLeft", "Left Shift")
          .replace("Mouse0", "Left click")
          .replace("Mouse2", "Right click");
        const b = button(row, name || "—", () => {
          if (capture) capture.button.textContent = capture.old;
          capture = { button: b, old: b.textContent, action, i };
          b.textContent = "Press input";
        });
        b.setAttribute("aria-label", label + " binding " + (i + 1));
      }
    }
  }
  function bind(code) {
    if (listening) {
      if (code === "Escape") listening.finish();
      else if (code === "Backspace" || code === "Delete")
        listening.finish(null);
      return !code.startsWith("Mouse");
    }
    if (!capture) return false;
    const { action, i } = capture;
    if (code !== "Escape") {
      const map = saved.keys[saved.layout];
      for (const inputs of Object.values(map))
        for (let j = 0; j < inputs.length; j++)
          if (inputs[j] === code) inputs[j] = "";
      map[action][i] = ["Backspace", "Delete"].includes(code) ? "" : code;
      save();
    }
    keyboard();
    return true;
  }
  $("layout").value = saved.layout;
  $("layout").onchange = (e) => {
    saved.layout = e.target.value;
    keyboard();
    save();
  };
  $("resetKeys").onclick = () => {
    saved.keys[saved.layout] = structuredClone(presets[saved.layout]);
    keyboard();
    save();
  };
  keyboard();
  let listening,
    advanced = false,
    undo;
  function renderActions(box, d, bar) {
    el(
      box,
      "p",
      "Click a function, then move the stick in that direction or press a button. A flight axis sets both directions. Esc cancels. Delete clears.",
    );
    const list = el(box, "div", undefined, "functions");
    const rows = {};
    function update(changed) {
      const names = assignments(d.profile);
      for (const [action, row] of Object.entries(rows)) {
        const active = listening?.action === action;
        row.classList.toggle("listening", active);
        row.classList.toggle("assigned", action === changed);
        row.lastChild.textContent = active
          ? "Listening…  ·  Cancel"
          : (names[action]?.join(" / ") ?? "Unassigned");
        row.setAttribute("aria-pressed", active);
      }
    }
    function finish(source) {
      const { action } = listening;
      listening = null;
      if (source !== undefined) {
        undo = { id: d.id, profile: structuredClone(d.profile) };
        assign(d.profile, action, source);
        save();
        revert.disabled = false;
      }
      update(source !== undefined ? action : null);
    }
    const revert = button(bar, "Undo", () => {
      Object.assign(d.profile, undo.profile, { enabled: d.profile.enabled });
      undo = null;
      listening = null;
      revert.disabled = true;
      save();
      update();
    });
    revert.disabled = undo?.id !== d.id;
    revert.title = "Undo last binding";
    for (const [action, label] of Object.entries(actions)) {
      const row = button(list, "", () => {
        if (listening?.action === action) {
          finish();
          return;
        }
        listening = { action, detect: listen(d.pad, d.profile), finish };
        update();
      });
      rows[action] = row;
      row.dataset.action = action;
      el(row, "span", label);
      el(row, "span");
    }
    update();
    meters.push(() => {
      if (!listening) return;
      const source = listening.detect(d.pad);
      if (source) finish(source);
    });
  }
  function renderDevices() {
    listening = null;
    const box = $("devices");
    box.replaceChildren();
    meters = [];
    if (!devices.length) {
      el(
        box,
        "p",
        navigator.getGamepads
          ? "Connect a joystick or gamepad, then press a button while this window is active."
          : "Controller access is unavailable in this browser.",
      );
      return;
    }
    const d = devices.find((x) => x.id === selected) ?? devices[0];
    selected = d.id;
    const { pad, profile } = d;
    select(
      box,
      Object.fromEntries(
        devices.map((x, i) => [x.id, i + 1 + " · " + x.pad.id]),
      ),
      d.id,
      (id) => {
        selected = id;
        renderDevices();
      },
      "Edit controller",
    ).className = "device";
    const bar = el(box, "div", undefined, "bar");
    const label = el(bar, "label", "Enabled");
    const check = el(label, "input");
    check.type = "checkbox";
    check.checked = profile.enabled;
    check.onchange = () => {
      profile.enabled = check.checked;
      save();
    };
    button(bar, advanced ? "Assign functions" : "Advanced setup", () => {
      undo = null;
      advanced = !advanced;
      renderDevices();
    });
    if (!advanced) {
      renderActions(box, d, bar);
      return;
    }
    button(bar, "Reset stick", () => restore(false));
    button(bar, "Reset pad", () => restore(true));
    function restore(standard) {
      undo = null;
      Object.assign(profile, defaults(d.pad, standard));
      save();
      renderDevices();
    }
    el(
      box,
      "p",
      "Move an axis or press a button to identify it. Expand an axis to tune it. All enabled devices work together.",
    );
    const lastInput = button(box, "Waiting for input", () => {});
    lastInput.className = "lastInput";
    lastInput.disabled = true;
    function identify(name, row) {
      lastInput.textContent = "Locate  /  " + name + "  ↓";
      lastInput.disabled = false;
      lastInput.onclick = () => {
        row.scrollIntoView({ block: "center" });
        row.querySelector("select").focus({ preventScroll: true });
      };
    }
    el(box, "h3", "Axes");
    profile.axes.forEach((a, i) => {
      const row = el(box, "div", undefined, "axis");
      const line = el(row, "div", undefined, "binding");
      const name = "Axis " + (i + 1);
      const open = button(line, "▸ " + name, () => {
        details.hidden = !details.hidden;
        open.textContent = (details.hidden ? "▸ " : "▾ ") + name;
      });
      const value = el(line, "output");
      let baseline = d.pad.axes[i];
      meters.push(() => {
        const raw = d.pad.axes[i];
        if (Math.abs(raw - baseline) > 0.16) {
          baseline = raw;
          identify(name, row);
        }
        if (value.textContent !== raw.toFixed(2))
          value.textContent = raw.toFixed(2);
        row.classList.toggle(
          "live",
          Math.abs(raw - a.center) > 0.12 && Math.abs(raw) <= 1,
        );
      });
      select(
        line,
        modes,
        a.mode,
        (m) => {
          a.mode = m;
          options();
          if (m === "hat" || m === "split") {
            if (details.hidden) open.click();
          }
        },
        name + " mode",
      );
      const details = el(row, "div", undefined, "tuning");
      details.hidden = true;
      function options() {
        details.replaceChildren();
        if (a.mode === "hat" || a.mode === "split") {
          const labels =
            a.mode === "hat"
              ? ["Up", "Right", "Down", "Left"]
              : ["Negative", "Positive"];
          labels.forEach((text, j) => {
            const l = el(details, "label", text);
            select(
              l,
              choices,
              a[a.mode][j],
              (v) => (a[a.mode][j] = v),
              name + " " + text,
            );
          });
          if (a.mode === "hat") return;
        }
        const inv = el(el(details, "label", "Invert"), "input");
        inv.type = "checkbox";
        inv.checked = a.invert;
        inv.onchange = () => {
          a.invert = inv.checked;
          save();
        };
        for (const [key, title, min, max] of [
          ["dead", "Dead zone", 0, 0.5],
          ["gain", "Sensitivity", 0.2, 2],
        ]) {
          const l = el(details, "label", title);
          const r = el(l, "input");
          r.type = "range";
          r.min = min;
          r.max = max;
          r.step = 0.01;
          r.value = a[key];
          const n = el(l, "output", Math.round(a[key] * 100) + "%");
          r.oninput = () => {
            a[key] = r.valueAsNumber;
            n.textContent = Math.round(a[key] * 100) + "%";
            save();
          };
        }
        const bar = el(details, "div", undefined, "bar");
        const center = el(bar, "output", "Center " + a.center.toFixed(2));
        function calibrate(x) {
          a.center = Math.max(-0.95, Math.min(0.95, x));
          center.textContent = "Center " + a.center.toFixed(2);
          save();
        }
        button(bar, "Set center", () => calibrate(d.pad.axes[i]));
        button(bar, "Zero", () => calibrate(0));
      }
      options();
    });
    el(box, "h3", "Buttons");
    profile.buttons.forEach((action, i) => {
      const row = el(box, "div", undefined, "binding");
      const name = "Button " + (i + 1);
      el(row, "span", name);
      const value = el(row, "output");
      let down = false;
      meters.push(() => {
        const b = d.pad.buttons[i];
        if (!down && (b.pressed || b.value > 0.12)) identify(name, row);
        down = b.pressed || b.value > 0.12;
        if (value.textContent !== b.value.toFixed(2))
          value.textContent = b.value.toFixed(2);
        row.classList.toggle("live", down);
      });
      select(row, choices, action, (v) => (profile.buttons[i] = v), name);
    });
  }
  function refresh() {
    scan();
    const next = JSON.stringify(devices.map((d) => [d.pad.index, d.id]));
    if (next !== signature) {
      signature = next;
      renderDevices();
    }
    for (const update of meters) update();
  }
  function show(tab) {
    listening = null;
    clearInterval(timer);
    if (capture) keyboard();
    $("keyboard").hidden = tab !== "keyboard";
    $("devices").hidden = tab !== "devices";
    for (const b of document.querySelectorAll("[data-input]"))
      b.setAttribute("aria-pressed", b.dataset.input === tab);
    if (tab === "devices") {
      advanced = false;
      signature = null;
      refresh();
      timer = setInterval(refresh, 32);
    }
    $("panel").scrollTop = 0;
  }
  for (const b of document.querySelectorAll("[data-input]"))
    b.onclick = () => show(b.dataset.input);
  return {
    reset,
    input,
    poll,
    show,
    bind,
    cancelKeyboard: () => {
      if (capture) keyboard();
    },
  };
}

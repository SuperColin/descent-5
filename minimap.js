// World north is -Z. A fixed compass keeps the plan readable even during a roll.
const names = [
  "Dock 05",
  "Refinery",
  "Mine",
  "Deep Bore",
  "Pumps",
  "Detention",
  "Lab",
  "Defense",
  "Crater",
  "Orbital",
  "Freight",
  "Coolant",
  "Survey",
  "Scrap",
];
const cyan = "#80efff",
  orange = "#ff894e";
const deck = (y) => Math.round(y / 64) + 2;
export function createMap(canvas, rooms, visited) {
  let ctx = canvas.getContext("2d");
  const links = rooms.flatMap((r) => r.links.filter((l) => l.a === r.id));
  canvas.width = 600;
  canvas.height = 446;
  ctx.scale(2, 2);
  function text(s, x, y, color, size = 14, align = "center") {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.font = "700 " + size + "px Rajdhani,sans-serif";
    ctx.fillText(s, x, y);
  }
  function line(x, y, u, w, color, width) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, w);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function polygon(points, fill, border) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  const layer = document.createElement("canvas");
  layer.width = canvas.width;
  layer.height = canvas.height;
  const base = layer.getContext("2d");
  base.scale(2, 2);
  const screen = ctx;
  let previous, point, level, lastVisit, version, lastX, lastY, lastAngle;
  function rebuild(area) {
    ctx = base;
    const floor = rooms.filter((r) => deck(r.p.y) === level);
    const zs = floor.map((r) => r.p.z),
      xs = floor.map((r) => r.p.x);
    const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
    const cz = (Math.max(...zs) + Math.min(...zs)) / 2;
    point = (p) => [150 + (p.x - cx) * 1.4, 116 + (p.z - cz) * 1.26];
    ctx.clearRect(0, 0, 300, 223);
    for (let x = 10; x <= 290; x += 14)
      for (let y = 40; y <= 191; y += 14) {
        ctx.fillStyle = "#84d1f92c";
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    text("DECK  0" + level, 14, 17, cyan, 17, "left");
    const shaft = area.dir?.y;
    const note = shaft
      ? "SHAFT  " + deck(rooms[area.a].p.y) + " / " + deck(rooms[area.b].p.y)
      : "N  ↑";
    text(note, 286, 17, "#d4e5ed", 15, "right");
    line(12, 32, 288, 32, "#7ed4ea55", 1);
    for (const l of links) {
      if (l.dir.y || deck(l.mid.y) !== level) continue;
      const [x, y] = point(rooms[l.a].p),
        [u, w] = point(rooms[l.b].p);
      line(x, y, u, w, "#517382", 11);
      line(x, y, u, w, l === area ? "#3189a1" : "#162f3b", 8);
      if (l.gate?.hp > 0) {
        const a = (x + u) / 2,
          b = (y + w) / 2;
        const dx = l.dir.z * 7,
          dy = l.dir.x * 7;
        line(a - dx, b - dy, a + dx, b + dy, orange, 3);
      }
    }
    for (const r of floor) {
      const [x, y] = point(r.p),
        active = area === r,
        seen = visited.has(r.id);
      polygon(
        [
          [x - 24, y - 22],
          [x + 17, y - 22],
          [x + 24, y - 15],
          [x + 24, y + 22],
          [x - 17, y + 22],
          [x - 24, y + 15],
        ],
        active ? "#114c5c" : seen ? "#1a3947" : "#13212b",
        active ? cyan : seen ? "#53aabc" : "#678391",
      );
      text(
        names[r.id].toUpperCase(),
        x,
        y + (r.p.z < cz ? -32 : 32),
        active ? cyan : "#e0eaf0",
        13,
      );
      for (const l of r.links) {
        if (!l.dir.y) continue;
        const up = (l.a === r.id ? 1 : -1) * l.dir.y;
        const px = x + up * 31,
          py = y - 11;
        const color = l.gate?.hp > 0 ? orange : cyan;
        line(px, py - 6, px, py + 6, color, 2);
        for (let s of [-1, 1])
          line(px, py - up * 6, px + s * 4, py - up, color, 2);
      }
    }
    line(12, 197, 288, 197, "#7ed4ea55", 1);
    text("↑ ↓  SHAFT", 14, 210, cyan, 13, "left");
    text("┃  BLOCKED", 285, 210, orange, 13, "right");
    ctx = screen;
    canvas.dataset.deck = level;
  }
  return (pos, dir, area, revision) => {
    const dirty =
      previous !== area ||
      level !== deck(pos.y) ||
      version !== revision ||
      lastVisit !== visited.size;
    if (dirty) {
      previous = area;
      level = deck(pos.y);
      version = revision;
      lastVisit = visited.size;
      rebuild(area);
    }
    const [x, y] = point(pos);
    const angle =
      Math.abs(dir.y) > 0.94 ? Math.sign(dir.y) * 5 : Math.atan2(dir.x, -dir.z);
    if (
      !dirty &&
      Math.abs(lastX - x) < 0.15 &&
      Math.abs(lastY - y) < 0.15 &&
      Math.abs(lastAngle - angle) < 0.006
    )
      return;
    lastX = x;
    lastY = y;
    lastAngle = angle;
    ctx.clearRect(0, 0, 300, 223);
    ctx.drawImage(layer, 0, 0, 300, 223);
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = "#001318";
    ctx.shadowBlur = 4;
    if (Math.abs(dir.y) > 0.94) {
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fillStyle = cyan;
      ctx.fill();
      text(dir.y > 0 ? "↑" : "↓", 0, 0, "#061b22", 16);
    } else {
      ctx.rotate(Math.atan2(dir.x, -dir.z));
      polygon(
        [
          [0, -12],
          [8, 9],
          [0, 5],
          [-8, 9],
        ],
        "#ffffff",
        "#06252f",
      );
    }
    ctx.restore();
  };
}

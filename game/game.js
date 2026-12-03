"use strict";
/* NEON DUNES GP — a tiny top-down circuit racer.
   Pure canvas, no network, no assets. Keyboard: arrows / WASD, R restart.
   Mouse: click START / RACE AGAIN buttons. */
const W = 960, H = 600;
const cv = document.getElementById("game");
const ctx = cv.getContext("2d");

/* ---- track: closed Catmull-Rom loop through control points ---- */
const CTRL = [
  [180, 300], [260, 150], [480, 110], [700, 140], [800, 260],
  [760, 420], [560, 500], [330, 490], [190, 420]
];
const ROAD = 92; // road width px
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
  ];
}
const LINE = [];
for (let i = 0; i < CTRL.length; i++) {
  const p0 = CTRL[(i + CTRL.length - 1) % CTRL.length], p1 = CTRL[i];
  const p2 = CTRL[(i + 1) % CTRL.length], p3 = CTRL[(i + 2) % CTRL.length];
  for (let s = 0; s < 24; s++) LINE.push(catmull(p0, p1, p2, p3, s / 24));
}
const N = LINE.length;
function nearestIdx(x, y, hint) {
  let best = -1, bd = 1e18;
  for (let k = -30; k <= 30; k++) {
    const i = (hint + k + N) % N;
    const dx = LINE[i][0] - x, dy = LINE[i][1] - y, d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  if (bd > 200 * 200) { // far away: full scan
    for (let i = 0; i < N; i++) {
      const dx = LINE[i][0] - x, dy = LINE[i][1] - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
  }
  return [best, Math.sqrt(bd)];
}
function trackAngle(i) {
  const a = LINE[(i + 3) % N], b = LINE[(i - 3 + N) % N];
  return Math.atan2(a[1] - b[1], a[0] - b[0]);
}

/* ---- cars ---- */
const LAPS = 3;
function makeCar(x, y, ang, color, name, ai) {
  return { x, y, ang, spd: 0, color, name, ai, idx: 0, lap: 1, prog: 0, total: 0, fin: false, finTime: 0, skill: 0.86 + Math.random() * 0.13, wob: Math.random() * 6.28 };
}
let cars, player, state, raceT, countdown, results;
function reset() {
  cars = [];
  const si = 0; // start index on LINE
  const a0 = trackAngle(si);
  const offs = [[0, -26], [0, 26], [-34, -26], [-34, 26]];
  const cols = ["#ffd23f", "#ef476f", "#06d6a0", "#4cc9f0"];
  const names = ["YOU", "VERA", "KOBA", "MIRA"];
  for (let i = 0; i < 4; i++) {
    const back = LINE[(si - (i >= 2 ? 6 : 0) + N) % N];
    const px = back[0] + Math.cos(a0 + Math.PI / 2) * offs[i][1] - Math.cos(a0) * (i >= 2 ? 26 : 0);
    const py = back[1] + Math.sin(a0 + Math.PI / 2) * offs[i][1] - Math.sin(a0) * (i >= 2 ? 26 : 0);
    const c = makeCar(px, py, a0, cols[i], names[i], i !== 0);
    c.idx = si; cars.push(c);
  }
  player = cars[0];
  state = "menu"; raceT = 0; countdown = 0; results = null;
}
reset();

const keys = {};
addEventListener("keydown", e => {
  keys[e.key.toLowerCase()] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(e.key.toLowerCase())) e.preventDefault();
  if (e.key.toLowerCase() === "r" && state !== "menu") startRace();
  if ((e.key === " " || e.key === "Enter") && state === "menu") startRace();
  if ((e.key === " " || e.key === "Enter") && state === "done") startRace();
});
addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; });
cv.addEventListener("click", e => {
  const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * (W / r.width), my = (e.clientY - r.top) * (H / r.height);
  if ((state === "menu" || state === "done") && mx > W / 2 - 110 && mx < W / 2 + 110 && my > H - 130 && my < H - 78) startRace();
});
function startRace() { reset(); state = "count"; countdown = 3.2; }

function stepCar(c, dt) {
  const [idx, dist] = nearestIdx(c.x, c.y, c.idx);
  // progress / lap bookkeeping
  let d = idx - c.idx;
  if (d < -N / 2) d += N; if (d > N / 2) d -= N;
  if (!c.fin) c.total += Math.max(0, d);
  c.idx = idx;
  const newLap = Math.floor(c.total / N) + 1;
  if (newLap > c.lap && !c.fin) {
    c.lap = newLap;
    if (c.lap > LAPS) { c.fin = true; c.finTime = raceT; c.lap = LAPS; }
  }
  const onRoad = dist < ROAD / 2;
  if (c.ai) {
    const look = LINE[(idx + 14) % N];
    const want = Math.atan2(look[1] - c.y, look[0] - c.x);
    let da = want - c.ang;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    c.ang += Math.max(-2.6 * dt, Math.min(2.6 * dt, da * 4 * dt));
    const curve = Math.abs(da);
    const target = (onRoad ? 218 : 90) * c.skill * (curve > 0.5 ? 0.72 : 1);
    c.spd += Math.max(-260 * dt, Math.min(120 * dt, (target - c.spd) * dt * 1.6));
  } else {
    const up = keys["arrowup"] || keys["w"], dn = keys["arrowdown"] || keys["s"];
    const lf = keys["arrowleft"] || keys["a"], rt = keys["arrowright"] || keys["d"];
    const maxF = onRoad ? 252 : 96;
    if (up) c.spd += 165 * dt;
    if (dn) c.spd -= (c.spd > 10 ? 240 : 90) * dt;
    c.spd -= c.spd * (onRoad ? 0.55 : 1.5) * dt;
    if (c.spd > maxF) c.spd = Math.max(maxF, c.spd - 200 * dt);
    if (c.spd < -50) c.spd = -50;
    const steer = (lf ? -1 : 0) + (rt ? 1 : 0);
    if (steer && Math.abs(c.spd) > 4) c.ang += steer * 2.35 * dt * Math.sign(c.spd) * Math.min(1, Math.abs(c.spd) / 90);
  }
  c.x += Math.cos(c.ang) * c.spd * dt;
  c.y += Math.sin(c.ang) * c.spd * dt;
  c.x = Math.max(14, Math.min(W - 14, c.x));
  c.y = Math.max(14, Math.min(H - 14, c.y));
}
function collide(dt) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j];
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 26) {
      const push = (26 - d) / 2, ux = dx / d, uy = dy / d;
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
      const s = (a.spd + b.spd) / 2; a.spd = s * 0.92; b.spd = s * 0.92;
    }
  }
}
function rankCars() {
  return [...cars].sort((a, b) => {
    if (a.fin && b.fin) return a.finTime - b.finTime;
    if (a.fin) return -1; if (b.fin) return 1;
    return b.total - a.total;
  });
}
function position() { return rankCars().indexOf(player) + 1; }

/* ---- drawing ---- */
function drawTrack() {
  ctx.fillStyle = "#2e7d46"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#358a4f";
  for (let i = 0; i < 40; i++) { const x = (i * 173) % W, y = (i * 241) % H; ctx.fillRect(x, y, 26, 10); }
  // kerbs
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.strokeStyle = "#e8e8e8"; ctx.lineWidth = ROAD + 14;
  pathLine(); ctx.stroke();
  ctx.strokeStyle = "#c62f3b"; ctx.lineWidth = ROAD + 14;
  ctx.setLineDash([26, 42]); pathLine(); ctx.stroke(); ctx.setLineDash([]);
  // asphalt
  ctx.strokeStyle = "#3c4148"; ctx.lineWidth = ROAD;
  pathLine(); ctx.stroke();
  ctx.strokeStyle = "#4a5058"; ctx.lineWidth = ROAD - 16;
  pathLine(); ctx.stroke();
  // centre dashes
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3; ctx.setLineDash([18, 22]);
  pathLine(); ctx.stroke(); ctx.setLineDash([]);
  // start/finish chequers
  const s = LINE[0], a = trackAngle(0);
  ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(a);
  for (let r = 0; r < 2; r++) for (let cI = 0; cI < 8; cI++) {
    ctx.fillStyle = (r + cI) % 2 ? "#111" : "#fff";
    ctx.fillRect(-6 + r * 6, -ROAD / 2 + cI * (ROAD / 8), 6, ROAD / 8);
  }
  ctx.restore();
}
function pathLine() {
  ctx.beginPath();
  LINE.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  ctx.closePath();
}
function drawCar(c) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.ang);
  ctx.fillStyle = "rgba(0,0,0,.3)"; rr(-15, -8 + 3, 32, 17, 5); ctx.fill();
  ctx.fillStyle = "#15181d"; rr(-13, -11, 7, 5, 2); ctx.fill(); rr(-13, 6, 7, 5, 2); ctx.fill(); rr(7, -11, 7, 5, 2); ctx.fill(); rr(7, 6, 7, 5, 2); ctx.fill();
  ctx.fillStyle = c.color; rr(-16, -9, 34, 18, 6); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.85)"; rr(10, -9, 5, 18, 2); ctx.fill();
  ctx.fillStyle = "#bfe9ff"; rr(1, -6, 9, 12, 3); ctx.fill();
  ctx.fillStyle = "rgba(0,0,0,.35)"; rr(-11, -6, 6, 12, 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#fff"; ctx.font = "bold 10px system-ui"; ctx.textAlign = "center";
  ctx.fillText(c.name, c.x, c.y - 18);
}
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function fmt(t) { const m = Math.floor(t / 60), s = t - m * 60; return m + ":" + s.toFixed(1).padStart(4, "0"); }
function drawHUD() {
  ctx.fillStyle = "rgba(10,12,20,.78)"; rr(14, 12, 300, 64, 10); ctx.fill();
  ctx.fillStyle = "#ffd23f"; ctx.font = "bold 21px system-ui"; ctx.textAlign = "left";
  ctx.fillText("LAP " + player.lap + "/" + LAPS, 28, 40);
  ctx.fillStyle = "#fff"; ctx.font = "bold 21px system-ui";
  ctx.fillText(Math.round(Math.abs(player.spd) * 0.9) + " km/h", 130, 40);
  ctx.fillStyle = "#4cc9f0"; ctx.fillText("POS " + position() + "/4", 232, 40);
  ctx.fillStyle = "#cfd6dd"; ctx.font = "13px system-ui";
  ctx.fillText("TIME " + fmt(raceT) + "   ↑/W gas · ↓/S brake · ←→ steer · R restart", 28, 64);
  // minimap
  const mw = 168, mh = 105, mx = W - mw - 14, my = H - mh - 14;
  ctx.fillStyle = "rgba(10,12,20,.72)"; rr(mx - 6, my - 6, mw + 12, mh + 12, 10); ctx.fill();
  ctx.strokeStyle = "#9aa3ad"; ctx.lineWidth = 5; ctx.beginPath();
  LINE.forEach((p, i) => { const x = mx + p[0] / W * mw, y = my + p[1] / H * mh; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.closePath(); ctx.stroke();
  for (const c of cars) {
    ctx.fillStyle = c.color; ctx.beginPath();
    ctx.arc(mx + c.x / W * mw, my + c.y / H * mh, c === player ? 4.5 : 3.2, 0, 7); ctx.fill();
  }
}
function drawBanner(title, sub) {
  ctx.fillStyle = "rgba(8,10,18,.66)"; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd23f"; ctx.font = "bold 54px system-ui";
  ctx.fillText(title, W / 2, 190);
  ctx.fillStyle = "#e8edf2"; ctx.font = "19px system-ui";
  sub.forEach((l, i) => ctx.fillText(l, W / 2, 232 + i * 27));
  ctx.fillStyle = "#06d6a0"; rr(W / 2 - 110, H - 130, 220, 52, 12); ctx.fill();
  ctx.fillStyle = "#06281d"; ctx.font = "bold 22px system-ui";
  ctx.fillText(state === "menu" ? "▶  START RACE" : "↻  RACE AGAIN", W / 2, H - 95);
}
function draw() {
  drawTrack();
  for (const c of cars) drawCar(c);
  if (state === "race" || state === "count" || state === "done") drawHUD();
  if (state === "menu") drawBanner("NEON DUNES GP", [
    "3 laps · 4 cars · one very sandy circuit",
    "Arrows / WASD to drive — stay on the asphalt, grass is slow!",
    "Click START RACE or press SPACE"
  ]);
  if (state === "count") {
    ctx.fillStyle = "rgba(8,10,18,.35)"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#ffd23f"; ctx.font = "bold 92px system-ui"; ctx.textAlign = "center";
    ctx.fillText(countdown > 0.4 ? String(Math.ceil(countdown - 0.2)) : "GO!", W / 2, H / 2);
  }
  if (state === "done" && results) {
    ctx.fillStyle = "rgba(8,10,18,.72)"; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center"; ctx.fillStyle = "#ffd23f"; ctx.font = "bold 44px system-ui";
    ctx.fillText("🏁 FINISH — P" + position(), W / 2, 150);
    ctx.font = "20px system-ui";
    results.forEach((c, i) => {
      ctx.fillStyle = c === player ? "#ffd23f" : "#e8edf2";
      ctx.fillText((i + 1) + ".  " + c.name + "   " + (c.fin ? fmt(c.finTime) : "DNF"), W / 2, 205 + i * 34);
    });
    ctx.fillStyle = "#06d6a0"; rr(W / 2 - 110, H - 130, 220, 52, 12); ctx.fill();
    ctx.fillStyle = "#06281d"; ctx.font = "bold 22px system-ui";
    ctx.fillText("↻  RACE AGAIN", W / 2, H - 95);
  }
}

/* ---- main loop ---- */
let last = performance.now();
function frame(now) {
  let dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (state === "count") { countdown -= dt; if (countdown <= 0) state = "race"; }
  else if (state === "race") {
    raceT += dt;
    for (const c of cars) stepCar(c, dt);
    collide(dt);
    if (player.fin) { results = rankCars(); state = "done"; }
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

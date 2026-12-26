import { drawBaseball } from "./baseball.js";
import { lateralPitch, verticalPitch, pitchSpin } from "./pitches.js";
import { currentHands } from "./hands.js";
import { atBat } from "./deck.js";
import { pitcherReaction, windupPose, swingPose } from "./fielding.js";
// Low-resolution artwork is drawn once per stadium. Moving sprites stay on the same pixel grid.
const W = 480,
  H = 300;
export const flatZone = {
  left: 219 / W,
  top: 105 / H,
  width: 42 / W,
  height: 54 / H,
};
const ink = "#15223e",
  white = "#fff6db";
const colors = [
  ["#10cdae", "#087f88", "#094667"],
  ["#ff6453", "#d03344", "#762746"],
];
export function setKit(side, palette) {
  colors[side] = palette;
}
let c;
function box(x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
function oval(x, y, w, h, color) {
  for (let i = -h; i <= h; i++) {
    const a = Math.round(w * Math.sqrt(1 - (i * i) / (h * h)));
    box(x - a, y + i, 2 * a + 1, 1, color);
  }
}
function line(x, y, X, Y, color, n = 1) {
  const steps = Math.max(Math.abs(X - x), Math.abs(Y - y), 1);
  for (let i = 0; i <= steps; i++)
    box(x + ((X - x) * i) / steps, y + ((Y - y) * i) / steps, n, n, color);
}
function stadium() {
  let seed = 1982;
  const rand = (n) =>
    Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
  for (const [y, color] of [
    [0, "#5467af"],
    [12, "#7879c3"],
    [26, "#9986cb"],
    [40, "#c08ac3"],
    [53, "#eb959f"],
    [66, "#ffa582"],
    [78, "#ffc581"],
    [90, "#ffda92"],
  ])
    box(0, y, W, 125 - y, color);
  oval(295, 68, 23, 23, "#ffcc83");
  oval(295, 68, 20, 20, "#fff4b0");
  for (let i = 0; i < 30; i++) {
    const x = rand(W),
      y = rand(73) + 8;
    for (let j = 0; j < 6; j++)
      box(
        x + rand(35) - 20,
        y + rand(4),
        rand(39) + 4,
        rand(3) + 1,
        y < 43 ? "#ca9dce" : "#ffbd9b",
      );
    box(x - 17, y + 6, rand(44) + 7, 1, "#ffdab7");
  }
  for (let x = 0; x < W; x += 3) {
    const y = 84 + Math.sin(x / 30) * 8 + Math.sin(x / 12) * 3 + rand(3);
    box(x, y, 4, 38, "#a36d93");
  }
  for (let x = 0; x < W;) {
    const w = rand(13) + 6,
      y = rand(25) + 72;
    box(x, y, w, 42, "#655884");
    box(x, y, 3, 42, "#84658d");
    if (rand(2)) box(x + 3, y - 4, 3, 5, "#655884");
    for (let k = x + 3; k < x + w - 1; k += 4)
      for (let j = y + 3; j < 101; j += 5)
        if (rand(3)) box(k, j, 2, 2, rand(3) ? "#ffca96" : "#df9292");
    x += w + 2;
  }
  for (const x of [50, 145, 335, 430]) {
    const y = x === 50 || x === 430 ? 44 : 58;
    box(x - 2, y, 5, 69, ink);
    box(x - 1, y, 1, 69, "#9a99ac");
    line(x - 14, y + 7, x, y + 18, ink, 2);
    line(x + 14, y + 7, x, y + 18, ink, 2);
    box(x - 17, y - 6, 35, 15, ink);
    for (let i = -15; i < 16; i += 4)
      for (let j = -4; j < 7; j += 4) {
        box(x + i, y + j, 3, 3, "#fffedc");
        box(x + i, y + j, 2, 1, "white");
      }
    box(x - 19, y - 8, 39, 19, "#fffbd326");
  }
  for (let x = 0; x < W; x++) {
    const y = 101 - Math.floor((x - 240) ** 2 / 2600);
    box(x, y, 1, 46, "#263253");
    box(x, y, 1, 2, "#574974");
    box(x, y + 2, 1, 1, "#ffc099");
    box(x, y + 13, 1, 4, "#141e39");
    if (x % 45 === 0) {
      box(x, y - 13, 1, 13, ink);
      for (let i = 0; i < 10; i++)
        box(
          x + i + 1,
          y - 13 + Math.floor(i / 4),
          1,
          6 - Math.floor(i / 2),
          colors[(x / 45) % 2][0],
        );
    }
  }
  for (let i = 0; i < 3100; i++) {
    const x = rand(W),
      j = rand(30),
      y = 105 - Math.floor((x - 240) ** 2 / 2600) + j;
    if (j < 9 || j > 13)
      box(
        x,
        y,
        2,
        2,
        ["#f5bca8", "#8f7da2", "#fff0c8", "#4daaa9", "#e86068", "#484976"][
          rand(6)
        ],
      );
  }
  for (let x = 0; x < W; x += 16) {
    const y = 127 - Math.floor((x - 232) ** 2 / 5000);
    box(x, y, 16, 24, "#143c51");
    box(x, y, 16, 2, "#ffc45c");
    box(x, y + 2, 1, 20, "#10293f");
  }
  for (const x of [18, 460]) box(x, 74, 2, 65, "#ffd767");
  for (let y = 140; y < H; y++) {
    const d = y - 140;
    const grass = ["#48a76f", "#409c67", "#359263", "#2c875e"][
      Math.min(3, Math.floor(d / 38))
    ];
    box(0, y, W, 1, grass);
    const span = 19 + d * 0.41;
    for (let i = -8; i < 8; i += 2)
      box(240 + span * i, y, span, 1, "#15395218");
    const outer = Math.min((y - 151) * 4.35, (258 - y) * 2.43);
    const inner = Math.min((y - 162) * 3.4, (243 - y) * 2.24);
    if (outer > 0) box(240 - outer, y, outer * 2, 1, "#ce7851");
    if (inner > 0) box(240 - inner, y, inner * 2, 1, grass);
    if (y > 192 && y <= 258) {
      const edge = (258 - y) * 2.43;
      if (edge > 0) box(240 - edge, y, 2 * edge, 1, "#338e60");
      for (const s of [-1, 1]) box(240 + s * edge - 14, y, 28, 1, "#d98656");
    }
  }
  oval(240, 185, 34, 8, "#c4704a");
  oval(240, 183, 29, 6, "#e39961");
  box(233, 182, 14, 2, white);
  box(0, 259, W, H - 259, "#31815a");
  oval(240, 276, 115, 38, "#b96249");
  oval(240, 278, 113, 37, "#de8757");
  for (let i = 0; i < 760; i++) {
    const x = rand(W),
      y = 140 + rand(160);
    box(x, y, 1 + rand(4), 1, rand(2) ? "#fff59821" : "#37224019");
  }
  for (const s of [-1, 1]) {
    line(240, 265, 240 + 240 * s, 166, white, 2);
    line(240 + s * 21, 245, 240 + s * 30, 291, white, 2);
    line(240 + s * 78, 245, 240 + s * 111, 291, white, 2);
    line(240 + s * 21, 245, 240 + s * 78, 245, white, 2);
    line(240 + s * 30, 291, 240 + s * 111, 291, white, 2);
    oval(240 + s * 163, 197, 9, 3, white);
  }
  for (let i = 0; i < 10; i++) box(225 + i, 260 + i, 31 - 2 * i, 1, white);
}

function fielder(x, y, side, scale, wind = 0, pose) {
  const [light, mid, dark] = colors[side];
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  oval(0, 0, 9, 2, "#1830486e");
  const step = Math.round(5 * wind);
  const gather = pose?.gather ?? 0;
  const profile = pose?.sideLook ?? 0;
  const raise =
    gather * (13 + 5 * (pose?.overhead ?? 0) - 9 * (pose?.lower ?? 0));
  const cock = pose?.cock ?? 0;
  const bend = (pose?.ready ?? 0) * 3 + (pose?.plant ?? 0) * 1.5;
  for (const s of [-1, 1]) {
    const foot =
      s * (4 + bend * 0.55) + (s === 1 ? step - 5 * (pose?.coil ?? 0) : 0);
    if (s > 0 && pose?.lift) {
      const knee = -7 - 8 * pose.lift;
      line(s, -10, 6, knee, ink, 4);
      line(6, knee, foot, -3 - 6 * pose.lift, ink, 3);
      box(foot - 1, -2 - 6 * pose.lift, 6, 2, ink);
      continue;
    }
    const rear = s < 0 ? 5 * (pose?.follow ?? 0) : 0;
    line(s, -10, foot, -3 - rear, ink, 4);
    line(s + 1, -10, foot + 1, -3 - rear, "#eaded1", 2);
    box(foot - 1, -2 - rear, 6, 2, ink);
  }
  if (pose)
    c.translate(
      (pose.sway ?? 0) * 13 - 2 * (pose.lift ?? 0) - 2 * (pose.rock ?? 0),
      bend + 3 * (pose.follow ?? 0),
    );
  box(-4, -17, 11, 9, ink);
  box(-3, -16, 9, 6, mid);
  box(-3, -16, 5, 5, light);
  box(-3, -23, 9, 7, ink);
  box(-2, -21, 7, 4, "#ffc18b");
  if (profile < 0.5) box(-1, -20, 1, 2, ink);
  box(3 + profile, -20, 1, 2, ink);
  box(-4, -24, 10, 4, dark);
  box(-2, -25, 6, 2, light);
  box(-5 + 3 * profile, -22, 12, 2, mid);
  if (pose?.surprise > 0.5) {
    c.save();
    c.translate(1.5, -20);
    c.scale(0.25, 0.25);
    box(-14, 0, 28, 15, "#ffc18b");
    for (const x of [-7, 7]) {
      oval(x, 5, 4, 4, white);
      oval(x, 4, 1, 2, ink);
    }
    oval(0, 11, 3, 3, ink);
    box(-1, 12, 3, 2, "#ee695b");
    c.restore();
  }
  const arm =
    -6 -
    step +
    (5 + 5 * profile) * gather -
    4 * cock -
    4 * (pose?.reach ?? 0) +
    10 * (pose?.follow ?? 0);
  const hand = -12 - 2 * step - raise - 8 * cock;
  line(-4, -16, arm, hand, ink, 3);
  box(arm, hand, 3, 3, "#ffcb91");
  const gloveX = 3 + step - (4 - 5 * profile) * gather + 5 * (pose?.reach ?? 0);
  const gloveY =
    -15 + 2 * gather + bend - (pose?.surprise ?? 0) * 8 - raise - 3 * cock;
  box(gloveX, gloveY, 5, 5, ink);
  box(gloveX + 1, gloveY + 1, 3, 3, "#ab553b");
  c.restore();
}

function batter(side, swing, number, bats, front = false) {
  const [light, mid, dark] = colors[side];
  c.save();
  c.translate(W / 2 - (front ? 63 : 75) * bats, front ? 193 : 277);
  c.scale(bats, 1);
  oval(1, 0, 47, 6, "#55284566");
  const { turn, finish, load, sweep } = swingPose(swing);
  const shift = Math.round(10 * turn - 4 * load);
  for (const s of [-1, 1]) {
    c.save();
    c.translate(0, -Math.round(s > 0 ? load * 6 : turn * 2));
    const foot = s * 27;
    line(s * 6 + shift, -40, foot, -10, ink, 15);
    line(s * 6 + shift + 2, -38, foot + 2, -10, "#b8c6d9", 11);
    line(s * 6 + shift + 3, -39, foot + 4, -13, white, 7);
    box(foot, -14, 14, 11, dark);
    box(foot, -12, 14, 3, light);
    box(foot - 2, -7, 22, 8, ink);
    box(foot, -6, 15, 3, mid);
    box(foot, 0, 19, 2, white);
    c.restore();
  }
  c.translate(shift, 0);
  box(-14, -77, 37, 36, ink);
  box(-18, -73, 43, 26, ink);
  box(-15, -72, 37, 25, side ? light : white);
  box(-11, -75, 26, 5, side ? mid : "#c4d2df");
  box(-15, -61, 6, 14, side ? mid : "#b8c6d9");
  box(-11, -46, 33, 3, dark);
  c.font = "bold 20px monospace";
  c.fillStyle = side ? white : dark;
  c.textAlign = "center";
  c.save();
  c.scale(bats, 1);
  if (front) {
    box(-1, -72, 2, 22, mid);
    for (let i = 0; i < 3; i++) box(2, -68 + i * 6, 2, 2, dark);
  } else c.fillText(number, 4 * bats, -51);
  c.restore();
  box(-10, -98, 35, 24, ink);
  box(20, -92, 9, 10, ink);
  box(9, -95, 14, 17, "#ffa672");
  box(17, -93, 9, 9, "#ffd19a");
  box(20, -91, 3, 6, ink);
  box(-17, -102, 39, 19, ink);
  box(-12, -109, 30, 10, ink);
  box(-6, -112, 18, 5, ink);
  box(-15, -100, 36, 14, dark);
  box(-10, -107, 27, 12, mid);
  box(-4, -110, 15, 4, light);
  box(-12, -102, 25, 9, mid);
  box(-8, -104, 12, 3, light);
  box(-12, -101, 5, 4, light);
  box(11, -98, 23, 5, ink);
  box(12, -98, 20, 2, light);
  box(2, -95, 10, 14, dark);
  box(5, -91, 4, 5, ink);
  const handX = -16 + Math.round(39 * sweep - 6 * finish - 3 * load),
    handY = -79 + Math.round(21 * sweep - 24 * finish);
  const angle = -2.13 * (1 - sweep) - 2.64 * finish;
  const dx = Math.cos(angle),
    dy = Math.sin(angle);
  for (const [start, width, color] of [
    [0, 6, ink],
    [23, 9, ink],
    [0, 3, "#ca7d4b"],
    [23, 6, "#faba6d"],
    [27, 2, "#ffe3a0"],
  ])
    line(
      handX + start * dx - width / 2,
      handY + start * dy - width / 2,
      handX + 59 * dx - width / 2,
      handY + 59 * dy - width / 2,
      color,
      width,
    );
  line(-15, -67, handX - 3, handY, ink, 11);
  line(-14, -66, handX - 2, handY, mid, 8);
  box(handX - 5, handY - 4, 14, 13, ink);
  box(handX - 3, handY - 2, 10, 8, white);
  box(handX - 3, handY + 2, 10, 2, light);
  c.restore();
}

function moundBackdrop() {
  box(0, 0, W, H, "#173454");
  for (let row = 0; row < 4; row++) {
    const y = 6 + row * 19;
    box(0, y + 13, W, 4, ink);
    for (let col = 0; col < 31; col++) {
      if (col === 9 || col === 21) continue;
      const x = col * 16 + (row % 2) * 7;
      const shade = ["#ffc385", "#ec6456", "#4bb9a7", "#9185b1", white][
        (col * 7 + row * 3 + col * row) % 5
      ];
      box(x, y + 4, 12, 10, shade);
      box(x + 2, y - 3, 8, 8, "#e79c73");
      box(x + 1, y - 5, 10, 4, ink);
    }
  }
  box(0, 80, W, 78, "#11354a");
  for (let i = 0; i < W; i += 48) box(i, 80, 1, 78, ink);
  box(0, 80, W, 3, "#ffc45c");
  box(0, 158, W, 142, "#348e64");
  oval(240, 193, 179, 21, "#d78956");
  for (const s of [-1, 1]) {
    line(240, 193, 240 + s * 240, 229, white, 2);
    c.strokeStyle = white;
    c.strokeRect(240 + s * 62 - 33, 181, 66, 22);
  }
  box(225, 191, 30, 5, white);
  oval(94, 305, 144, 30, "#ca8053");
}

function drawPitch(x, y, r, type, throws, progress, view) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  drawBaseball(c, x, y, r, pitchSpin(type, throws, progress, reduced), view);
}

// Trace the pitch so far.
function drawPath(path, u, flight) {
  if (flight) return;
  c.save();
  c.lineCap = c.lineJoin = "round";
  c.beginPath();
  for (let s = 0; s < u; s += 0.02) c.lineTo(...path(s));
  c.lineTo(...path(u));
  c.strokeStyle = "#0b1a2c88";
  c.lineWidth = 4;
  c.stroke();
  c.strokeStyle = "#ffe45cdd";
  c.lineWidth = 2;
  c.stroke();
  c.restore();
}

function moundView(g, p, t, swing, flight, result) {
  const { bats, throws } = currentHands(g);
  const side = g.half % 2;
  const [light, mid] = colors[1 - side];
  const reaction = result === "홈런" ? pitcherReaction(flight) : null;
  batter(side, swing, "", -bats, true);
  if (!flight && !reaction && !g.over) {
    for (let i = 0; i < 4; i++) {
      const color = i % 3 ? "#ffffff66" : white;
      box(219 + i * 14, 105, 1, 55, color);
      box(219, 105 + i * 18, 43, 1, color);
    }
  }
  const motion = windupPose(reaction ? 1 : p ? t : 0);
  const wind = reaction?.surprise ?? motion.wind;
  c.save();
  c.translate(94, 311);
  c.scale(throws * 8, 8);
  const gather = reaction ? 0 : motion.gather;
  const raise = gather * (15 + 3 * motion.overhead - 11 * motion.lower);
  const arm =
      6 +
      wind * 2 -
      motion.follow * 10 -
      (6 + 6 * motion.coil) * gather +
      4 * motion.cock +
      5 * motion.reach,
    hand = -12 - wind * 14 - raise - 9 * motion.cock;
  for (const s of [-1, 1]) {
    if (s < 0 && motion.lift) {
      const knee = -7 - 8 * motion.lift;
      const foot = -4 + 3 * motion.rock - 2 * motion.lift;
      line(-2, -10, -6, knee, ink, 4);
      line(-6, knee, foot, -8 * motion.lift, ink, 4);
      line(-5, knee, foot + 1, -8 * motion.lift, white, 2);
      continue;
    }
    const footY = s > 0 ? -5 * motion.follow : 0;
    const foot = s < 0 ? -4 + 3 * motion.rock - motion.plant : 4;
    line(s * 2, -10, foot, footY, ink, 4);
    line(s * 2 + 1, -10, foot + 1, footY, white, 2);
  }
  c.translate(
    2 * motion.rock + 2 * motion.lift - 3 * motion.follow,
    1.5 * motion.plant + 3 * motion.follow,
  );
  const elbow = 3 + 4 * gather;
  line(3, -17, elbow, -17 - 4 * gather, ink, 3);
  line(elbow, -17 - 4 * gather, arm, hand, ink, 3);
  box(arm, hand, 3, 3, "#e79c73");
  const gloveX = -8 + (7 - 6 * motion.coil) * gather - 3 * motion.reach;
  const gloveY = -12 - 5 * wind - raise - 5 * motion.reach;
  line(-6, -16, gloveX, gloveY, ink, 3);
  box(gloveX - 1, gloveY, 5, 4, "#9c5127");
  box(-5, -18, 12, 10, ink);
  box(-5, -18, 12, 9, white);
  box(-6, -17, 3, 4, light);
  box(5, -17, 3, 4, light);
  oval(1, -21, 5, 5, "#c77e52");
  box(-4, -23, 10, 4, ink);
  oval(1, -24, 5, 3, mid);
  box(-5 - (reaction ? 0 : 3 * motion.sideLook), -23, 12, 2, light);
  c.restore();
  if (!p || t < 0.16) return;
  const u = Math.max(0, Math.min(1, (t - 0.16) / 0.84));
  const path = (s) => [
    94 + (240 - 94 - p.x * 21) * s - lateralPitch(p, throws, s, 76, 42),
    128 + (4 - p.y * 27) * s - verticalPitch(p, s) * 46,
  ];
  const [x, y] = path(u);
  drawPath(path, u, flight);
  const radius = Math.round(8 - 4 * u + 10 * flight);
  drawPitch(
    x - flight * 200,
    y - flight * 400,
    radius,
    p.type,
    throws,
    u + flight,
    -1,
  );
}

function stadiumArt() {
  const bg = document.createElement("canvas");
  bg.width = W;
  bg.height = H;
  c = bg.getContext("2d");
  stadium();
  return bg;
}
export function createField(canvas) {
  const bg = stadiumArt();
  canvas.width = W;
  canvas.height = H;
  const mound = document.createElement("canvas");
  mound.width = W;
  mound.height = H;
  c = mound.getContext("2d");
  moundBackdrop();
  const ctx = canvas.getContext("2d");
  return (g, p, t = 0, swing = 0, flight = 0, result = "", closeUp = false) => {
    c = ctx;
    const side = g.half % 2;
    if (closeUp) {
      c.drawImage(bg, 144, 76, 192, 120, 0, 0, W, H);
      const pose = pitcherReaction(flight);
      fielder(
        W / 2 - 12,
        440 - pose.surprise * 10,
        1 - side,
        16,
        pose.surprise,
        pose,
      );
      return;
    }
    const batting = atBat(g);
    c.drawImage(batting ? bg : mound, 0, 0);
    if (!batting) return moundView(g, p, t, swing, flight, result);
    g.bases.forEach((runner, i) => {
      if (runner)
        fielder([402, 248, 78][i], [198, 158, 198][i], side, i === 1 ? 0.8 : 1);
    });
    const reaction = result === "홈런" ? pitcherReaction(flight) : null;
    const { bats, throws } = currentHands(g);
    c.save();
    c.translate(W / 2, 0);
    c.scale(throws, 1);
    const motion = windupPose(p ? t : 0);
    fielder(
      -1 + (reaction?.angle ?? 0) * 3 * throws,
      185 - (reaction?.surprise ?? 0) * 5,
      1 - side,
      1.38,
      reaction?.surprise ?? motion.wind,
      reaction ?? motion,
    );

    c.restore();
    batter(side, swing, String(g.order[side] + 1).padStart(2, "0"), bats);
    if (!flight && !reaction && !g.over) {
      box(219, 193, 43, 55, "#102d4624");
      for (let i = 0; i < 4; i++) {
        const color = i % 3 ? "#ffffff55" : "#fffdebcc";
        box(219 + i * 14, 193, 1, 55, color);
        box(219, 193 + i * 18, 43, 1, color);
      }
    }
    if (!p || t < 0.16) return;
    const u = Math.min(1, (t - 0.16) / 0.84);
    const foul = result === "파울",
      ground = result === "땅볼";
    const height = foul ? -95 : ground ? 42 : result === "홈런" ? 270 : 115;
    const spread = foul ? -240 : ground ? 86 : result === "뜬공" ? -96 : 105;
    const path = (s) => [
      W / 2 + lateralPitch(p, throws, s, 9, 23) + p.x * 21 * s * s,
      156 + 64 * s - p.y * 27 * s * s - verticalPitch(p, s) * 46,
    ];
    drawPath(path, u, flight);
    const [px, py] = path(u);
    const x = px + flight * spread * (foul ? bats : 1);
    const y =
      py - flight * height - (ground ? 0 : Math.sin(flight * Math.PI) * 46);
    const r = Math.max(2, Math.round(2 + 6 * u * u - flight * 7));
    drawPitch(x, y, r, p.type, throws, u + flight, 1);
  };
}

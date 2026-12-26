// Cut-out scouting scene: a pitch, a glare, a swing, and the ball breaks the
// screen. Figures are stencils of the game's own player model, traced as paths.
import figures from "./figures.json" with { type: "json" };

const tau = Math.PI * 2;
const ink = "#0d0d0d",
  paper = "#fff",
  red = "#e3001b",
  deep = "#b00016",
  gold = "#ffd21f";

const clamp = (v) => Math.max(0, Math.min(1, v));
const lerp = (a, b, t) => a + (b - a) * t;
const span = (ms, from, to) => clamp((ms - from) / (to - from));
// Arrive at once, then settle.
const snap = (t) => 1 - (1 - t) ** 4;
// A fixed scatter, so every frame draws the same paper.
const chance = (i) => {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5;
  return v - Math.floor(v);
};

const release = 750,
  glare = 1080,
  swing = 1660,
  contact = 2080,
  flight = 2220,
  crack = 2470,
  smash = 2840,
  end = 3560;
// Drawings are held like animation cels while the camera keeps moving.
const cels = {
  pitch: [0, 110, 220, 330, 440, 540, 620, 690, release, 830, 910],
  swing: [0, 120, 210, 300, 360, 420, 560, 595, 630, 670, 720],
};
// Where the barrel and the knob are in each drawing of the swing.
const bat = [
  [569, 334, 569, 466],
  [545, 362, 569, 472],
  [464, 404, 583, 472],
  [333, 413, 611, 454],
  [261, 402, 616, 445],
  [248, 399, 616, 443],
  [306, 293, 628, 437],
  [661, 80, 643, 421],
  [968, 92, 662, 392],
  [984, 160, 683, 370],
  [969, 188, 696, 359],
];
const celAt = (name, ms) =>
  Math.max(
    0,
    cels[name].findLastIndex((from) => from <= ms),
  );
let paths;
function cel(name, i) {
  paths ??= Object.fromEntries(
    Object.entries(figures).map(([key, frames]) => [
      key,
      frames.map((layers) => layers.map((d) => new Path2D(d))),
    ]),
  );
  return paths[name][i];
}

const star = [
  [50, 0],
  [63, 34],
  [100, 32],
  [71, 56],
  [86, 92],
  [52, 71],
  [20, 96],
  [30, 58],
  [0, 36],
  [37, 35],
].map(([x, y]) => [x / 50 - 1, y / 50 - 1.04]);

// Returns a function that draws any moment of the scene at the given size.
export function cutscene(c, W, H, rim) {
  const u = Math.hypot(W, H) / 1836;
  const tall = H > W;
  const reach = Math.hypot(W, H);
  const middle = [W / 2, H / 2];

  function shape(points, color) {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  function fill(color) {
    c.fillStyle = color;
    c.fillRect(-W, -H, 3 * W, 3 * H);
  }
  function burst(x, y, r, turn, color) {
    const cos = Math.cos(turn) * r,
      sin = Math.sin(turn) * r;
    shape(
      star.map(([a, b]) => [x + a * cos - b * sin, y + a * sin + b * cos]),
      color,
    );
  }
  function rays(x, y, turn, color, count = 20) {
    c.beginPath();
    for (let i = 0; i < count; i++) {
      const a = turn + (i * tau) / count;
      c.moveTo(x, y);
      c.arc(x, y, 2 * reach, a, a + tau / count / 3);
    }
    c.fillStyle = color;
    c.fill();
  }
  // Focus lines closing in on a point, redrawn on every other film frame.
  function focus(x, y, clear, ms, color, count = 90) {
    const seed = Math.floor(ms / 80) * 131;
    c.beginPath();
    for (let i = 0; i < count; i++) {
      const a = ((i + chance(seed + i)) * tau) / count;
      const half = 0.004 + 0.016 * chance(seed + i * 3);
      const near = clear * (0.8 + 0.7 * chance(seed + i * 7));
      c.moveTo(x + Math.cos(a) * near, y + Math.sin(a) * near);
      c.lineTo(x + Math.cos(a - half) * reach, y + Math.sin(a - half) * reach);
      c.lineTo(x + Math.cos(a + half) * reach, y + Math.sin(a + half) * reach);
    }
    c.fillStyle = color;
    c.fill();
  }
  // Printed dots that swell toward one corner.
  const sheets = new Map();
  function dots(color, dx, dy) {
    const key = [color, dx, dy].join();
    if (!sheets.has(key)) {
      const sheet = document.createElement("canvas");
      sheet.width = W;
      sheet.height = H;
      const pen = sheet.getContext("2d");
      const gap = 19 * u;
      pen.beginPath();
      for (let row = 0; row * gap * 0.86 < H + gap; row++)
        for (let col = 0; col * gap < W + gap; col++) {
          const x = (col + (row % 2) / 2) * gap,
            y = row * gap * 0.86;
          const along = 0.5 + dx * (x / W - 0.5) + dy * (y / H - 0.5);
          const r = gap * 0.64 * clamp((along - 0.62) / 0.5);
          if (r < 0.5) continue;
          pen.moveTo(x + r, y);
          pen.arc(x, y, r, 0, tau);
        }
      pen.fillStyle = color;
      pen.fill();
      sheets.set(key, sheet);
    }
    c.drawImage(sheets.get(key), 0, 0, W, H);
  }
  // A cut-out figure with its paper edge and a hard shadow behind it.
  function figure([body, white, accent], place, { shadow, solid } = {}) {
    c.save();
    place();
    c.lineJoin = "round";
    if (shadow) {
      c.save();
      c.translate(18, 13);
      c.fillStyle = c.strokeStyle = shadow;
      c.lineWidth = 15;
      c.fill(body);
      c.stroke(body);
      c.restore();
    }
    c.strokeStyle = paper;
    c.lineWidth = 15;
    c.stroke(body);
    c.fillStyle = solid ?? ink;
    c.fill(body);
    c.fillStyle = paper;
    c.fill(white);
    c.fillStyle = solid ?? red;
    c.fill(accent);
    c.restore();
  }
  function ball(x, y, r, turn) {
    const disc = (dx, dy, size, color) => {
      c.beginPath();
      c.arc(dx, dy, size, 0, tau);
      c.fillStyle = color;
      c.fill();
    };
    c.save();
    c.translate(x, y);
    c.scale(r / 100, r / 100);
    disc(0, 0, 113, paper);
    disc(0, 0, 106, ink);
    c.beginPath();
    c.arc(0, 0, 98, 0, tau);
    c.clip();
    disc(0, 0, 98, "#c98a00");
    disc(-14, -16, 94, gold);
    disc(-37, -44, 27, "#fff3b0");
    c.rotate(turn);
    c.lineWidth = 6;
    c.strokeStyle = red;
    c.beginPath();
    for (const side of [-1, 1]) {
      c.moveTo(side * 150 + 118, 0);
      c.ellipse(side * 150, 0, 118, 118, 0, 0, tau);
      for (let i = -6; i <= 6; i++) {
        const a = i * 0.14;
        const sx = side * (150 - 118 * Math.cos(a)),
          sy = 118 * Math.sin(a);
        c.moveTo(sx - side * 12, sy - 9);
        c.lineTo(sx, sy);
        c.lineTo(sx + side * 12, sy - 9);
      }
    }
    c.stroke();
    c.restore();
  }
  // The ground the bat has just covered, narrowing toward where it came from.
  function sweep(i, color) {
    const swept = bat.slice(Math.max(0, i - 3), i + 1);
    const inner = swept.map(([x, y, a, b], n) => {
      const t = (0.5 * n) / (swept.length - 1);
      return [lerp(x, a, t), lerp(y, b, t)];
    });
    const curve = (points) => {
      c.lineTo(...points[0]);
      for (let n = 1; n < points.length - 1; n++) {
        const [x, y] = points[n],
          [a, b] = points[n + 1];
        const half = n < points.length - 2;
        c.quadraticCurveTo(
          x,
          y,
          half ? (x + a) / 2 : a,
          half ? (y + b) / 2 : b,
        );
      }
    };
    c.beginPath();
    curve(swept.map(([x, y]) => [x, y]));
    curve(inner.reverse());
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  // Jagged streamers trailing off toward the point the ball came from.
  function trail([x, y], [fx, fy], r, ms) {
    const a = Math.atan2(fy - y, fx - x);
    const length = Math.hypot(fx - x, fy - y);
    const seed = Math.floor(ms / 60) * 17;
    for (const [width, color] of [
      [1.35, ink],
      [1, rim],
      [0.45, paper],
    ]) {
      const points = [];
      for (let i = 0; i <= 8; i++) {
        const spread = (i / 4 - 1) * width * r;
        const far =
          i % 2 ? 0.45 * r : length * (0.55 + 0.45 * chance(seed + i)) * width;
        points.push([
          x - Math.sin(a) * spread + Math.cos(a) * far,
          y + Math.cos(a) * spread + Math.sin(a) * far,
        ]);
      }
      points.push(
        [x + Math.sin(a) * width * r, y - Math.cos(a) * width * r],
        [x - Math.sin(a) * width * r, y + Math.cos(a) * width * r],
      );
      shape(points, color);
    }
  }

  // The screen as broken glass: rings of shards around the ball.
  const rings = [0, 0.09, 0.2, 0.36, 0.7];
  const spokes = 13;
  const corner = (spoke, ring) => {
    const i = spoke % spokes;
    const a = ((i + 0.62 * (chance(i * 5 + ring) - 0.5)) * tau) / spokes;
    const r = rings[ring] * reach * (0.85 + 0.35 * chance(i * 9 + ring * 4));
    return [W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r];
  };
  const shards = [];
  for (let ring = 0; ring < rings.length - 1; ring++)
    for (let i = 0; i < spokes; i++) {
      const points = [
        corner(i, ring),
        corner(i, ring + 1),
        corner(i + 1, ring + 1),
        corner(i + 1, ring),
      ];
      const path = new Path2D();
      for (const point of points) path.lineTo(...point);
      path.closePath();
      const x = points.reduce((n, p) => n + p[0], 0) / 4,
        y = points.reduce((n, p) => n + p[1], 0) / 4;
      shards.push({ path, x, y, ring, seed: ring * spokes + i });
    }
  function cracks(progress) {
    c.lineJoin = "miter";
    const drawn = (ring) => clamp(progress * (rings.length - 0.6) - ring);
    c.beginPath();
    for (let i = 0; i < spokes; i++)
      for (let ring = 0; ring < rings.length - 1; ring++) {
        const grown = drawn(ring);
        if (!grown) break;
        const from = corner(i, ring),
          to = corner(i, ring + 1);
        c.moveTo(...from);
        c.lineTo(lerp(from[0], to[0], grown), lerp(from[1], to[1], grown));
        if (grown === 1 && chance(i * 3 + ring) > 0.25) {
          c.moveTo(...to);
          c.lineTo(...corner(i + 1, ring + 1));
        }
      }
    for (const [width, color] of [
      [15, ink],
      [5, paper],
    ]) {
      c.lineWidth = width * u;
      c.strokeStyle = color;
      c.stroke();
    }
  }

  function throwing(ms) {
    const x = W * (tall ? 0.52 : 0.6),
      y = H * 0.5;
    fill(red);
    rays(x, y, 0.1 + ms * 0.00022, deep);
    dots(ink, tall ? -0.1 : -0.75, 0.9);
    const landed = snap(span(ms, 60, 420));
    burst(x, y, 640 * u * landed, -1.1 + landed + ms * 0.00012, ink);
    // A slab cuts across the corner and keeps sliding.
    const slide = lerp(-0.9, 0, snap(span(ms, 0, 360))) * W + ms * 0.03 * u;
    const edge = tall ? 0.2 : 0.3;
    for (const [shift, color] of [
      [74 * u, red],
      [52 * u, ink],
      [22 * u, paper],
      [0, ink],
    ])
      shape(
        [
          [-W, -H * 0.2],
          [slide + shift + W * (edge + 0.12), -H * 0.2],
          [slide + shift + W * (edge - 0.2), H * 1.2],
          [-W, H * 1.2],
        ],
        color,
      );
    const k =
      Math.min((H * 1.16) / 900, (W * 1.5) / 850) *
      (1 + 0.00007 * ms + 0.1 * snap(span(ms, release, glare)));
    const enter = lerp(0.7 * W, 0, snap(span(ms, 90, 470)));
    const at = ([px, py]) => [x + enter + (px - 330) * k, y + (py - 470) * k];
    figure(
      cel("pitch", celAt("pitch", ms)),
      () => {
        c.translate(...at([0, 0]));
        c.scale(k, k);
      },
      { shadow: red },
    );
    if (ms < release) return;
    // The ball leaves the hand and swallows the camera.
    const t = span(ms, release, glare - 30);
    const from = at([528, 176]);
    const to = [W * 0.34, H * 0.5];
    const spot = [lerp(from[0], to[0], t), lerp(from[1], to[1], t ** 1.6)];
    const r = (24 + 1500 * t ** 5) * u;
    trail(spot, from, r, ms);
    ball(...spot, r, ms * 0.012);
  }

  function glaring(ms) {
    const t = ms - glare;
    fill(ink);
    focus(W * 0.5, H * 0.5, 0.2 * reach, ms, "#2b2b2b", 60);
    const open = snap(span(t, 0, 200));
    const leave = span(t, 500, swing - glare) ** 3;
    const height = Math.min(H * 0.62, W * (tall ? 0.72 : 0.4)) * open;
    const half = height / 2 + leave * H;
    const lean = -0.09;
    c.save();
    c.translate(W / 2, H / 2);
    c.rotate(lean);
    // Torn edges: the same sheet cut again and again, a little larger.
    const band = (grow, seed) => {
      const points = [];
      const steps = 9;
      for (let i = 0; i <= steps; i++)
        points.push([
          lerp(-reach, reach, i / steps),
          -half - grow + 26 * u * (chance(seed + i) - 0.5) * open,
        ]);
      for (let i = steps; i >= 0; i--)
        points.push([
          lerp(-reach, reach, i / steps),
          half + grow + 26 * u * (chance(seed + 40 + i) - 0.5) * open,
        ]);
      return points;
    };
    shape(band(34 * u * open, 3), red);
    shape(band(17 * u * open, 8), paper);
    const strip = band(0, 5);
    shape(strip, red);
    c.clip();
    // Lines rush past behind the eyes.
    c.beginPath();
    for (let i = 0; i < 34; i++) {
      const y = lerp(-half, half, chance(i * 3));
      const speed = 2.4 + 3 * chance(i * 5);
      const long = (260 + 620 * chance(i * 7)) * u;
      const x = ((chance(i) * 2 * reach + t * speed * u) % (2 * reach)) - reach;
      c.moveTo(x, y);
      c.lineTo(x + long, y - (1.5 + 6 * chance(i * 11)) * u);
      c.lineTo(x + long, y + (1.5 + 6 * chance(i * 11)) * u);
    }
    c.fillStyle = deep;
    c.fill();
    const k =
      Math.max((W * (tall ? 1.7 : 1.02)) / 1200, height / 430) *
      (1.02 + 0.0001 * t);
    const x = lerp(0.5 * W, 0, snap(span(t, 40, 330))) - t * 0.045 * u;
    const eyes = cel("eyes", 0);
    figure(eyes, () => {
      c.translate(x, 0);
      c.scale(k, k);
      c.translate(-560, -218);
    });
    // A glint in the eye as the ball comes.
    const glint = span(t, 270, 480);
    if (glint > 0 && glint < 1) {
      const r = 105 * u * Math.sin(glint * Math.PI);
      c.translate(x + (736 - 560) * k, (172 - 218) * k);
      c.rotate(0.3 + glint * 0.8);
      for (const [size, color] of [
        [1.35, ink],
        [1, rim],
        [0.5, paper],
      ]) {
        const points = [];
        for (let i = 0; i < 8; i++) {
          const a = (i * tau) / 8,
            d = r * size * (i % 2 ? 0.16 : 1);
          points.push([Math.cos(a) * d, Math.sin(a) * d]);
        }
        shape(points, color);
      }
    }
    c.restore();
  }

  function swinging(ms) {
    const hit = ms >= contact;
    const t = ms - swing;
    const k = Math.min((H * 0.98) / 500, (W * (tall ? 1 : 1.2)) / 590);
    const push = 1 + 0.00012 * t + 0.1 * snap(span(ms, contact, flight));
    // The bat meets the ball at (300, 405) in the drawing.
    const spot = tall ? [W * 0.13, H * 0.4] : [W * 0.27, H * 0.36];
    const scale = k * push;
    const slide = lerp(-0.35 * W, 0, snap(span(t, 0, 260)));
    const place = () => {
      c.translate(spot[0] + slide, spot[1]);
      c.scale(scale, scale);
      c.translate(-300, -405);
    };
    if (hit) {
      fill(ink);
      rays(...spot, 0.3 + ms * 0.0005, red, 16);
    } else {
      fill(paper);
      const lean = tall ? 0.1 : 0.2;
      shape(
        [
          [W * (0.62 + lean), -H * 0.1],
          [W * 1.1, -H * 0.1],
          [W * 1.1, H * 1.1],
          [W * (0.62 - lean), H * 1.1],
        ],
        red,
      );
      dots(ink, 0.7, 0.85);
      focus(...spot, 0.2 * reach, ms, ink, 100);
    }
    const i = celAt("swing", t);
    if (hit) {
      const bloom = snap(span(ms, contact, contact + 110));
      const fade = 1 - span(ms, flight, crack) ** 2;
      const r = 470 * u * bloom * fade;
      burst(...spot, r * 1.16, 0.5, paper);
      burst(...spot, r, 0.42, rim);
      burst(...spot, r * 0.52, 0.2, paper);
    }
    if (i > 2 && i < 10) {
      c.save();
      place();
      sweep(i, hit ? paper : red);
      c.restore();
    }
    figure(cel("swing", i), place, { shadow: hit ? red : "#0d0d0d55" });
    if (!hit) {
      const near = span(ms, swing + 90, contact);
      const from = [W * (tall ? 0.6 : 0.5), H * 1.3];
      const at = [lerp(from[0], spot[0], near), lerp(from[1], spot[1], near)];
      const r = lerp(300, 48, snap(near)) * u;
      trail(at, from, r, ms);
      ball(...at, r, ms * -0.014);
    } else {
      // It hangs on the bat for a beat, then comes straight at the screen.
      const away = span(ms, flight, crack);
      const at = [
        lerp(spot[0], W / 2, snap(away)),
        lerp(spot[1], H / 2, snap(away)),
      ];
      const r = lerp(48, 330, away ** 2) * u;
      if (away > 0) trail(at, spot, r, ms);
      ball(...at, r, contact * -0.014 + (ms - flight) * 0.02 * (away > 0));
    }
  }

  function cracking(ms) {
    const t = span(ms, crack, smash);
    fill(ink);
    rays(...middle, 0.3 + ms * 0.0005, red, 16);
    focus(...middle, 0.3 * reach, ms, rim, 60);
    burst(...middle, (560 + 130 * t) * u, 0.2 + t * 0.2, rim);
    burst(...middle, (500 + 90 * t) * u, 0.12 + t * 0.24, ink);
    ball(...middle, (330 + 45 * t) * u, crack * 0.004);
    cracks(snap(t));
  }

  let glass;
  function shattering(ms) {
    if (!glass) {
      draw(smash - 1);
      glass = document.createElement("canvas");
      glass.width = c.canvas.width;
      glass.height = c.canvas.height;
      glass.getContext("2d").drawImage(c.canvas, 0, 0);
    }
    c.clearRect(0, 0, W, H);
    const t = (ms - smash) / 1000;
    for (const { path, x, y, ring, seed } of shards) {
      const s = Math.max(0, t - ring * 0.035);
      const away = Math.atan2(y - H / 2, x - W / 2);
      const speed = (1500 + 1500 * chance(seed)) * u;
      const grow = 1 + s * (0.6 + 1.2 * chance(seed + 50));
      c.save();
      c.translate(
        x + Math.cos(away) * speed * s,
        y + Math.sin(away) * speed * s + 2600 * u * s * s,
      );
      c.rotate((chance(seed + 90) - 0.5) * 9 * s);
      // Turning over as it falls narrows the shard.
      c.scale(grow * Math.cos(s * 4 * chance(seed + 20)), grow);
      c.translate(-x, -y);
      c.save();
      c.clip(path);
      c.drawImage(glass, 0, 0, W, H);
      c.restore();
      if (s > 0) {
        c.lineWidth = 3 * u;
        c.strokeStyle = seed % 3 ? paper : rim;
        c.stroke(path);
      }
      c.restore();
    }
  }

  function draw(ms) {
    if (ms >= smash) return shattering(ms);
    c.save();
    // Hits shake the camera.
    const jolt =
      24 * (1 - span(ms, contact, contact + 240)) * (ms >= contact) +
      15 * span(ms, crack, smash) * (ms >= crack);
    const beat = Math.floor(ms / 34);
    c.translate(
      jolt * u * (chance(beat) - 0.5) * 2,
      jolt * u * (chance(beat + 70) - 0.5) * 2,
    );
    if (ms < glare) throwing(ms);
    else if (ms < swing) glaring(ms);
    else if (ms < crack) swinging(ms);
    else cracking(ms);
    c.restore();
  }
  return draw;
}

const chord = (notes, length, gap = 0) =>
  notes.map((f, i) => [f, length, i * gap]);
const score = [
  [0, chord([110, 165], 0.2)],
  [220, chord([110], 0.12)],
  [440, chord([131, 196], 0.2)],
  [release, chord([370, 494, 659], 0.12, 0.05)],
  [glare, chord([98, 233, 294, 349], 0.5)],
  [glare + 280, chord([1397, 1760], 0.25, 0.05)],
  [swing, chord([147, 196], 0.16)],
  [swing + 210, chord([165, 220], 0.16)],
  [contact, chord([82, 122, 783], 0.3, 0.02)],
  [crack, chord([1568, 1245, 1661, 1319, 1865], 0.06, 0.06)],
  [smash, chord([523, 659, 784, 1046, 1319], 0.4, 0.06)],
];

// Plays the scene over whatever lies beneath the canvas. The reveal comes as the
// screen breaks. Returns a function that skips to the end.
export function playCutscene(canvas, rim, { tone, reveal, done }) {
  const c = canvas.getContext("2d");
  let frame,
    draw,
    last,
    width,
    height,
    ms = 0,
    cue = 0,
    shown = false,
    over = false;
  function show() {
    if (shown) return;
    shown = true;
    reveal();
  }
  function finish() {
    if (over) return;
    over = true;
    cancelAnimationFrame(frame);
    canvas.remove();
    show();
    done();
  }
  function fit() {
    if (width === canvas.clientWidth && height === canvas.clientHeight) return;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    // Keep large and dense screens within a few million pixels.
    const density = Math.min(
      devicePixelRatio,
      2,
      Math.sqrt(3.4e6 / (width * height)),
    );
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    c.scale(canvas.width / width, canvas.height / height);
    draw = cutscene(c, width, height, rim);
  }
  function tick(now) {
    // A stalled frame or a background tab shouldn't skip a cut.
    ms += Math.min(60, now - (last ?? now));
    last = now;
    for (; cue < score.length && score[cue][0] <= ms; cue++)
      for (const note of score[cue][1]) tone(...note);
    if (ms >= smash) show();
    if (ms >= end || !canvas.clientWidth) return finish();
    fit();
    draw(ms);
    frame = requestAnimationFrame(tick);
  }
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
  else frame = requestAnimationFrame(tick);
  return finish;
}

import { fence } from "./diamond.js";
// Distances are in field units (90 feet is 21.2) and times are in seconds.
export const gravity = 7.6;
const turf = 0.12;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Time to hit the fence, for a ball moving along the ground plane.
function wallTime({ x, z, vx, vz }) {
  const a = vx * vx + vz * vz,
    b = x * vx + z * vz,
    c = x * x + z * z - fence * fence;
  if (a < 1e-6 || c > 0) return Infinity;
  return (Math.sqrt(b * b - a * c) - b) / a;
}
// A ball in flight, bouncing and then rolling to a stop, as closed-form pieces.
export function travel(ball, start = 0, clears = false) {
  const pieces = [],
    landings = [];
  let p = { ...ball },
    t = start;
  while (pieces.length < 40) {
    const speed = Math.hypot(p.vx, p.vz);
    const rolling = p.y <= turf + 0.01 && Math.abs(p.vy) < 1.3;
    if (rolling) {
      p.y = turf;
      p.vy = 0;
    }
    const drag = rolling ? 3.4 : 0;
    const wall = clears ? Infinity : wallTime(p);
    let time;
    if (rolling) {
      time = speed / drag;
      if (speed ** 2 / (2 * drag) > wall * speed)
        time = (speed - Math.sqrt(speed ** 2 - 2 * drag * wall * speed)) / drag;
    } else
      time = Math.min(
        wall,
        (p.vy + Math.sqrt(p.vy ** 2 + 2 * gravity * (p.y - turf))) / gravity,
      );
    const piece = { ...p, t, drag, end: t + time };
    pieces.push(piece);
    t += time;
    p = { ...at(piece, t), ...velocity(piece, t) };
    if (Math.hypot(p.x, p.z) >= fence - 1e-3 && !clears) {
      // Rebound off the padding, losing most of the pace.
      const r = Math.hypot(p.x, p.z);
      const nx = p.x / r,
        nz = p.z / r;
      const into = p.vx * nx + p.vz * nz;
      p.x = nx * (fence - 0.02);
      p.z = nz * (fence - 0.02);
      p.vx = 0.8 * (p.vx - 1.35 * into * nx);
      p.vz = 0.8 * (p.vz - 1.35 * into * nz);
    } else if (rolling) break;
    else {
      landings.push(t);
      if (clears) break;
      // Steep balls lose more of their pace than skipping ones.
      const steep = Math.abs(p.vy) / Math.hypot(p.vx, p.vy, p.vz);
      const keep = 0.93 - 0.42 * steep;
      p.vx *= keep;
      p.vz *= keep;
      p.vy *= -(0.5 - 0.1 * steep);
      p.y = turf;
    }
  }
  return { pieces, landings, start, end: t, samples: [] };
}
function at(piece, t) {
  const s = t - piece.t;
  const speed = Math.hypot(piece.vx, piece.vz) || 1;
  const u = s - (piece.drag * s * s) / (2 * speed);
  return {
    x: piece.x + piece.vx * u,
    y: piece.drag ? piece.y : piece.y + piece.vy * s - (gravity * s * s) / 2,
    z: piece.z + piece.vz * u,
  };
}
function velocity(piece, t) {
  const s = t - piece.t;
  const speed = Math.hypot(piece.vx, piece.vz) || 1;
  const keep = Math.max(0, 1 - (piece.drag * s) / speed);
  return {
    vx: piece.vx * keep,
    vy: piece.drag ? 0 : piece.vy - gravity * s,
    vz: piece.vz * keep,
  };
}
export function ballAt(path, time) {
  const t = clamp(time, path.start, path.end);
  return at(path.pieces.find((p) => t <= p.end) ?? path.pieces.at(-1), t);
}

// Fielders look ahead along the path in fixed steps, which are kept for reuse.
export const step = 0.04;
export function sampleAt(path, i) {
  return (path.samples[i] ??= ballAt(path, path.start + i * step));
}

const bell = (random) => (random() + random() + random() - 1.5) * 2;
const contactPoint = { x: 0, y: 0.95, z: -0.6 };
// Send a ball at an angle from center field, positive toward right field.
function hit(angle, pace, rise) {
  return {
    ...contactPoint,
    vx: Math.sin(angle) * pace,
    vz: -Math.cos(angle) * pace,
    vy: rise,
  };
}
function lofted(angle, distance, time, height = turf) {
  const rise = (height - contactPoint.y + (gravity * time * time) / 2) / time;
  return hit(angle, distance / time, rise);
}

// A ball in play. Solid contact travels fast or deep, weak contact does not.
// An early swing pulls the ball, a late one sends it the other way.
export function battedBall({ homer, solid, bats, power, pull = 0 }, random) {
  const any = (mean, spread, lo, hi) =>
    clamp(mean + spread * bell(random), lo, hi);
  const spray = (lean, spread) =>
    any(-bats * (lean + 14 * pull), spread, -43, 43) * (Math.PI / 180);
  // Solid contact finds a hole more often than not.
  const through = (holes, lean, spread) => {
    const natural = spray(lean, spread);
    if (random() > 0.68) return natural;
    const aims = holes.map((h) => h * (Math.PI / 180));
    const near = (h) => Math.abs(h - natural);
    const hole = aims.reduce((x, y) => (near(y) < near(x) ? y : x));
    return hole + 0.07 * bell(random);
  };
  if (homer) {
    const angle = spray(12, 17);
    const time = any(4.3, 0.2, 3.9, 4.8);
    const ball = lofted(angle, any(69.5, 1.5, 67, 73), time, 5);
    const path = travel(ball, 0, true);
    // It ends in the stands rather than on the grass.
    path.pieces[0].end = path.end = time;
    path.landings = [];
    return { type: "뜬공", homer, path };
  }
  const roll = random();
  if (solid ? roll < 0.26 : roll < 0.55) {
    const pace = solid ? any(33, 3, 26, 40) : any(22.5, 4.5, 11, 31);
    const angle = solid ? through([-41, -26, 0, 26, 41], 9, 20) : spray(9, 20);
    return {
      type: "땅볼",
      path: travel(hit(angle, pace, any(0.4, 1.4, -2.5, 3))),
    };
  }
  if (solid && roll < 0.7) {
    const distance = any(40 + power, 7.5, 24, 57);
    const time = 0.8 + distance / 50 + 0.1 * bell(random);
    // Short liners slip between infielders, longer ones between outfielders.
    const holes = distance < 41 ? [-41, -26, 0, 26, 41] : [-41, -16, 16, 41];
    const angle = through(holes, 5, 20);
    return { type: "직선타", path: travel(lofted(angle, distance, time)) };
  }
  if (!solid && roll > 0.86)
    return {
      type: "뜬공",
      path: travel(
        lofted(spray(0, 24), any(19, 7, 5, 33), any(3, 0.35, 2.3, 3.8)),
      ),
    };
  const angle = solid ? through([-41, -16, 16, 41], 3, 22) : spray(3, 22);
  const distance = solid
    ? any(55 + 2 * power, 4.5, 42, 61.5)
    : any(45 + power, 6.5, 30, 60);
  const time = solid ? any(2.05, 0.22, 1.6, 2.8) : any(3.1, 0.35, 2.4, 4);
  return { type: "뜬공", path: travel(lofted(angle, distance, time)) };
}

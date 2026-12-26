import { ballAt } from "./batted.js";
import { bags } from "./diamond.js";
import {
  diveArrival,
  gait,
  slideEnd,
  slidePose,
  slideStay,
  slideTouch,
  throwingPose,
} from "./fielding.js";
// Turns a recorded play into poses for any moment.

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
function ease(v) {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
}
const lerp = (a, b, t) => a + (b - a) * t;
// Rise ahead of a moment and settle again after it.
const pulse = (s, before, hold, after) =>
  ease((s + before) / before) * (1 - ease((s - hold) / after));

function sample(film, group, i, time) {
  const at = clamp(time / film.tick, 0, film.frames.length - 1);
  const low = Math.floor(at);
  const a = film.frames[low][group][i],
    b = film.frames[Math.min(low + 1, film.frames.length - 1)][group][i] ?? a;
  if (!a) return null;
  const u = at - low;
  const turn = Math.atan2(Math.sin(b[2] - a[2]), Math.cos(b[2] - a[2]));
  return {
    pos: [lerp(a[0], b[0], u), lerp(a[1], b[1], u)],
    angle: a[2] + turn * u,
    ran: lerp(a[3], b[3], u),
    speed: lerp(a[4], b[4], u),
  };
}

// The release comes at 0.16 of the motion, followed by the arm's follow-through.
function throwClip(time, { start, t }) {
  if (time < start) return 0;
  return time < t
    ? (0.16 * (time - start)) / Math.max(0.05, t - start)
    : 0.16 + 0.5 * (time - t);
}
export function fielderAt(film, i, time) {
  const { pos, angle, ran, speed } = sample(film, "f", i, time);
  const run = ease((speed - 0.3) / 3.6);
  const pose = {
    ...gait(ran, run),
    ready: 0.34 * (1 - run),
    glove: 0,
    lookUp: 0,
    scoop: 0,
    dive: 0,
    rise: 0,
    // Fielders throw right-handed, with the glove on the left.
    mirror: -1,
  };
  let clip = 0;
  for (const act of film.fielders[i].acts) {
    const s = time - act.t;
    if (act.kind === "glove") {
      const up = pulse(s, 0.34, 0.14, 0.24);
      pose.glove = Math.max(pose.glove, up);
      pose.lookUp = Math.max(pose.lookUp, 0.6 * up);
    } else if (act.kind === "scoop" || act.kind === "bobble")
      pose.scoop = Math.max(pose.scoop, pulse(s, 0.34, 0.12, 0.26));
    else if (act.kind === "tag")
      pose.scoop = Math.max(pose.scoop, 0.7 * pulse(s, 0.16, 0.25, 0.3));
    else if (act.kind === "dive" && s > -0.5) {
      pose.dive =
        s < 0
          ? diveArrival * (1 + s / 0.5)
          : Math.min(slideEnd, diveArrival + 0.62 * s);
      pose.rise = ease((time - act.up) / 0.42);
      if (pose.rise === 1) pose.dive = pose.rise = 0;
    } else if (act.kind === "throw") clip = throwClip(time, act) || clip;
  }
  if (clip > 0 && clip < 0.72) {
    Object.assign(pose, throwingPose(clip));
    pose.ready *= 0.4;
    pose.scoop *= 1 - ease(clip * 8);
    pose.glove *= 1 - ease(clip * 8);
  }
  return { pos, angle, pose };
}

// Runners are drawn at about this scale, so a leg covers this much ground.
const stature = 2.05;
// From the middle of a bag to the edge a sliding foot meets.
const edge = 0.4;
const turnTo = (a, b, t) =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

// Drop, skid to a stop with a foot on the bag, and step up onto it. An out
// doesn't stop the slide, though the record of the runner ends there.
function slideAt(film, i, time, { t: start, base, v }, now) {
  const { out, home } = film.runners[i];
  const from = sample(film, "r", i, start);
  const bag = bags[base];
  const dx = bag[0] - from.pos[0],
    dz = bag[1] - from.pos[1];
  const room = Math.hypot(dx, dz);
  const heading = Math.atan2(dx, dz);
  const skid = room - edge - slidePose(slideTouch).reach * stature;
  // Lose speed evenly on the way in, with a little left for the knee to absorb.
  const touch = Math.min(room / v, (2 * skid) / (v + 1));
  const last = (2 * skid) / touch - v;
  const s = time - start;

  // Get up once the play has died down, or at once to run on.
  let rise = touch + 0.5;
  const run = film.frames.findIndex(
    ({ r }, n) =>
      n * film.tick > start && r[i]?.[4] > 1 && film.frames[n - 1].r[i][4] <= 1,
  );
  if (run > 0) rise = clamp(run * film.tick - start - 0.12, touch + 0.2, rise);
  const up = out ? 0 : clamp((s - rise) / 0.55);
  // Whoever slid home stays at the plate instead of running through it.
  if (up === 1 && !home) return null;
  const t =
    s < touch
      ? (slideTouch * s) / touch
      : up
        ? lerp(slideStay, 1, up)
        : lerp(slideTouch, slideStay, clamp((s - touch) / (rise - touch)));
  const slide = slidePose(t);

  const gone =
    s < touch
      ? v * s - ((v - last) * s * s) / (2 * touch)
      : room - edge * (1 - ease(up)) - slide.reach * stature;
  const pos = [
    from.pos[0] + (dx / room) * gone,
    from.pos[1] + (dz / room) * gone,
  ];
  if (!out && !home)
    pos.forEach((_, k) => (pos[k] += (now.pos[k] - bag[k]) * ease(up)));
  const { phase } = gait(from.ran, 1);
  const free = 1 - slide.hold;
  const running = home ? 0 : ease((now.speed - 0.2) / 3.4);
  return {
    pos,
    angle: turnTo(
      turnTo(from.angle, heading, ease(s / 0.15)),
      now.angle,
      home ? 0 : ease((up - 0.45) / 0.55),
    ),
    pose: {
      ...gait(
        s < touch ? from.ran + 0.5 * gone : now.ran,
        free * (up ? running : 1),
      ),
      runner: true,
      ready: up ? 0.24 * free * (1 - running) : 0,
      slide: t,
      // The leg swinging forward at the takeoff leads.
      lead: Math.cos(phase) < 0 ? -1 : 1,
    },
  };
}
export function runnerAt(film, i, time) {
  const state = sample(film, "r", i, time);
  if (!state) return null;
  const { pos, angle, ran, speed } = state;
  const run = ease((speed - 0.2) / 3.4);
  const pose = { ...gait(ran, run), runner: true, ready: 0.24 * (1 - run) };
  const act = film.runners[i].acts[0];
  const slide = act && time > act.t && slideAt(film, i, time, act, state);
  return slide || { pos, angle, pose };
}

export function shotAt(film, time) {
  return film.track.findLast((shot) => shot.t <= time) ?? film.track[0];
}
// Where the ball is, following gravity on a throw. A held ball reports who has it.
export function ballIn(film, time) {
  const shot = shotAt(film, time);
  if (shot.path) return ballAt(shot.path, time);
  if (shot.held !== undefined) {
    const { pos } = sample(film, "f", shot.held, time);
    return { x: pos[0], y: 1.9, z: pos[1], held: shot.held, since: shot.t };
  }
  const { a, b, end, to } = shot.thrown;
  const span = end - shot.t;
  const u = clamp((time - shot.t) / span);
  return {
    x: lerp(a.x, b.x, u),
    y: lerp(2.7, 2.2, u) + 3.8 * span * span * u * (1 - u),
    z: lerp(a.z, b.z, u),
    to,
    end,
  };
}

// The part of the field to show, wider while the ball is deep.
export function framing(film, time) {
  let deep = 0,
    side = 0;
  const count = 12;
  for (let i = 0; i < count; i++) {
    const t = clamp(time - 0.7 + (1.7 * i) / count, 0, film.time);
    const { x, z } = ballIn(film, t);
    // A home run is gone, so watch the runners come around.
    const gone = film.homer
      ? 1 - ease((t - film.track[0].path.end - 0.2) / 0.8)
      : 1;
    deep += (clamp((Math.hypot(x, z) - 33) / 27) * gone) / count;
    side += (x * gone) / count;
  }
  const height = lerp(47, 76, deep);
  // Stay within the picture of the park.
  const room = 0.8 * (86 - height);
  return {
    x: clamp(0.3 * side, -room, room),
    center: lerp(-19.6, -32.5, deep),
    height,
  };
}

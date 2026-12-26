import motion from "../assets/blender/motion.json" with { type: "json" };

const clamp = (v) => Math.max(0, Math.min(1, v));
function ease(v) {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
}
function turn(from, to, amount) {
  const delta = to - from;
  return from + Math.atan2(Math.sin(delta), Math.cos(delta)) * amount;
}

export const swingContact = 0.57;
// Pitch and throw use 1000 samples per game time unit. Swing and field use 100.
function sample(track, frame) {
  const t = Math.max(0, Math.min(frame, track.length - 1));
  const i = Math.floor(t);
  return track[i] + (track[Math.ceil(t)] - track[i]) * (t - i);
}
function poseAt(clip, frame) {
  const pose = {};
  for (const key in clip) pose[key] = sample(clip[key], frame);
  return pose;
}
export function idleCurve(key, t) {
  return sample(motion.Idle[key], 50 + 50 * t);
}
export function fieldCurve(key, t) {
  return sample(motion.Field[key], t * 100);
}
export function swingPose(t) {
  return poseAt(motion.Swing, t * 100);
}
export function throwingPose(t) {
  return poseAt(motion.Throw, t * 1000);
}
export const windupMs = 1520;
export const releaseZ = 0.95;
export function windupPose(t) {
  return {
    pitching: true,
    rig: poseAt(motion.PitchRig, t * 1000),
    ...poseAt(motion.Pitch, t * 1000),
  };
}

// One cycle covers two running steps, matching the ground covered in play.
export function gait(distance, run) {
  const phase = distance * 1.35;
  return {
    phase,
    run,
    stride: sample(motion.Run.stride, 50 + 50 * Math.sin(phase)) * run,
  };
}

// The dive catches the ball at this progress, then slides to a stop.
export const diveArrival = 0.4;
export const slideEnd = 0.72;

// Push off a running step, stretch out over the grass, land on the chest and
// slide, then prop up on the free hand to show the ball.
const diveKeys = {
  time: [0, 0.1, 0.18, 0.28, 0.4, 0.47, 0.56, 0.72, 0.86, 1],
  pitch: [0, 0.26, 0.62, 1.16, 1.5, 1.6, 1.58, 1.57, 1.56, 1.56],
  hip: [0.82, 0.76, 0.73, 0.74, 0.44, 0.2, 0.16, 0.16, 0.16, 0.16],
  arch: [0, -0.02, -0.08, -0.2, -0.24, -0.3, -0.2, -0.16, -0.42, -0.48],
  reach: [0, 0.1, 0.42, 0.92, 1, 1, 0.96, 0.9, 0.85, 0.85],
  show: [0, 0, 0, 0, 0, 0, 0, 0.05, 0.85, 1],
  trail: [0, 0.05, 0.35, 0.9, 1, 1, 1, 1, 1, 1],
  kick: [0, 0, 0.1, 0.34, 0.2, 0.3, 0.62, 0.36, 0.14, 0.1],
  brace: [0, 0, 0, 0.1, 0.45, 0.9, 1, 1, 1, 1],
};
// A figure-four slide: the push-off leg folds under the other, which reaches for
// the bag. The foot touches it at slideTouch, the runner sits until slideStay,
// then steps up over that foot. Lengths are measured from below the hips.
export const slideTouch = 0.5;
export const slideStay = 0.62;
const slideKeys = {
  time: [0, 0.08, 0.2, 0.31, 0.5, 0.56, 0.62, 0.74, 0.86, 1],
  // How far the slide has taken over from the running or standing pose.
  hold: [0, 0.45, 0.95, 1, 1, 1, 1, 1, 0.7, 0],
  pitch: [0, -0.34, -0.86, -1.06, -1, -0.92, -0.86, -0.3, -0.04, 0],
  hip: [0.82, 0.74, 0.36, 0.17, 0.165, 0.17, 0.17, 0.38, 0.66, 0.82],
  arch: [0, 0.04, 0.16, 0.26, 0.32, 0.42, 0.4, 0.66, 0.42, 0],
  roll: [0, 0.06, 0.18, 0.24, 0.22, 0.2, 0.18, 0.06, 0, 0],
  reach: [0.34, 0.62, 0.86, 0.9, 0.86, 0.74, 0.74, 0.62, 0.36, 0],
  lift: [0.26, 0.3, 0.24, 0.18, 0.16, 0.16, 0.15, 0.13, 0.13, 0.1],
  tuck: [-0.36, -0.3, -0.04, 0.16, 0.2, 0.2, 0.18, 0, -0.08, 0],
  lie: [0, 0.2, 0.85, 1, 1, 0.95, 0.9, 0.15, 0, 0],
  fling: [0, 0.4, 0.95, 1, 0.9, 0.65, 0.45, 0, 0, 0],
  prop: [0, 0, 0, 0.1, 0.45, 0.9, 1, 0.75, 0, 0],
};
// Monotone cubic interpolation passes through each key without overshooting.
function keyed(times, values, t) {
  const last = times.length - 1;
  if (t <= times[0]) return values[0];
  if (t >= times[last]) return values[last];
  const i = times.findIndex((time) => time > t) - 1;
  const slope = (k) => (values[k + 1] - values[k]) / (times[k + 1] - times[k]);
  const tangent = (k) => {
    if (k === 0 || k === last) return 0;
    const a = slope(k - 1),
      b = slope(k);
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  };
  const span = times[i + 1] - times[i];
  const u = (t - times[i]) / span;
  const v = 1 - u;
  return (
    values[i] * v * v * (1 + 2 * u) +
    values[i + 1] * u * u * (3 - 2 * u) +
    span * u * v * (tangent(i) * v - tangent(i + 1) * u)
  );
}
// A rise of 1 is back on both feet.
export function divePose(t, rise = 0) {
  const { time, ...tracks } = diveKeys;
  const pose = {};
  for (const key in tracks) {
    const value = keyed(time, tracks[key], t);
    pose[key] = value + (tracks[key][0] - value) * rise;
  }
  return pose;
}

export function slidePose(t) {
  const { time, ...tracks } = slideKeys;
  const pose = {};
  for (const key in tracks) pose[key] = keyed(time, tracks[key], t);
  return pose;
}

export function pitcherReaction(flight, [tx, tz] = [13, -67]) {
  const flinch = ease(flight / 0.045) * (1 - ease((flight - 0.14) / 0.12));
  const pivot = ease((flight - 0.15) / 0.2);
  return {
    pos: [0.38 * pivot, -13 - 0.45 * flinch - 0.3 * pivot],
    angle: pivot * turn(0, Math.atan2(tx, tz + 13), 1),
    stride: -0.65 * Math.sin(pivot * Math.PI),
    surprise: flinch,
    lookUp: ease(flight / 0.1) * (1 - ease((flight - 0.5) / 0.5)),
    sway: -0.09 * flinch,
  };
}

export function readyPose(i, time, pitchTime) {
  const phase = time * (1.9 + (i % 3) * 0.17) + i * 2.4;
  const load = ease((pitchTime - 0.18 - (i % 3) * 0.05) / 0.58);
  const weight = idleCurve("sway", Math.sin(phase)) * (1 - load);
  return {
    sway: weight * 0.11,
    ready: 0.32 + 0.15 * Math.cos(phase * 1.4) + load * 0.53,
    step: fieldCurve("step", load),
    mirror: -1,
    advance: load * (i < 3 ? 0.35 : 0.62),
  };
}

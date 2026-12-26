import { battedBall } from "./batted.js";
import { fieldPlay } from "./plays.js";
import { available, pitchCount, pitcher, relieve } from "./deck.js";
import { movement, repertoire } from "./pitches.js";
import { currentHands } from "./hands.js";
import { commandSpread, outingScale, skill, staminaLimit } from "./balance.js";
import { hasQuirk } from "./quirks.js";
import { parallelBonus, parallelOf } from "./parallel.js";
// The visitor is controlled by the player, and so is the home team online.
export function game(teams, innings = 3) {
  return {
    teams,
    innings,
    half: 0,
    balls: 0,
    strikes: 0,
    outs: 0,
    bases: [null, null, null],
    order: [0, 0],
    pitches: [0, 0],
    relief: [[], []],
    runs: [0, 0],
    hits: [0, 0],
    errors: [0, 0],
    pending: null,
    lines: [[0], []],
    log: [],
    over: false,
  };
}

export function matchup(g) {
  const side = g.half % 2;
  return {
    side,
    inning: Math.floor(g.half / 2) + 1,
    bat: g.teams[side][g.order[side]],
    arm: pitcher(g, 1 - side),
  };
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const bodyEdge = -1.75;
// How often contact of a given quality is solid. About three in four solid
// balls fall in, and one in ten of the rest.
const solidShare = (quality) => clamp(1.24 * quality - 0.1, 0.02, 0.83);
const rate = (count, total, mean, weight) =>
  (count + mean * weight) / (total + weight);

function pitchLimit(g, side) {
  const arm = pitcher(g, side);
  const relief = g.relief[side].length > 0;
  const bonus = !relief && hasQuirk(arm, "workhorse") ? 10 : 0;
  return staminaLimit(g, side, arm, relief, bonus);
}

// Average of uniform draws, close enough to a bell curve with unit deviation.
const drift = (random) => (random() + random() + random() - 1.5) * 2;
// Missing the target by accident never hits the batter.
const settle = (aim, off) =>
  Math.abs(aim) >= 1.7 ? aim : clamp(aim + off, -1.7, 1.7);

// The player aims at a target, and the CPU throws without one.
export function pitch(g, type = "auto", target = null, random = Math.random) {
  const { side, arm } = matchup(g);
  if (type === "auto") {
    const types = repertoire(arm);
    type = types[Math.floor(random() * types.length)];
  }
  const limit = pitchLimit(g, 1 - side);
  const duration = movement[type].duration;
  const command = skill(g, 1 - side, arm, "control");
  const breakScale =
    type === "패스트볼" ? 1 : 1 + 0.15 * skill(g, 1 - side, arm, "break");
  const fatigue =
    Math.max(0, pitchCount(g, 1 - side) - limit) / (400 * outingScale(g));
  if (target) {
    const spread = commandSpread(command) + fatigue;
    const x = settle(target.x, drift(random) * spread);
    const y = settle(target.y, drift(random) * spread);
    const strike = Math.abs(x) <= 1 && Math.abs(y) <= 1;
    return {
      type,
      aimed: true,
      strike,
      fatigue,
      x,
      y,
      duration,
      breakScale,
    };
  }
  const strike =
    random() <
    clamp(
      0.57 +
        0.07 * command -
        fatigue +
        (g.balls === 3 ? 0.1 : 0) -
        (g.strikes === 2 ? 0.08 : 0),
      0.1,
      0.96,
    );
  const x = random() * 1.8 - 0.9;
  const y = random() * 1.8 - 0.9;
  const edge = random() < 0.5 ? -1 : 1;
  const horizontal = random() < 0.6;
  return {
    type,
    strike,
    fatigue,
    x: !strike && horizontal ? edge * (1.58 + x * 0.2) : x,
    y: !strike && !horizontal ? edge * 1.52 : y,
    duration,
    breakScale,
  };
}

// Timing is the absolute error in milliseconds. CPU and simulation use the same rules.
// A film receives the play on the field so that it can be shown.
export function resolve(
  g,
  p,
  action = "auto",
  timing = 0,
  random = Math.random,
  film,
) {
  if (g.over || g.pending) return;
  if (
    !p.strike &&
    p.x * currentHands(g).bats <= bodyEdge &&
    Math.abs(p.y) <= 1.5
  ) {
    const swung = action === "swing";
    return Object.assign(apply(g, swung ? "스트라이크" : "데드볼"), { swung });
  }
  const { bat, arm, side } = matchup(g);
  const eye = rate(bat.bb, bat.pa, 0.09, 100);
  if (action === "auto") {
    const chase = p.strike
      ? 0.69 + 0.1 * g.strikes
      : 0.31 - eye + 0.05 * g.strikes;
    action = random() < chase ? "swing" : "take";
    timing = random() * 140;
  }
  const scoring = !!(g.bases[1] || g.bases[2]);
  const lastInning = matchup(g).inning >= g.innings;
  const twoStrikes = g.strikes === 2;
  const corner = p.strike && Math.max(Math.abs(p.x), Math.abs(p.y)) >= 0.7;
  const growth =
    (parallelOf(g, side, bat) - parallelOf(g, 1 - side, arm)) * parallelBonus;
  const whiffQuirks =
    (twoStrikes && hasQuirk(arm, "strikeout") ? 0.04 : 0) +
    (lastInning && hasQuirk(arm, "closer") ? 0.03 : 0) -
    (twoStrikes && hasQuirk(bat, "contact") ? 0.04 : 0) -
    (!p.strike && hasQuirk(bat, "eye") ? 0.06 : 0);
  const hitQuirks =
    (scoring && hasQuirk(bat, "clutch") ? 0.04 : 0) -
    (scoring && hasQuirk(arm, "escape") ? 0.04 : 0) -
    (corner && hasQuirk(arm, "corner") ? 0.04 : 0);
  const error = timing / 215;
  const contact = skill(g, side, bat, "contact");
  const slugging = skill(g, side, bat, "power");
  const command = skill(g, 1 - side, arm, "control");
  const stuff = skill(g, 1 - side, arm, "pitch");
  const bend = skill(g, 1 - side, arm, "break");
  const miss =
    0.135 +
    0.05 * stuff -
    0.05 * contact +
    (!p.strike ? 0.27 : 0) +
    (p.type === "패스트볼" ? 0 : 0.035 + 0.045 * bend) +
    error ** 3 -
    p.fatigue +
    whiffQuirks;
  let outcome, ball;
  if (action === "take") outcome = p.strike ? "스트라이크" : "볼";
  else if (random() < clamp(miss, 0.03, 1)) outcome = "스트라이크";
  else if (random() < 0.34 + error * 0.15) outcome = "파울";
  else {
    const chance =
      0.355 +
      0.038 * contact -
      0.034 * stuff -
      (p.strike ? 0.015 * command : 0) +
      p.fatigue +
      growth +
      hitQuirks +
      (p.aimed && p.strike ? 0.044 : 0) +
      (p.strike ? 0 : -0.15) +
      0.085 -
      0.22 * error;
    const quality = clamp(chance, 0.08, 0.68);
    const hr =
      0.0827 *
      Math.exp(0.55 * slugging - 0.25 * stuff) *
      (hasQuirk(bat, "slugger") ? 1.15 : 1) *
      (hasQuirk(arm, "grounded") ? 0.8 : 1);
    const { bats } = currentHands(g);
    const homer = random() < quality * hr;
    ball = battedBall(
      {
        homer,
        solid: homer || random() < solidShare(quality),
        bats,
        power: slugging,
        // Early swings pull the ball.
        pull: clamp(-(p.offset ?? 0) / 100, -1, 1),
      },
      random,
    );
  }

  return Object.assign(apply(g, outcome, ball, random, film), {
    swung: action !== "take",
  });
}

// Old saves may stop between the contact and the play.
export function playPending(g, random = Math.random) {
  if (!g.pending || g.over) return;
  const { outcome, ...info } = g.pending;
  g.pending = null;
  const homer = outcome === "홈런";
  const solid = homer || !["땅볼", "뜬공"].includes(outcome);
  const { bats } = currentHands(g);
  const ball = battedBall({ homer, solid, bats, power: 0 }, random);
  return Object.assign(apply(g, null, ball, random), info);
}

// Settle a pitch. A ball put in play has no result until it has been fielded.
export function apply(g, result, ball, random = Math.random, film) {
  if (g.over || g.pending) return;
  const { side, bat, inning } = matchup(g);
  g.pitches[1 - side]++;
  let ended = true;
  if (result === "볼") {
    if (++g.balls === 4) result = "볼넷";
    else ended = false;
  } else if (result === "파울") {
    g.strikes = Math.min(2, g.strikes + 1);
    ended = false;
  } else if (result === "스트라이크") {
    if (++g.strikes === 3) result = "삼진";
    else ended = false;
  }
  const event = {
    inning,
    side,
    batterId: bat.id,
    name: bat.name,
    result,
    scored: 0,
    ended,
  };
  if (ended) {
    g.balls = g.strikes = 0;
    if (result === "볼넷" || result === "데드볼") {
      let moving = bat;
      for (let i = 0; moving && i < 3; i++) {
        const previous = g.bases[i];
        g.bases[i] = moving;
        moving = previous;
      }
      if (moving) event.scored++;
    } else if (result === "삼진") g.outs++;
    else {
      Object.assign(event, fieldPlay(g, ball, random, film));
    }
    g.order[side] = (g.order[side] + 1) % 9;
  }
  finish(g, event);
  return event;
}

function finish(g, event) {
  const { side, inning, scored } = event;
  event.pitcherId = pitcher(g, 1 - side).id;
  g.runs[side] += scored;
  g.lines[side][inning - 1] += scored;
  if (inning >= g.innings && g.runs[1] > g.runs[0] && (side || g.outs === 3))
    g.over = true;
  if (g.outs === 3 && !g.over) {
    if (
      side &&
      inning >= g.innings &&
      (g.runs[0] !== g.runs[1] || inning === g.innings + 3)
    )
      g.over = true;
    else {
      g.half++;
      g.lines[1 - side].push(0);
      g.outs = g.strikes = g.balls = 0;
      g.bases.fill(null);
    }
  }
  g.log.unshift(event);
  if (g.half % 2 === 0 && !g.growth) manageBullpen(g);
}

function manageBullpen(g) {
  const side = 1 - (g.half % 2);
  if (
    g.over ||
    g.pending ||
    g.balls ||
    g.strikes ||
    pitchCount(g, side) < pitchLimit(g, side)
  )
    return;
  const next = available(g, side)[0];
  if (next != null) relieve(g, next);
}

export function simulateStep(g) {
  if (g.over || g.pending) return;
  if (g.half % 2 === 1) manageBullpen(g);
  return resolve(g, pitch(g));
}

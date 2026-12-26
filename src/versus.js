import { drills, maxLevel } from "./abilities.js";
import { clubs, positions, relieve, rotate, seat } from "./deck.js";
import { game } from "./engine.js";
import { parallelSteps, parallels } from "./parallel.js";
import { movement } from "./pitches.js";
import { keyOf } from "./scout.js";
import { restoreGame } from "./storage.js";
// An online match between two browsers. The pitcher sends each pitch with a
// seed and the batter answers with the swing, so that both can work out the
// same play without waiting for its result.

// Raise this whenever the messages or the rules change.
const version = 1;

function check(valid) {
  if (!valid) throw Error("상대와 게임 버전이 다릅니다.");
}
const whole = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;

export function writeEntry(club, team, progress, account) {
  return {
    version,
    club,
    team: team.map((c) => [keyOf(c), c.slot]),
    training: progress.levels,
    parallels: parallels(team, account),
  };
}
// What the other browser sends ends up on the page, so accept only known values.
export function readEntry(data, players) {
  check(data?.version === version && Object.hasOwn(clubs, data.club));
  check(Array.isArray(data.team) && data.team.length === 18);
  const team = data.team.map(([key, slot], i) => {
    const card = players.find((c) => keyOf(c) === key);
    check(card?.role === (i < 9 ? "H" : "P"));
    return positions.includes(slot) ? { ...card, slot } : card;
  });
  const training = {},
    grown = {};
  for (const [key] of drills) {
    check(whole(data.training?.[key], maxLevel));
    training[key] = data.training[key];
  }
  for (const c of team) {
    const level = data.parallels?.[keyOf(c)] ?? 0;
    check(whole(level, parallelSteps.length));
    grown[keyOf(c)] = level;
  }
  return { club: data.club, team, training, parallels: grown };
}

function readPitch(p) {
  check(Object.hasOwn(movement, p?.type) && typeof p.strike === "boolean");
  for (const key of ["x", "y", "duration", "breakScale", "fatigue"])
    check(Number.isFinite(p[key]));
  return p;
}

// The same seed gives the same draws in both browsers.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const shared =
  "half balls strikes outs order pitches relief runs hits errors lines over";
function writeState(g) {
  const state = Object.fromEntries(shared.split(" ").map((k) => [k, g[k]]));
  state.bases = g.bases.map((c) => c?.id ?? null);
  state.last = g.log[0];
  return state;
}
// Browsers may round differently in the last digit, which could in theory turn
// a play around. The batter's version of it stands.
function adopt(g, state, players) {
  if (JSON.stringify(writeState(g)) === JSON.stringify(state)) return;
  const { bases, last, ...rest } = state;
  check(
    Object.values(last).every((v) =>
      typeof v === "string"
        ? !/[<>&"]/.test(v)
        : ["number", "boolean"].includes(typeof v),
    ),
  );
  const next = restoreGame(
    {
      ...g,
      ...Object.fromEntries(shared.split(" ").map((k) => [k, rest[k]])),
      bases: bases.map((id) => id && { role: "H", id }),
      log: [last, ...g.log.slice(1)],
    },
    players,
  );
  Object.assign(g, next);
}

// Events in `on`: begin(g, names), play(p, random), swing(offset), update()
// and closed().
export function createMatch(link, { sides, innings }, players, on) {
  let g,
    round = 0,
    // Plays shown so far, here and in the other browser.
    plays = 0,
    rival = null,
    // A pitch on its way to the other browser.
    thrown = null,
    closed = false;
  const again = { mine: false, rival: false };

  function begin() {
    // The clubs take turns batting first, and starters take turns as well.
    const order = round % 2 ? [sides[1], sides[0]] : sides;
    g = game(
      order.map((s) => s.team),
      innings,
    );
    g.growth = order.map(({ training, parallels }) => ({
      training,
      parallels,
    }));
    g.seat = (link.hosting ? 0 : 1) ^ (round % 2);
    round++;
    for (const s of sides) [s.team] = rotate([s.team]);
    plays = 0;
    rival = thrown = null;
    again.mine = again.rival = false;
    on.begin(
      g,
      order.map((s) => s.club),
    );
    link.send({ type: "ready", plays });
  }
  const ready = () => !closed && !thrown && rival?.plays === plays;
  // Take over the batter's result once both have seen the play.
  function settle() {
    if (!ready() || !rival.state) return;
    adopt(g, rival.state, players);
    rival.state = null;
  }
  const receive = {
    ready({ plays: shown, state }) {
      rival = { plays: shown, state };
      settle();
      on.update();
    },
    pitch({ p, seed }) {
      check(g.half % 2 === seat(g) && whole(seed, 2 ** 32));
      readPitch(p);
      // Hold the pitch until the batter is looking.
      const show = () => {
        if (closed) return;
        link.send({ type: "windup" });
        on.play(p, seeded(seed));
      };
      if (!document.hidden) show();
      else document.addEventListener("visibilitychange", show, { once: true });
    },
    // The batter's clock has started. Starting ours now shows the swing on time.
    windup() {
      check(thrown);
      const { p, seed } = thrown;
      thrown = null;
      on.play(p, seeded(seed));
    },
    swing({ offset }) {
      check(offset === null || Number.isSafeInteger(offset));
      on.swing(offset);
    },
    relieve({ slot }) {
      check(g.half % 2 === seat(g) && relieve(g, slot));
      on.update();
    },
    again() {
      check(g.over);
      again.rival = true;
      if (again.mine) begin();
      else on.update();
    },
  };
  function end() {
    closed = true;
    on.closed();
  }
  link.on = {
    message(data) {
      try {
        check(Object.hasOwn(receive, data?.type));
        receive[data.type](data);
      } catch (error) {
        console.error(error);
        link.close("left");
      }
    },
    closed: end,
  };

  return {
    begin,
    // Whether the other browser is ready for the next pitch.
    get ready() {
      return ready();
    },
    get closed() {
      return closed;
    },
    again,
    throwPitch(p) {
      const seed = Math.floor(Math.random() * 2 ** 32);
      thrown = { p, seed };
      link.send({ type: "pitch", p, seed });
    },
    // An offset of null lets the pitch go by.
    swing: (offset) => link.send({ type: "swing", offset }),
    relieve(slot) {
      if (!ready() || !relieve(g, slot)) return false;
      link.send({ type: "relieve", slot });
      return true;
    },
    // This browser has finished showing a play.
    shown(batting) {
      plays++;
      link.send({
        type: "ready",
        plays,
        state: batting ? writeState(g) : undefined,
      });
      settle();
    },
    rematch() {
      if (closed || again.mine) return;
      again.mine = true;
      link.send({ type: "again" });
      if (again.rival) begin();
    },
    leave() {
      closed = true;
      link.close();
    },
  };
}

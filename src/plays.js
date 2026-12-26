import { defense } from "./deck.js";
import { alignment, posts } from "./diamond.js";
import { playBall } from "./inplay.js";
import { hasQuirk } from "./quirks.js";
import { skill } from "./balance.js";
// Bases use zero-based indices. Destination 3 is home.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const baseName = ["1루", "2루", "3루", "홈"];
// Runners belong to the batting side and fielders to the other one.
export function speed(runner, g) {
  return clamp(0.52 + 0.2 * skill(g, g.half % 2, runner, "running"), 0.3, 0.84);
}

// Pitchers field too, but only position players have a fielding rating.
export function fielding(team, g) {
  const fielders = team.filter((c) => c.role !== "P");
  const total = fielders.reduce(
    (sum, c) => sum + skill(g, 1 - (g.half % 2), c, "defense"),
    0,
  );
  return total / (fielders.length || 1);
}
export const errorChance = (team, g) =>
  clamp(
    0.026 -
      0.014 * fielding(team, g) -
      0.0015 * team.filter((c) => hasQuirk(c, "glove")).length,
    0.006,
    0.055,
  );

// Put a batted ball in play and record what came of it.
export function fieldPlay(g, ball, random, film) {
  const side = g.half % 2,
    bat = g.teams[side][g.order[side]];
  const team = defense(g, 1 - side);
  const fielders = alignment(g.bases).map(([x, z], i) => {
    const card = team.find((c) => c.slot === posts[i]);
    return { x, z, skill: card ? skill(g, 1 - side, card, "defense") : 0 };
  });
  const runners = [...g.bases, null]
    .map((card, base) => card && { card, base, speed: speed(card, g) })
    .filter(Boolean)
    .reverse();
  runners.push({ card: bat, base: -1, speed: speed(bat, g) });
  const last = side === 1 && Math.floor(g.half / 2) + 1 >= g.innings;
  const play = playBall(
    {
      ball,
      outs: g.outs,
      runners,
      fielders,
      slips: errorChance(team, g),
      winning: last ? g.runs[0] - g.runs[1] + 1 : Infinity,
    },
    random,
    film,
  );
  const verdict = judge(play, ball, g.outs);
  g.outs += play.outs.length;
  g.bases = play.bases;
  if (verdict.hit) g.hits[side]++;
  if (verdict.error) g.errors[1 - side]++;
  if (film) Object.assign(film, play);
  return { ...verdict, scored: play.scored.length };
}

const hitNames = ["안타", "2루타", "3루타", "홈런"];
// Name the play the way a scorer would.
function judge(play, ball, before) {
  const { type } = ball;
  if (ball.homer) return { result: "홈런", contact: "홈런", hit: true };
  const { batter, outs, caught, by } = play;
  const post = posts[by];
  const count = outs.length;
  const others = outs.filter((o) => o.r !== batter);
  if (caught) {
    if (count > 1) return { result: type + " 병살", contact: type };
    const sacrifice = play.scored.length && before < 2;
    return {
      result: sacrifice ? "희생플라이" : post + " " + type,
      contact: type,
    };
  }
  const retired = outs.some((o) => o.r === batter && o.base === 0);
  if (count > 1 && (retired || others.length > 1))
    return { result: count > 2 ? "삼중살" : "병살타", contact: type };
  if (retired) return { result: post + " 땅볼", contact: type };
  const force = others.find((o) => o.how === "force");
  if (force)
    return {
      result:
        force.base === 3 ? "홈 포스 아웃" : baseName[force.base] + " 포스 아웃",
      contact: type,
    };
  if (play.slipped) return { result: "수비 실책", contact: type, error: true };
  if (play.passedUp)
    return {
      result: others.some((o) => o.base === 3) ? "홈 태그 아웃" : "야수선택",
      contact: type,
    };
  // The inning ended on another runner before the batter could be judged.
  if (batter.at < 0 && by > 2)
    return {
      result: baseName[others[0]?.base ?? 0] + " 태그 아웃",
      contact: type,
    };
  const contact =
    hitNames[Math.max(0, Math.min(batter.credit ?? batter.at, batter.at))];
  const label = contact === "안타" && by > 2 ? "내야 안타" : contact;
  return { result: label + (count ? " 주루사" : ""), contact, hit: true };
}

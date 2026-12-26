// Cards grow with what they do on the field.
export const parallelSteps = [50, 150, 300, 500, 800];
export const parallelBonus = 0.008;
export const parallelLevel = (pxp = 0) =>
  parallelSteps.filter((n) => pxp >= n).length;

export function parallels(team, account) {
  return Object.fromEntries(
    team
      .map((c) => [c.role + c.id, parallelLevel(account.pxp[c.role + c.id])])
      .filter(([, level]) => level > 0),
  );
}

// The CPU's cards never grow. In an online match both sides bring their own.
export function parallelOf(g, side, card) {
  const levels = g.growth ? g.growth[side].parallels : side ? null : g.parallels;
  return levels?.[card.role + card.id] ?? 0;
}

const hitValue = { 1: 10, 2: 15, 3: 20, 4: 30 };
const bases = (e) =>
  ({ "2루타": 2, "3루타": 3, 홈런: 4 })[e.contact ?? e.result] ?? 1;

// PXP only rises. The separate score also counts what a pitcher gave up.
export function tally(g, side) {
  const rows = new Map();
  function row(key) {
    if (!rows.has(key))
      rows.set(key, { key, pa: 0, h: 0, hr: 0, k: 0, outs: 0, pxp: 0, score: 0 });
    return rows.get(key);
  }
  for (const e of g.log) {
    if (!e.ended) continue;
    const walk = e.result === "볼넷" || e.result === "데드볼";
    if (e.side === side && e.batterId != null) {
      const r = row("H" + e.batterId);
      const gain =
        (e.hit ? hitValue[bases(e)] : walk ? 5 : 0) + 8 * e.scored;
      r.pa++;
      r.h += Number(!!e.hit);
      r.hr += Number(e.result === "홈런");
      r.pxp += gain;
      r.score += gain;
    } else if (e.side !== side && e.pitcherId != null) {
      const r = row("P" + e.pitcherId);
      const out = !e.hit && !walk && e.result !== "수비 실책";
      const gain = e.result === "삼진" ? 8 : out ? 4 : 0;
      r.k += Number(e.result === "삼진");
      r.outs += Number(out);
      r.h += Number(!!e.hit);
      r.pxp += gain;
      r.score += gain - (e.hit ? 6 : 0) - 8 * e.scored;
    }
  }
  return [...rows.values()];
}

export function gameMvp(g) {
  const sides =
    g.runs[0] === g.runs[1] ? [0, 1] : [g.runs[0] > g.runs[1] ? 0 : 1];
  return sides
    .flatMap((side) => tally(g, side))
    .sort((a, b) => b.score - a.score)[0];
}

export function gameXp(g) {
  const mine = tally(g, 0);
  const sum = (role, key) =>
    mine
      .filter((r) => r.key[0] === role)
      .reduce((total, r) => total + r[key], 0);
  const base =
    (100 * g.innings) / 3 +
    (g.runs[0] > g.runs[1] ? 100 : 0) +
    10 * g.hits[0] +
    30 * sum("H", "hr") +
    10 * sum("P", "k");
  return Math.round(base);
}

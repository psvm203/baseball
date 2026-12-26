import { currentClub } from "./clubs.js";

export { clubs } from "./league.js";
export const positions = [
  "중견수",
  "2루수",
  "우익수",
  "1루수",
  "3루수",
  "좌익수",
  "유격수",
  "포수",
  "지명타자",
];
export const stars = (overall) => Math.min(5, 1 + Math.floor(overall / 20));
export function topPitchingStat({ w, sv, hold }) {
  if (sv >= hold && sv >= w) return ["세이브", sv];
  return hold >= w ? ["홀드", hold] : ["승리", w];
}
// Some historical seasons report zero WHIP even with hits and walks.
export function whip(c) {
  return c.outs
    ? (Math.round(((c.h + c.bb) * 300) / c.outs) / 100).toFixed(2)
    : "–";
}
export function matchupStats(c) {
  if (c.role === "H") {
    const rate = (value) => value.replace(/^0\./, ".");
    return [
      ["타율", rate(c.avg)],
      ["출루율", rate(c.obp)],
      ["장타율", rate(c.slg)],
      c.sb > c.hr ? ["도루", c.sb] : ["홈런", c.hr],
    ];
  }
  return [
    ["ERA", c.era],
    ["WHIP", whip(c)],
    ["삼진", c.so],
    topPitchingStat(c),
  ];
}
export const isStarter = (c) =>
  c.starts != null ? c.starts * 2 >= c.games : c.outs >= 12 * c.games;
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function deck(cards, club, existing = [], { min, max } = { min: 1, max: 3 }) {
  const pool = cards.filter(
    (c) =>
      stars(c.overall) <= max &&
      (club == null || currentClub(c.club) === club) &&
      (c.role === "H" ? c.avg : c.era) !== "-",
  );
  const team = [...existing];
  const used = new Set(team.map((c) => c.id));
  function draw(matches) {
    const open = pool.filter((c) => !used.has(c.id) && matches(c));
    // Some clubs lack top players at a position, so settle for the next tier.
    let card;
    for (let floor = min; !card && floor > 0; floor--)
      card = pick(open.filter((c) => stars(c.overall) >= floor));
    if (!card) throw Error("선수 풀 부족, " + club + " " + team.length);
    used.add(card.id);
    return card;
  }
  for (const pos of positions.slice(team.length)) {
    const c = draw(
      (c) => c.role === "H" && (pos === "지명타자" || c.pos === pos),
    );
    team.push({ ...c, slot: pos });
  }
  while (team.length < 18) {
    const starter = team.length < 14;
    team.push(draw((c) => c.role === "P" && isStarter(c) === starter));
  }
  return team;
}

export function slotName(c, i) {
  if (i < 9) return c.slot ?? c.pos ?? "타자";
  return i < 14 ? `선발 ${i - 8}` : `불펜 ${i - 13}`;
}

export function pitcher(g, side) {
  return g.teams[side][g.relief[side].at(-1)?.slot ?? 9];
}

// The local player's side: the visitors, except for one side of an online match.
export const seat = (g) => g.seat ?? 0;
export const atBat = (g) => g.half % 2 === seat(g);

export function pitchCount(g, side) {
  return g.pitches[side] - (g.relief[side].at(-1)?.start ?? 0);
}

export function available(g, side) {
  return [14, 15, 16, 17].filter(
    (i) => g.teams[side][i] && !g.relief[side].some((r) => r.slot === i),
  );
}

export function relieve(g, slot) {
  const side = 1 - (g.half % 2);
  if (g.over || g.pending || !available(g, side).includes(slot)) return false;
  g.relief[side].push({ slot, start: g.pitches[side] });
  return true;
}

export function defense(g, side) {
  const fielders = g.teams[side]
    .slice(0, 9)
    .filter((c) => c.slot !== "지명타자");
  return [...fielders, pitcher(g, side)];
}

export function rotate(teams) {
  return teams.map((t) => [
    ...t.slice(0, 9),
    ...t.slice(10, 14),
    t[9],
    ...t.slice(14),
  ]);
}

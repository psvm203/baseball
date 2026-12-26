// STATIZ does not track physical break in the basic season table.
const breakingScore = (c) => c.so / (c.bf + 100);

// STATIZ season totals. Extra opportunities in rate denominators reduce
// the influence of short seasons and one-appearance records.
export const abilities = {
  H: [
    ["contact", "컨택", (c) => (c.h + 0.15 * (c.ab - c.so)) / (c.ab + 100)],
    ["power", "파워", (c) => (c.tb - c.h + c.hr) / (c.ab + 100)],
    ["defense", "수비", (c) => c.dWAR ?? 0],
    ["running", "주루", (c) => (c.sb - c.cs + 2 * c.triple) / (c.pa + 150)],
  ],
  P: [
    ["control", "제구", (c) => (c.bf - c.bb) / (c.bf + 30)],
    ["pitch", "구위", (c) => (c.so + c.bf - c.h - 2 * c.hr) / (c.bf + 80)],
    ["break", "변화", breakingScore],
    ["stamina", "체력", (c) => c.outs],
  ],
};

export const maxLevel = 5;
export const pointsPerLevel = 6;
export const maxBonus = maxLevel * pointsPerLevel;
export const drills = Object.values(abilities).flat();

// Equal records share the first rank in their group. Reserve 100 for leaders.
function percentileRanks(values) {
  const sorted = values.sort((a, b) => a - b);
  const ranks = new Map();
  const best = sorted.at(-1);
  sorted.forEach((value, i) => {
    if (!ranks.has(value))
      ranks.set(
        value,
        value === best ? 100 : Math.floor((100 * i) / (sorted.length - 1)),
      );
  });
  return ranks;
}

const ratings = new Map();
export function registerRatings(book) {
  ratings.clear();
  for (const [role, metrics] of Object.entries(abilities)) {
    const cards = book.filter((c) => c.role === role);
    const scores = cards.map((c) => metrics.map(([, , score]) => score(c)));
    const ranks = metrics.map((_, i) =>
      percentileRanks(scores.map((row) => row[i])),
    );
    cards.forEach((c, index) => {
      ratings.set(
        role + c.id,
        scores[index].map((v, i) => ranks[i].get(v)),
      );
    });
  }
}

const keys = Object.fromEntries(
  Object.entries(abilities).map(([role, metrics]) => [
    role,
    metrics.map(([key]) => key),
  ]),
);
export function baseRating(card, key) {
  const row = ratings.get(card.role + card.id);
  return row?.[keys[card.role].indexOf(key)] ?? 0;
}
export function abilityRatings(card, levels = {}) {
  return abilities[card.role].map(([key, label]) => {
    const base = baseRating(card, key);
    const bonus = (levels[key] ?? 0) * pointsPerLevel;
    return { key, label, base, bonus, total: base + bonus };
  });
}

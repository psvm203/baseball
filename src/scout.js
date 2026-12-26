import { stars } from "./deck.js";
import { tally } from "./parallel.js";

export const keyOf = (c) => c.role + c.id;
const rates = [66, 30, 3, 1];

export function wallet(saved, cards) {
  const valid = new Set(cards.map(keyOf));
  const owned = Array.isArray(saved?.owned)
    ? [...new Set(saved.owned.filter((k) => valid.has(k)))]
    : [];
  const pxp = Object.fromEntries(
    Object.entries(saved?.pxp ?? {}).filter(
      ([key, n]) => /^[HP]\d+$/.test(key) && Number.isSafeInteger(n) && n > 0,
    ),
  );
  return {
    balls:
      Number.isSafeInteger(saved?.balls) && saved.balls >= 0 ? saved.balls : 1000,
    owned,
    pxp,
  };
}

export function settle(g, account) {
  if (!g.over || g.reward != null) return;
  g.reward = g.runs[0] > g.runs[1] ? 2 : 1;
  account.balls += g.reward;
  for (const { key, pxp } of tally(g, 0))
    if (pxp) account.pxp[key] = (account.pxp[key] ?? 0) + pxp;
}

function candidates(book, account) {
  const owned = new Set(account.owned);
  const groups = rates.map(() => []);
  for (const c of book) {
    if (owned.has(keyOf(c))) continue;
    // One and two stars share the first pool.
    groups[Math.max(0, stars(c.overall) - 2)].push(c);
  }
  return groups;
}
function weights(groups) {
  return groups.map((group, i) => (group.length ? rates[i] : 0));
}
export function pull(book, account, count, rng = Math.random) {
  if (![1, 10].includes(count) || account.balls < count) return [];
  const groups = candidates(book, account);
  if (groups.reduce((n, g) => n + g.length, 0) < count) return [];
  const drawn = [];
  for (let n = 0; n < count; n++) {
    const odds = weights(groups);
    let ticket = rng() * odds.reduce((a, b) => a + b);
    const group = groups[odds.findIndex((w) => (ticket -= w) < 0)];
    const [card] = group.splice(Math.floor(rng() * group.length), 1);
    drawn.push(card);
  }
  account.balls -= count;
  account.owned.push(...drawn.map(keyOf));
  return drawn;
}

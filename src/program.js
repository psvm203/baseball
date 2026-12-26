import { stars } from "./deck.js";

const keyOf = (c) => c.role + c.id;

// Ten tiers make a chapter. Chapters repeat, so late games still pay out.
export const tierXp = 300;
export const chapter = [
  { balls: 2 },
  { points: 3 },
  { balls: 3 },
  { points: 5 },
  { stars: 4 },
  { balls: 3 },
  { points: 5 },
  { balls: 5 },
  { points: 8 },
  { stars: 5 },
];
export const emptyPick = 10;
export function rewardLabel(r) {
  if (r.stars) return `${r.stars}성 선수 선택`;
  return r.balls ? `골든볼 ${r.balls}개` : `구단 포인트 ${r.points}P`;
}
export const reached = (data) => Math.floor(data.xp / tierXp);
export const nextReward = (data) => chapter[data.tiers % chapter.length];

// The offer depends on the tier, so reopening the menu cannot reroll it.
export function offers(book, account, data) {
  const { stars: rank } = nextReward(data);
  if (!rank) return [];
  const owned = new Set(account.owned);
  const pool = book.filter(
    (c) => stars(c.overall) === rank && !owned.has(keyOf(c)),
  );
  const found = [];
  let seed = (data.tiers + 1) * 2654435761;
  while (found.length < 3 && pool.length) {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 1013904223) >>> 0;
    found.push(...pool.splice(seed % pool.length, 1));
  }
  return found;
}

export function claimTier(data, account, book, key) {
  if (data.tiers >= reached(data)) return false;
  const reward = nextReward(data);
  if (reward.stars) {
    const cards = offers(book, account, data);
    if (cards.length) {
      if (!cards.some((c) => keyOf(c) === key)) return false;
      account.owned.push(key);
    } else account.balls += emptyPick;
  }
  account.balls += reward.balls ?? 0;
  data.points += reward.points ?? 0;
  data.tiers++;
  return true;
}

import { baseRating, pointsPerLevel } from "./abilities.js";

// Every play is decided by the ratings shown on the card: base plus training.
// The CPU club, side 1, trains every ability to the same level for the season.
// In an online match each club brings its own training.
export function rating(g, side, card, key) {
  const levels =
    (g.growth
      ? g.growth[side].training[key]
      : side === 0
        ? g.training?.[key]
        : g.rivalLevel) ?? 0;
  return baseRating(card, key) + levels * pointsPerLevel;
}

// 0, 50 and 100 points give -1, 0 and 1. Training can push a star past 1.
export function skill(g, side, card, key) {
  return (rating(g, side, card, key) - 50) / 50;
}

// Shorter games shorten each outing, so stamina matters at any length.
const outing = { 3: 0.5, 6: 0.75, 9: 1 };
export const outingScale = (g) => outing[g.innings] ?? 1;
export function staminaLimit(g, side, card, relief, bonus = 0) {
  const points = rating(g, side, card, "stamina");
  const pitches = relief ? 16 + points * 0.2 : 60 + points * 0.4;
  return Math.round((pitches + bonus) * outingScale(g));
}

// How far an aimed pitch may drift, in half strike zones (one standard deviation).
export const commandSpread = (level) => Math.max(0.05, 0.2 - 0.12 * level);

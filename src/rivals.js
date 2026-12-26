// CPU clubs recruit better players and train harder every season.
// Training levels use the same points per level as the player's club.
const growth = [
  { min: 1, max: 3, level: 0 },
  { min: 1, max: 4, level: 1 },
  { min: 2, max: 4, level: 2 },
  { min: 2, max: 5, level: 3 },
  { min: 3, max: 5, level: 4 },
  { min: 3, max: 5, level: 5 },
  { min: 4, max: 5, level: 5 },
];
export const rivalStrength = (season) =>
  growth[Math.min(season, growth.length) - 1];
export const peakSeason = growth.length;

import rankings from "./pitch-rankings.json" with { type: "json" };

import { historical } from "./league.js";
export function repertoire(arm) {
  const recorded = arm.pitches ?? rankings[arm.id] ?? historical[arm.id] ?? [];
  const types = ["패스트볼", ...recorded];
  for (const type of ["슬라이더", "포크", "체인지업"]) {
    if (types.length === 4) break;
    if (!types.includes(type)) types.push(type);
  }
  return types;
}

// Mirror the release and break around the aim line, never the selected target.
export function lateralPitch(p, throws, u, release, bendScale) {
  const bend = Math.sin(Math.PI * u) * movement[p.type].x * (p.breakScale ?? 1);
  return throws * (-release * (1 - u) - bendScale * bend);
}

export function verticalPitch(p, u) {
  return Math.sin(Math.PI * u) * movement[p.type].y * (p.breakScale ?? 1);
}

// Game timing (ms) and lateral / vertical arc in the 3D field's coordinates.
export const movement = {
  패스트볼: { duration: 790, x: 0, y: 0.36, turns: -3.4, tilt: 8 },
  투심: { duration: 815, x: -0.34, y: 0.43, turns: -2.9, tilt: -33 },
  커터: { duration: 850, x: 0.32, y: 0.4, turns: -3.1, tilt: 27 },
  싱커: { duration: 870, x: -0.43, y: 0.57, turns: -2.6, tilt: -48 },
  슬라이더: { duration: 930, x: 0.77, y: 0.36, turns: -3.2, tilt: 68 },
  스위퍼: { duration: 970, x: 0.96, y: 0.46, turns: -3.5, tilt: 84 },
  포크: { duration: 960, x: 0.04, y: 0.79, turns: -0.85, tilt: 14 },
  반포크볼: { duration: 910, x: 0.04, y: 0.68, turns: -1.45, tilt: 12 },
  팜볼: { duration: 1090, x: -0.09, y: 0.74, turns: -1.15, tilt: -24 },
  슬러브: { duration: 1010, x: 0.65, y: 0.72, turns: 3.1, tilt: -45 },
  체인지업: { duration: 1060, x: -0.18, y: 0.65, turns: -1.95, tilt: -39 },
  커브: { duration: 1120, x: 0.29, y: 0.98, turns: 3.35, tilt: -17 },
  너클볼: { duration: 1160, x: -0.12, y: 0.74, turns: -0.16, tilt: -52 },
};

// Visual turns per flight, slowed enough to read the stitches at game scale.
// Rotate around a fixed tilted axis. Only the tilt mirrors for lefties.
export function pitchSpin(type, throws, progress, reduced) {
  const { turns, tilt } = movement[type];
  return {
    angle: Math.PI / 2 + progress * turns * Math.PI * 2 * (reduced ? 0.2 : 1),
    tilt: (throws * tilt * Math.PI) / 180,
  };
}

// The stadium's X/Z plane, with home at the origin and center field toward -Z.
export const bags = [
  [15, -15],
  [0, -30],
  [-15, -15],
  [0, 0],
];
export const leg = Math.hypot(15, 15);
// The outfield fence is an arc around home.
export const fence = 63.2;

// Ordered LF, CF, RF, SS, 2B, 3B, 1B, P, C.
export const fielders = [
  [-26, -41],
  [0, -49],
  [26, -41],
  [-8.5, -28],
  [8.5, -28],
  [-14.5, -20.5],
  [14.5, -20.5],
  [0, -13],
  [0, 1.75],
];
export const posts = [
  "좌익수",
  "중견수",
  "우익수",
  "유격수",
  "2루수",
  "3루수",
  "1루수",
  "투수",
  "포수",
];
// The first baseman holds a lone runner on the bag, and the middle infielders
// pinch in for the double play.
export function alignment([first, second]) {
  if (!first) return fielders;
  return fielders.map(([x, z], i) => {
    if (i === 6 && !second) return [13.4, -16.2];
    if (i === 3 || i === 4) return [x * 0.88, z + 1.2];
    return [x, z];
  });
}

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
// Runners count bases from the batter's box (-1) to home (3).
export function basePath(s) {
  const t = clamp(s, -1, 3);
  const i = Math.min(2, Math.floor(t));
  const [ax, az] = bags[(i + 4) % 4],
    [bx, bz] = bags[i + 1];
  return [ax + (bx - ax) * (t - i), az + (bz - az) * (t - i)];
}

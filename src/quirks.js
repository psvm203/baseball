// Quirks come from the card's peak season, so both teams play by the same rules.
// Each has a qualifying mark and an elite mark (the top tenth of qualifiers).
// Rates where lower is better are negated so that a larger value always wins.
export const quirks = [
  ["slugger", "H", "거포", "홈런 확률 15% 증가", (c) => c.hr / c.pa, 0.045, 0.079],
  ["clutch", "H", "해결사", "득점권에서 안타 확률 증가", (c) => c.rbi / c.pa, 0.16, 0.215],
  ["eye", "H", "매의 눈", "존 밖 공에 헛스윙 감소", (c) => c.bb / c.pa, 0.13, 0.184],
  [
    "contact",
    "H",
    "커트 장인",
    "2스트라이크에서 헛스윙 감소",
    (c) => (c.so / c.pa <= 0.1 ? Number(c.avg) : 0),
    0.3,
    0.352,
  ],
  ["glove", "H", "황금 장갑", "팀 실책 확률 감소", (c) => c.dWAR, 0.8, 1.56],
  ["strikeout", "P", "닥터 K", "2스트라이크에서 헛스윙 유도 증가", (c) => c.so / c.bf, 0.23, 0.298],
  ["corner", "P", "칼날 제구", "존 가장자리 공의 피안타 확률 감소", (c) => -c.bb / c.bf, -0.055, -0.037],
  [
    "escape",
    "P",
    "위기관리",
    "득점권에서 피안타 확률 감소",
    (c) => (-(c.h + c.bb) * 3) / c.outs,
    -1.1,
    -0.898,
  ],
  [
    "closer",
    "P",
    "뒷문 단속",
    "마지막 정규 이닝부터 헛스윙 유도 증가",
    (c) => Math.max(c.sv, c.hold),
    20,
    36,
  ],
  ["workhorse", "P", "철완", "선발 투구 수 한도 10구 증가", (c) => c.outs, 510, 699],
  ["grounded", "P", "장타 억제", "피홈런 확률 20% 감소", (c) => -c.hr / c.bf, -0.01, -0.004],
].map(([id, role, label, note, value, mark, elite]) => ({
  id,
  role,
  label,
  note,
  strength: (c) => (value(c) - mark) / (elite - mark),
}));

const cache = new WeakMap();
// A card keeps only its most outstanding quirk.
// Short seasons make rates meaningless, so small samples earn none.
export function quirkOf(c) {
  if (cache.has(c)) return cache.get(c);
  let found;
  let best = 0;
  if ((c.role === "H" ? c.pa : c.bf) >= 200) {
    for (const quirk of quirks) {
      if (quirk.role !== c.role) continue;
      const strength = quirk.strength(c);
      if (strength >= best && (!found || strength > best)) {
        found = quirk;
        best = strength;
      }
    }
  }
  cache.set(c, found);
  return found;
}
export const hasQuirk = (c, id) => quirkOf(c)?.id === id;

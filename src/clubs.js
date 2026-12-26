// Keep the original season's club on the card. These groups are for browsing,
// including the player transfers after Hyundai and Ssangbangwool disbanded.
const current = new Map([
  ["넥센", "키움"],
  ["우리", "키움"],
  ["히어로즈", "키움"],
  ["현대", "키움"],
  ["태평양", "키움"],
  ["청보", "키움"],
  ["삼미", "키움"],
  ["SK", "SSG"],
  ["쌍방울", "SSG"],
  ["해태", "KIA"],
  ["MBC", "LG"],
  ["OB", "두산"],
  ["빙그레", "한화"],
]);

export const currentClub = (club) => current.get(club) ?? club;

export function clubLabel(club) {
  const name = currentClub(club);
  return name === club ? name : `${club}(현 ${name})`;
}

// Preserve existing searches, including full labels such as 키움(넥센).
export function clubSearchKey(club) {
  const name = currentClub(club);
  return name === club ? name : `${name}(${club})`;
}

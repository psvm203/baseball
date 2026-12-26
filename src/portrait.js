import { stars } from "./deck.js";
import photos from "./photo-index.json" with { type: "json" };

const entry = (c) => photos[c.role + c.id];
export const photoCount = new Set(Object.keys(photos).map((k) => k.slice(1)))
  .size;

export function overall(c) {
  const rank = stars(c.overall);
  return `<span class="ovr${rank === 5 ? " elite" : ""}" aria-label="오버롤 ${c.overall}점">OVR ${c.overall}</span>`;
}

export function portrait(c) {
  const data = entry(c);
  if (!data)
    return `<span class="portrait missing" role="img" aria-label="${c.name} 기본 프로필 (사진 없음)"></span>`;
  const [slot] = data;
  const sheet = Math.floor(slot / 64);
  const x = ((slot % 8) * 100) / 7;
  const y = ((Math.floor(slot / 8) % 8) * 100) / 7;
  return `<span class="portrait" role="img" aria-label="${c.name} 사진" style="background-image:var(--photo-${sheet},url('./faces/${sheet}.webp'));background-position:${x}% ${y}%"></span>`;
}

import profiles from "./hands.json" with { type: "json" };
import { pitcher } from "./deck.js";

export const profile = (card) => card.hand ?? profiles[card.id];

// +1 is right-handed, -1 is left-handed. Both views look out from the catcher.
export function hands(bat, arm) {
  const throws = profile(arm)?.[0] === "좌" ? -1 : 1;
  const registered = profile(bat)?.[2];
  const bats = registered === "양" ? -throws : registered === "좌" ? -1 : 1;
  return { bats, throws };
}

export function currentHands(g) {
  const side = g.half % 2;
  return hands(g.teams[side][g.order[side]], pitcher(g, 1 - side));
}

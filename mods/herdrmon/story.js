// Wallace, the one person with something to tell: he shows how Rayquaza parts Groudon and Kyogre, as often as you ask.
import { hash } from "./shiny.js";

/** `where` is the map he stands on, `look` his picture. */
export const GUIDE = Object.freeze({ id: "rayquaza", where: "sootopolis", look: "wallace", name: "米可利",
  text: "米可利：固拉多與蓋歐卡激烈衝突！\n能讓牠們停下來的，只有烈空坐。" });

/** Wallace on his map, as rivalOn() has a trainer, with GUIDE as `story`. Null elsewhere, and while the art has no picture of him. */
export function storyOn(X, { spaceId, road }) {
  if (road !== GUIDE.where || !X.art.walkers[GUIDE.look]) return null;
  const key = `story:${GUIDE.id}:${spaceId}:${road}`;
  return { key, look: GUIDE.look, roll: hash(`spot:${key}`), story: GUIDE };
}

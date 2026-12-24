// The Badge case behind the terminals: the layout's `main` block shows case/<how many Badges>.png. Herdr keeps a
// picture it has read, so a new Badge is a new file name in the layout and not a new picture under the old name.

import { appHome, layout, readTextFile, writeTextFile } from "herdr";
import { LEAGUE } from "./league.js";
import { BADGES } from "./roster.js";

const CASE = /(\/case\/)\d(\.png")/g;

/** `text`, a layout file, showing `count` Badges. */
export const withBadges = (text, count) => text.replace(CASE, `$1${count}$2`);

let writing = false;
/** Fit the Badge case of the layout on show to the Badges won. Cheap when it already does. */
export function syncBadgeCase(roster) {
  const count = LEAGUE.slice(0, BADGES).filter(({ key }) => roster.gym.badges[key]).length, shown = JSON.stringify(layout() ?? null);
  if (writing || withBadges(shown, count) === shown) return;
  writing = true;
  Promise.all(["herdrmon", "Herdrmon-Emerald"].map(async (name) => {
    const file = `${appHome()}/layouts/${name}.json`, text = await readTextFile(file);
    if (text && withBadges(text, count) !== text) await writeTextFile(file, withBadges(text, count), text);
  })).catch(() => {}).then(() => { writing = false; });
}

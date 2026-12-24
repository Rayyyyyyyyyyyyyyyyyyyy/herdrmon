// The battle screens in the corner of the terminals: one for every session in a battle, in any space, and
// nothing when there is none. Foes come from the shared rolls, as in the World, so both show the same.

import { div, image } from "gpui-kit";
import { shared } from "herdr";
import { P, animOn, clip, customSprite, front, redrawEachTurn, renderAttack, txt } from "./kit.js";
import { pickAttack, turnAt } from "./attacks.js";
import { liveBattles } from "./battle.js";
import { monLabel } from "./editions/pokedex.js";
import { cast, shinyOdds, wildFoe } from "./model.js";
import { ROLLS_KEY, WILD_SEEN_KEY, readRolls } from "./rolls.js";

export const BATTLES_KEY = "herdrmon.battles";
export const BATTLE_ON_KEY = "herdrmon.battleScreen";
export const battleScreenOn = () => shared(BATTLE_ON_KEY) !== false;
const COLUMN = 4; // screens on top of each other before the next column

const bob = (el, top, anim, period) => anim ? el.loop("top", { from: top, to: top + 2, period }) : el;

export default class BattleView {
  init(pr, X, cx) {
    this.X = X;
    this.demo = !!pr.demo;
    if (!this.demo) redrawEachTurn(cx, () => animOn() && battleScreenOn());
  }

  /** `feet` is where the sprite stands, in game pixels from the top; `s` is logical px per game pixel. */
  mon(id, mon, behind, left, feet, s, anim) {
    const X = this.X, art = X.art.mons[mon.species] ?? {}, size = 64 * s, back = behind && (mon.shiny && art.backShiny || art.back);
    const top = Math.round((feet - 64 + ((back ? art.backGap : art.frontGap) ?? 0)) * s);
    const sprite = mon.customFile ? customSprite(mon.customFile, size, false, `${id}-c`)
      : back ? image(`${X.dir}/${back}`).w(size).h(size).flex_none() : front(X, mon.species, size, mon.shiny);
    return bob(div().id(id).absolute().left(left * s).top(top).child(sprite), top, anim, behind ? 700 : 900);
  }

  plate(id, mon, s, line) {
    return div().id(id).absolute().w(104 * s).px(5).py(s > 1 ? 2 : 1).bg("#f8f8d8").border(2).border_color(P.line).rounded(5).flex().flex_col()
      .child(div().flex().items_center().justify_between()
        .child(div().min_w(0).overflow_hidden().child(txt(clip(`${mon.name}${mon.shiny ? " ★" : ""}`, 9), { size: 10.5 * s })))
        .child(txt(`Lv${mon.level}`, { size: 10 * s })))
      .children(line ? [txt(line, { size: 9 * s })] : []);
  }

  screen({ id: key, mon, person, foe, water }, s, anim, turn) {
    const X = this.X, id = `hm-battle-${key}`, art = X.art.battle?.[water ? "water" : "tall_grass"], w = 240 * s, h = 112 * s;
    const mine = mon ? { ...mon, name: monLabel(mon.species) }
      : { ...person, species: person.visualSpecies ?? person.species, name: person.displaySpecies ?? monLabel(person.species) };
    const move = pickAttack(mine.species, mine.customFile, person?.address ?? key, mine.moves, turn);
    return div().id(id).relative().w(w).h(h).flex_none().overflow_hidden().bg("#a8e8b0")
      .children(art ? [image(`${X.dir}/${art.file}`).absolute().left(0).top(0).w(w).h(h)] : [])
      .child(this.mon(`${id}-foe`, foe, false, 144, 70, s, anim))
      .child(this.plate(`${id}-foe-plate`, { ...foe, name: monLabel(foe.species) }, s).left(12 * s).top(14 * s))
      .child(this.mon(`${id}-mine`, mine, true, 32, 112, s, anim))
      .child(this.plate(`${id}-mine-plate`, mine, s, move && `使出 ${move.name}！`).right(6 * s).top(76 * s))
      .children(move ? [div().absolute().left(88 * s).top(30 * s).w(60 * s).h(49 * s).overflow_hidden()
        .children(renderAttack(move, anim, `${id}-attack`, { scale: 1.07 * s, outline: P.line, minSize: 7, minOpacity: 0.4 }))] : []);
  }

  battles(now) {
    const X = this.X;
    if (this.demo) return [{ id: "demo", person: cast(X, { demo: true })[0], foe: { species: "zigzagoon", level: 5 } }];
    const rolls = readRolls(shared(ROLLS_KEY)), seen = shared(WILD_SEEN_KEY), encounters = { rolls, odds: shinyOdds() };
    return liveBattles(cast(X, { rolls, now }), shared(BATTLES_KEY), now, (p) => wildFoe(X, { terrain: "land" }, p, encounters))
      // The World notes only the foes it meets on water.
      .map((battle) => ({ ...battle, water: !battle.mon && !!battle.person && !!seen?.[battle.person.rollKey]
        && seen[battle.person.rollKey].pid === rolls.wild.by[battle.person.rollKey]?.pid }));
  }

  render() {
    const now = Date.now(), list = this.demo || battleScreenOn() ? this.battles(now) : [];
    if (!list.length) return div(); // no size: Herdr shows no float
    const s = list.length > 1 ? 1 : 1.25, anim = !this.demo && animOn(), columns = [];
    for (let i = 0; i < list.length; i += COLUMN) columns.push(list.slice(i, i + COLUMN));
    return div().id("hm-battles").flex().flex_row_reverse().gap(4)
      .children(columns.map((column) => div().flex().flex_col().gap(4).children(column.map((battle) => this.screen(battle, s, anim, turnAt(now))))));
  }
}

// The battle screens in the corner of the terminals: one for every session in a battle, in any space, and
// nothing when there is none. Foes come from the shared rolls, as in the World, so both show the same.

import { div } from "gpui-kit";
import { shared, window } from "herdr";
import { P, animOn, clip, redrawEachTurn, txt } from "./kit.js";
import { TURN_MS, pickAttack, turnAt } from "./attacks.js";
import { FILM_MS, MOVE_MS, filmMs, filmOf } from "./move-films.js";
import { battleScene } from "./battle-scene.js";
import { liveBattles } from "./battle.js";
import { sfx } from "./music.js";
import { monLabel } from "./editions/pokedex.js";
import { cast, shinyOdds, wildFoe } from "./model.js";
import { ROLLS_KEY, WILD_SEEN_KEY, readRolls } from "./rolls.js";

export const BATTLES_KEY = "herdrmon.battles";
export const BATTLE_ON_KEY = "herdrmon.battleScreen";
export const battleScreenOn = () => shared(BATTLE_ON_KEY) !== false;
const COLUMN = 4; // screens on top of each other before the next column

export default class BattleView {
  init(pr, X, cx) {
    this.X = X;
    this.demo = !!pr.demo;
    this.playing = 0; // when the last film on show ends
    this.redraw = () => cx.notify();
    if (!this.demo) redrawEachTurn(cx, () => animOn() && battleScreenOn());
  }

  plate(id, mon, s, line) {
    return div().id(id).absolute().w(104 * s).px(5).py(s > 1 ? 2 : 1).bg("#f8f8d8").border(2).border_color(P.line).rounded(5).flex().flex_col()
      .child(div().flex().items_center().justify_between()
        .child(div().min_w(0).overflow_hidden().child(txt(clip(`${mon.name}${mon.shiny ? " ★" : ""}`, 9), { size: 10.5 * s })))
        .child(txt(`Lv${mon.level}`, { size: 10 * s })))
      .children(line ? [txt(line, { size: 9 * s })] : []);
  }

  screen({ id: key, mon, person, foe, water }, s, anim, now) {
    const X = this.X, id = `hm-battle-${key}`, turn = turnAt(now), maxMs = mon ? MOVE_MS : TURN_MS - 3 * FILM_MS;
    const mine = mon ? { ...mon, name: monLabel(mon.species) }
      : { ...person, species: person.visualSpecies ?? person.species, name: person.displaySpecies ?? monLabel(person.species) };
    const move = pickAttack(mine.species, mine.customFile, person?.address ?? key, mine.moves, turn);
    const film = anim ? filmOf(X, move?.key, () => { this.playing = Date.now() + FILM_MS; this.redraw?.(); }) : null;
    if (film) this.playing = Math.max(this.playing, turn * TURN_MS + filmMs(film, false, maxMs));
    // Only a battle you started is heard: an agent at work fights every turn, for minutes.
    if (mon && film && this.heard !== turn && now % TURN_MS < 400) { this.heard = turn; sfx(`move_${move.key}`); }
    return battleScene(X, { id, place: water ? "water" : "tall_grass", mine, foe, s, anim, play: { move, film, byFoe: false, ms: now % TURN_MS, maxMs } })
      .child(this.plate(`${id}-foe-plate`, { ...foe, name: monLabel(foe.species) }, s).left(12 * s).top(14 * s))
      .child(this.plate(`${id}-mine-plate`, mine, s, move && `使出 ${move.name}！`).right(6 * s).top(76 * s));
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

  render(cx) {
    const now = Date.now(), busy = now < this.playing;
    // Looking up who battles is the costly part: while a film plays, a few times a second will do.
    if (!busy || !this.list || now - this.listAt > 400) { this.list = this.demo || battleScreenOn() ? this.battles(now) : []; this.listAt = now; }
    const list = this.list;
    if (!list.length) return div(); // no size: Herdr shows no float
    const s = list.length > 1 ? 1 : 1.25, anim = !this.demo && animOn(), columns = [];
    for (let i = 0; i < list.length; i += COLUMN) columns.push(list.slice(i, i + COLUMN));
    const el = div().id("hm-battles").flex().flex_row_reverse().gap(4)
      .children(columns.map((column) => div().flex().flex_col().gap(4).children(column.map((battle) => this.screen(battle, s, anim, now)))));
    // Film pictures while one plays and can be seen, else the next turn: a stroll's battle goes on with no agent at work.
    const wait = now < this.playing && window()?.visible !== false ? FILM_MS : TURN_MS - now % TURN_MS;
    // A film just read starts at once, without waiting for the turn.
    if (anim && !(this.wakeAt >= now && this.wakeAt <= now + wait)) { this.wakeAt = now + wait; cx.timer.after(wait, (c) => c.notify()); }
    return el;
  }
}

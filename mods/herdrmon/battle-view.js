// The battle screens in the corner of the terminals: one for every session in a battle, in any space, and
// nothing when there is none. Foes come from the shared rolls, as in the World, so both show the same.

import { div, image } from "gpui-kit";
import { shared, window } from "herdr";
import { P, animOn, cell, clip, customSprite, front, redrawEachTurn, renderAttack, txt } from "./kit.js";
import { TURN_MS, pickAttack, turnAt } from "./attacks.js";
import { FILM_MS, filmOf } from "./move-films.js";
import { liveBattles } from "./battle.js";
import { monLabel } from "./editions/pokedex.js";
import { cast, shinyOdds, wildFoe } from "./model.js";
import { ROLLS_KEY, WILD_SEEN_KEY, readRolls } from "./rolls.js";

export const BATTLES_KEY = "herdrmon.battles";
export const BATTLE_ON_KEY = "herdrmon.battleScreen";
export const battleScreenOn = () => shared(BATTLE_ON_KEY) !== false;
const STRIPS = 16; // of a squeezed sprite
const COLUMN = 4; // screens on top of each other before the next column

const bob = (el, top, anim, period) => anim ? el.loop("top", { from: top, to: top + 2, period }) : el;

export default class BattleView {
  init(pr, X, cx) {
    this.X = X;
    this.demo = !!pr.demo;
    this.playing = 0; // when the last film on show ends
    if (!this.demo) redrawEachTurn(cx, () => animOn() && battleScreenOn());
  }

  /** Empty rows under a sprite, in game pixels. */
  gap(mon, behind) {
    const art = this.X.art.mons[mon.species] ?? {};
    return (behind && (mon.shiny && art.backShiny || art.back) ? art.backGap : art.frontGap) ?? 0;
  }

  /** `feet` is where the sprite stands, in game pixels from the top; `s` is logical px per game pixel. `pose` is where a
   *  film has it: moved by x and y, w × h its size. */
  mon(id, mon, behind, left, feet, s, anim, pose = null) {
    const X = this.X, art = X.art.mons[mon.species] ?? {}, size = 64 * s, back = behind && (mon.shiny && art.backShiny || art.back);
    const gap = this.gap(mon, behind), top = Math.round((feet - 64 + gap) * s);
    const sprite = mon.customFile ? customSprite(mon.customFile, size, false, `${id}-c`)
      : back ? image(`${X.dir}/${back}`).w(size).h(size).flex_none() : front(X, mon.species, size, mon.shiny);
    if (pose) {
      const box = div().id(id).absolute().left(Math.round((left + pose.x) * s)), y = top + Math.round(pose.y * s);
      if (mon.customFile || (pose.w === 1 && pose.h === 1)) return box.top(y).child(sprite);
      // Pictures keep their proportions, so a squeezed one is strips of it, closer together or further apart.
      const file = `${X.dir}/${back || (mon.shiny && art.frontShiny) || art.front}`, w = size * pose.w, part = w / STRIPS, h = size * pose.h / STRIPS;
      return box.top(y + (pose.feet ? 64 - gap : 32) * s * (1 - pose.h)).w(size).h(size)
        .children(Array.from({ length: STRIPS }, (_, i) => div().absolute().left((size - w) / 2).top(i * h).w(w).h(h + 0.5).overflow_hidden()
          .child(image(file).absolute().left(0).top(-i * part).w(w).h(w))));
    }
    return bob(div().id(id).absolute().left(left * s).top(top).child(sprite), top, anim, behind ? 700 : 900);
  }

  /** A film's pictures behind or before the two Pokémon. */
  effects(id, step, behind, s) {
    const X = this.X;
    return step.sprites.flatMap(({ key, frame, x, y, scale, alpha = 1, behind: back = false }, i) => {
      if (back !== behind) return [];
      const name = `${id}-fx-${i}`;
      if (key === "line") return [div().id(name).absolute().left(x * s).top(y * s).w(2 * s).h(12 * s).bg(P.paper).opacity(alpha)];
      const art = X.art.moveFx?.[key];
      if (!art) return [];
      return [cell(X, art.file, art.fw, art.fh, art.frames, frame, name, s * scale).absolute().left((x - art.fw * scale / 2) * s).top((y - art.fh * scale / 2) * s).opacity(alpha)];
    });
  }

  /** A repeating 256 px backdrop, moved by x and y. */
  backdrop(key, x, y, s) {
    const art = this.X.art.backdrops?.[key], from = (v) => ((v % 256) + 256) % 256 - 256;
    return art ? [0, 256].flatMap((dx) => [0, 256].map((dy) => image(`${this.X.dir}/${art.file}`).absolute()
      .left((from(x) + dx) * s).top((from(y) + dy) * s).w(256 * s).h(256 * s))) : [];
  }

  plate(id, mon, s, line) {
    return div().id(id).absolute().w(104 * s).px(5).py(s > 1 ? 2 : 1).bg("#f8f8d8").border(2).border_color(P.line).rounded(5).flex().flex_col()
      .child(div().flex().items_center().justify_between()
        .child(div().min_w(0).overflow_hidden().child(txt(clip(`${mon.name}${mon.shiny ? " ★" : ""}`, 9), { size: 10.5 * s })))
        .child(txt(`Lv${mon.level}`, { size: 10 * s })))
      .children(line ? [txt(line, { size: 9 * s })] : []);
  }

  screen({ id: key, mon, person, foe, water }, s, anim, now) {
    const turn = turnAt(now);
    const X = this.X, id = `hm-battle-${key}`, art = X.art.battle?.[water ? "water" : "tall_grass"], w = 240 * s, h = 112 * s;
    const mine = mon ? { ...mon, name: monLabel(mon.species) }
      : { ...person, species: person.visualSpecies ?? person.species, name: person.displaySpecies ?? monLabel(person.species) };
    const move = pickAttack(mine.species, mine.customFile, person?.address ?? key, mine.moves, turn);
    // Sprites are 64 px high, so their middles are 32 above the feet of the full square.
    const film = anim && X.art.moveFx ? filmOf(move?.key, 80 + this.gap(mine, true), 38 + this.gap(foe, false), TURN_MS - 3 * FILM_MS) : null;
    const step = film?.[Math.floor(now % TURN_MS / FILM_MS)];
    if (step) this.playing = Math.max(this.playing, turn * TURN_MS + film.length * FILM_MS);
    return div().id(id).relative().w(w).h(h).flex_none().overflow_hidden().bg("#a8e8b0")
      .children(art ? [image(`${X.dir}/${art.file}`).absolute().left(0).top(step ? -step.shake * s : 0).w(w).h(h)] : [])
      .children(step?.air != null ? this.backdrop("in_air", 0, -step.air, s) : [])
      .children(step?.dim ? [div().absolute().left(0).top(0).w(w).h(h).bg("#000000").opacity(step.dim)] : [])
      .children(step ? this.effects(id, step, true, s) : [])
      .child(this.mon(`${id}-foe`, foe, false, 144, 70, s, anim, step?.foe))
      .child(this.mon(`${id}-mine`, mine, true, 40, 112, s, anim, step?.me))
      .children(step ? this.effects(id, step, false, s) : [])
      .children(step?.haze ? [div().absolute().left(0).top(0).w(w).h(h).opacity(step.haze.alpha).children(this.backdrop("sandstorm", step.haze.x, step.haze.y, s))] : [])
      .child(this.plate(`${id}-foe-plate`, { ...foe, name: monLabel(foe.species) }, s).left(12 * s).top(14 * s))
      .child(this.plate(`${id}-mine-plate`, mine, s, move && `使出 ${move.name}！`).right(6 * s).top(76 * s))
      .children(move && !film ? [div().absolute().left(88 * s).top(30 * s).w(60 * s).h(49 * s).overflow_hidden()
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
    if (anim && !this.timer) this.timer = cx.timer.after(wait, (c) => { this.timer = null; c.notify(); });
    return el;
  }
}

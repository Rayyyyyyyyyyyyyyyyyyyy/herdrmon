// Emerald's battle screen without its message box, 240 × 112 game pixels: the place, both Pokémon, a move's film.
// The corner battles (battle-view.js) and the Gym battles (pokemon.js) draw with it. `s` is logical px per game pixel.

import { div, image } from "gpui-kit";
import { P, customSprite, front, renderAttack, txt } from "./kit.js";
import { monLabel } from "./editions/pokedex.js";
import { stepOf } from "./move-films.js";
import { AILMENTS } from "./battle.js";
import { expRatio } from "./growth.js";
import { genderMark } from "./party-menu.js";

const STRIPS = 16; // of a squeezed sprite
const MINE = { left: 40, feet: 112 }, FOE = { left: 144, feet: 70 };

const bob = (el, top, anim, period) => anim ? el.loop("top", { from: top, to: top + 2, period }) : el;

function backOf(X, mon) {
  const art = X.art.mons[mon.species] ?? {};
  return mon.shiny && art.backShiny || art.back;
}
/** `el`, a picture of w × h, without its outermost half pixel: enlarged, a line of the picture stored next to it shows there. */
export const trimmed = (el, w, h) => div().relative().w(w).h(h).flex_none()
  .child(div().absolute().left(0.5).top(0.5).w(w - 1).h(h - 1).overflow_hidden().child(div().absolute().left(-0.5).top(-0.5).w(w).h(h).child(el)));
/** Empty rows under a sprite, in game pixels. */
const gapOf = (X, mon, behind) => (behind && backOf(X, mon) ? X.art.mons[mon.species]?.backGap : X.art.mons[mon.species]?.frontGap) ?? 0;

/** A Pokémon at its place, or where `pose` has it: moved by x and y, w × h its size, `sink` px into the ground. */
function monAt(X, id, mon, behind, s, anim, pose) {
  const art = X.art.mons[mon.species] ?? {}, size = 64 * s, back = behind && backOf(X, mon), { left, feet } = behind ? MINE : FOE;
  const gap = gapOf(X, mon, behind), top = Math.round((feet - 64 + gap) * s);
  const sprite = trimmed(mon.customFile ? customSprite(mon.customFile, size, false, `${id}-c`)
    : back ? image(`${X.dir}/${back}`).w(size).h(size).flex_none() : front(X, mon.species, size, mon.shiny), size, size);
  if (!pose) return bob(div().id(id).absolute().left(left * s).top(top).child(sprite), top, anim, behind ? 700 : 900);
  const box = div().id(id).absolute().left(Math.round((left + pose.x) * s)).top(top + Math.round(pose.y * s)).opacity(pose.alpha ?? 1);
  if (pose.sink) return box.w(size).h((64 - gap) * s).overflow_hidden().child(div().absolute().left(0).top(pose.sink * s).child(sprite));
  if (mon.customFile || (pose.w === 1 && pose.h === 1)) return box.child(sprite);
  // Pictures keep their proportions, so a squeezed one is strips of it, closer together or further apart.
  const file = `${X.dir}/${back || (mon.shiny && art.frontShiny) || art.front}`, w = size * pose.w, part = w / STRIPS, h = size * pose.h / STRIPS;
  const from = pose.feet ? (64 - gap) * s * (1 - pose.h) : size * (1 - pose.h) / 2;
  return box.w(size).h(size).children(Array.from({ length: STRIPS }, (_, i) => div().absolute().left((size - w) / 2).top(from + i * h).w(w).h(h + 0.5).overflow_hidden()
    .child(image(file).absolute().left(0).top(-i * part).w(w).h(w))));
}

/** A repeating backdrop of 256 px, scrolled by x and y. */
function backdrop(X, { file, w = 256, h = 256 }, x, y, s) {
  const from = (v, n) => -(((v % n) + n) % n);
  return [0, w].flatMap((dx) => [0, h].map((dy) => image(`${X.dir}/${file}`).absolute().left((from(x, w) + dx) * s).top((from(y, h) + dy) * s).w(w * s + 1).h(h * s + 1))); // 1 px over the next, or the seam shows
}
const cover = (color, alpha, s) => div().absolute().left(0).top(0).w(240 * s).h(112 * s).bg(color).opacity(alpha);

/**
 * `mine` and `foe` are { species, shiny, customFile, level }, or null when not out. `play` is the move on show:
 * { move, film, byFoe, ms, maxMs }, its simple effect where it has no film. `poses` holds them otherwise.
 */
export function battleScene(X, { id, place, mine, foe, s, anim, play = null, poses = {} }) {
  const art = X.art.battle?.[place], w = 240 * s, h = 112 * s;
  // Sprites are 64 px high, so their middles are 32 above the feet of the full square: 80 and 38, where the game has 80 and 40.
  const step = play?.film ? stepOf(play.film, play.byFoe, play.ms, play.maxMs, mine ? gapOf(X, mine, true) : 0, foe ? gapOf(X, foe, false) - 2 : 0) : null;
  const sprites = (depth) => (step?.sprites ?? []).flatMap(({ pic, x, y, scale, alpha, depth: at }, i) => {
    if (at !== depth) return [];
    const name = `${id}-fx-${i}`;
    if (typeof pic === "number") { // a copy of one of the two
      const mon = pic ? foe : mine, home = pic ? [176, 40] : [72, 80];
      return mon ? [monAt(X, name, mon, !pic, s, false, { x: x - home[0], y: y - home[1] - (pic ? gapOf(X, mon, false) - 2 : gapOf(X, mon, true)), w: scale, h: scale, alpha })] : [];
    }
    const [file, cw, ch, cols, rows, n] = pic, z = s * scale;
    return [div().id(name).absolute().left((x - cw * scale / 2) * s).top((y - ch * scale / 2) * s).w(cw * z).h(ch * z).overflow_hidden().opacity(alpha)
      .child(image(`${X.dir}/${file}`).absolute().left(-(n % cols) * cw * z).top(-Math.floor(n / cols) * ch * z).w(cols * cw * z).h(rows * ch * z))];
  });
  const scene = step?.back ? [cover("#000000", 1, s), ...backdrop(X, step.back, step.bx, step.by, s)]
    : art ? [image(`${X.dir}/${art.file}`).absolute().left(-(step?.bx ?? 0) * s).top(-(step?.by ?? 0) * s).w(w).h(h)] : [];
  const simple = play && play.film === null && play.move;
  return div().id(id).relative().w(w).h(h).flex_none().overflow_hidden().bg(art ? "#000000" : "#a8e8b0").children(scene)
    .children(step?.tint ? [cover(step.tint.color, step.tint.alpha, s)] : [])
    .children(step?.dark ? [cover(step.dark > 0 ? "#000000" : "#ffffff", Math.abs(step.dark), s)] : [])
    .children(sprites(0))
    .children(foe ? [monAt(X, `${id}-foe`, foe, false, s, anim, step?.foe ?? poses.foe)] : [])
    .children(sprites(1))
    .children(mine ? [monAt(X, `${id}-mine`, mine, true, s, anim, step?.mine ?? poses.mine)] : [])
    .children(sprites(2))
    .children(step?.wave ? [div().absolute().left(0).top(step.wave.from * s).w(w).h((step.wave.to - step.wave.from) * s).overflow_hidden().opacity(step.wave.alpha)
      .children(backdrop(X, step.wave.file, step.wave.x, step.wave.y + step.wave.from, s))] : [])
    .children(simple ? [div().absolute().left(88 * s).top(30 * s).w(60 * s).h(49 * s).overflow_hidden()
      .children(renderAttack(play.move, anim, `${id}-attack`, { scale: 1.07 * s, mirrorX: play.byFoe, outline: P.line, minSize: 7, minOpacity: 0.4 }))] : []);
}

/** Has the app read these pictures before they are needed, so none comes in late. */
export const readAhead = (X, files) => [...new Set(files)].filter(Boolean).map((file) => image(`${X.dir}/${file}`).absolute().left(0).top(0).w(1).h(1).opacity(0.01));

/** The pictures of a Gym battle: the boxes, both sides and every film. */
export const picturesOf = (X, mons, films) => [...Object.values(X.art.boxes ?? {}).map(({ file }) => file),
  ...mons.flatMap(([mon, behind]) => { const art = X.art.mons[mon.species] ?? {}; return [behind ? backOf(X, mon) : (mon.shiny && art.frontShiny) || art.front]; }),
  ...films.filter(Boolean).flatMap((film) => [...film.pics.map((pic) => pic[0]), ...Object.values(film.backs).map(({ file }) => file)])];

const EXP_X = 32; // where the EXP bar starts in your box
const AILMENT_COLORS = { sleep: "#8c8c74", paralysis: "#b89810", poison: "#b058a0", toxic: "#803890", burn: "#d85838", freeze: "#58a0c8" };
export const statusTag = (kind, id, s) => div().id(id).px(s).rounded(s).bg(AILMENT_COLORS[kind]).child(txt(AILMENTS[kind].label, { size: 6 * s, color: "#f8f8f8" }));
export const hpColor = (hp, maxHp) => hp * 2 > maxHp ? "#58d080" : hp * 5 > maxHp ? "#f8c030" : "#f85838";
/** The game's box with a Pokémon's name, gender, level, HP and status; yours also has the numbers and its EXP. */
export function hpBox(X, id, { mon, maxHp, status }, hp, behind, s) {
  const art = X.art.boxes?.[behind ? "mine" : "foe"], label = X.art.boxes?.hp, left = behind ? 13 : 7, bar = behind ? 47 : 39, full = Math.ceil(48 * hp / maxHp);
  return div().id(id).absolute().left((behind ? 126 : 12) * s).top((behind ? 72 : 14) * s).w(112 * s).h((behind ? 40 : 32) * s)
    .children(art ? [trimmed(image(`${X.dir}/${art.file}`).w(art.w * s).h(art.h * s), art.w * s, art.h * s).absolute().left(0).top(0)] : [])
    .child(div().absolute().left(left * s).top(4 * s).w(82 * s).flex().items_center().justify_between()
      .child(div().flex().items_center().gap(2 * s).child(txt(`${monLabel(mon.species)}${mon.shiny ? " ★" : ""}`, { size: 8.5 * s })).child(txt(genderMark(mon), { size: 8 * s, color: genderMark(mon) === "♂" ? "#4a83ff" : "#ff6a5a" }))).child(txt(`Lv${mon.level}`, { size: 8 * s })))
    .children(label ? [trimmed(image(`${X.dir}/${label.file}`).w(label.w * s).h(label.h * s), label.w * s, label.h * s).absolute().left((bar - 16) * s).top(17 * s)] : [])
    .children(status ? [div().absolute().left(left * s).top((behind ? 24 : 17) * s).child(statusTag(status, `${id}-status`, s))] : [])
    .child(div().absolute().left((bar - 1) * s).top(18 * s).w(50 * s).h(6 * s).rounded(2 * s).bg("#526a5a")
      .child(div().absolute().left(s).top(s).w(48 * s).h(4 * s).bg("#f8f8f8"))
      .child(div().absolute().left(s).top(2 * s).w(48 * s).h(2 * s).bg("#4a415a"))
      .child(div().absolute().left(s).top(2 * s).w(full * s).h(2 * s).bg(hpColor(hp, maxHp))))
    .children(behind ? [div().absolute().left(left * s).top(23 * s).w(82 * s).flex().justify_end().child(txt(`${Math.round(hp)}/${maxHp}`, { size: 7 * s })),
      div().id(`${id}-exp`).absolute().left(EXP_X * s).top(35 * s).w(Math.floor(64 * expRatio(mon)) * s).h(2 * s).bg("#41cdff")] : []);
}

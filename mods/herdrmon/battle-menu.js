// A battle's menus as Emerald draws them, 240 game pixels wide: the message box, what to do and which move, 48 high under
// the scene, and the party and the Bag over the whole screen, 160 high. `s` is logical px per game pixel. pokemon.js gives
// each its `options`, [{ id, on, tip, … }], and `hand`: { at, over(i), pick(i) }, the option pointed at and what a mouse does.
import { div, image } from "gpui-kit";
import { animPref, frame, icon, txt } from "./kit.js";
import { monLabel } from "./editions/pokedex.js";
import { hpColor, statusTag, trimmed } from "./battle-scene.js";
import { genderMark } from "./party-menu.js";

export const INK = { color: "#4a4a4a", shadow: "#d5d5cd" }, SAID = { color: "#ffffff", shadow: "#6a5a73" };
export const PALE = { color: "#ffffff", shadow: "#525263" };
// The numbers' colours as PP run out: half left, a quarter, none (text_pp.pal).
const PP_LOW = [{ color: "#d5c500", shadow: "#fff68b" }, { color: "#ff8300", shadow: "#ffee73" }, { color: "#e61800", shadow: "#f6de9c" }];
/** Emerald's GetCurrentPPToMaxPPState(). */
const ppLook = (pp, full) => pp === full ? INK : full <= 7 ? (pp > (full <= 2 ? 1 : 2) ? INK : PP_LOW[Math.min(2, 2 - pp)])
  : pp === 0 ? PP_LOW[2] : pp <= Math.floor(full / 4) ? PP_LOW[1] : pp > Math.floor(full / 2) ? INK : PP_LOW[0];

export const at = (x, y, s) => div().absolute().left(x * s).top(y * s);
export const word = (x, y, s, text, look, size = 11) => at(x, y, s).child(txt(text, { size: size * s, ...look }));
/** Text whose right end is at `x`. */
export const endAt = (x, y, s, text, look, size) => at(x - 60, y, s).w(60 * s).flex().justify_end().child(txt(text, { size: size * s, ...look }));
export const art = (X, file, x, y, w, h, s) => file ? [trimmed(image(`${X.dir}/${file}`).w(w * s).h(h * s), w * s, h * s).absolute().left(x * s).top(y * s)] : [];
export const page = (X, id, h, s, file, fill) => div().id(id).relative().w(240 * s).h(h * s).flex_none().overflow_hidden().bg(file ? "#000000" : fill).children(art(X, file, 0, 0, 240, h, s));

export const wide = (text) => [...text].reduce((n, c) => n + (c.charCodeAt(0) < 0x2e80 ? 0.5 : 1), 0);
/** `text` in lines of at most `room` Chinese characters, broken at spaces where there are any. */
export function linesOf(text, room = 18) {
  const lines = [""];
  for (const part of text.split(/(?<= )/)) {
    if (lines.at(-1) && wide(lines.at(-1) + part.trimEnd()) > room) lines.push("");
    for (const c of part) { if (wide(lines.at(-1) + c) > room && c !== " ") lines.push(""); lines[lines.length - 1] += c; }
  }
  return lines.map((line) => line.trim());
}

/** An area of the screen that is `options[i]`: pointing at it moves the hand there, a click picks it. */
export const spot = ({ id, on, tip }, i, hand, x, y, w, h, s) => at(x, y, s).id(id).w(w * s).h(h * s)
  .when(!!tip, (e) => e.tooltip(tip)).on_hover((over, cx) => { if (over) hand.over(i, cx); })
  .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
  .when(on, (e) => e.cursor_pointer().on_click((_e, cx) => hand.pick(i, cx)));
const arrow = (X, x, y, s) => X.art.menus ? art(X, X.art.menus.arrow, x, y, 8, 16, s) : [word(x, y, s, "▶", INK, 7)];

/** The message box; a click goes on. */
export const saysBox = (X, text, s, onClick) => page(X, "hm-mon-skip", 48, s, X.art.menus?.says, "#6aa4a4").cursor_pointer().on_click(onClick)
  .children(linesOf(text).slice(0, 2).map((line, i) => word(16, 8 + 16 * i, s, line, SAID)));

/** What to do: `asks`, two lines, and four options of a word each. */
export const actionBox = (X, asks, options, hand, s) => page(X, "hm-mon-fight-actions", 48, s, X.art.menus?.actions, "#6aa4a4")
  .children(asks.map((line, i) => word(9, 8 + 16 * i, s, line, SAID)))
  .children(options.map((option, i) => spot(option, i, hand, 128 + 56 * (i & 1), 8 + 16 * (i >> 1), i & 1 ? 48 : 56, 16, s).opacity(option.on ? 1 : 0.4).child(word(8, 0, s, option.text, INK))))
  .children(arrow(X, 128 + 56 * (hand.at & 1), 8 + 16 * (hand.at >> 1), s));

/** Which move; `pp`, `full` and `type` of the one pointed at are shown beside. */
export function moveBox(X, options, hand, s) {
  const { pp, full, type } = options[hand.at];
  return page(X, "hm-mon-fight-moves", 48, s, X.art.menus?.moves, "#ffffff")
    .children(options.map((option, i) => spot(option, i, hand, 8 + 72 * (i & 1), 8 + 16 * (i >> 1), 72, 16, s).opacity(option.on ? 1 : 0.4)
      .child(word(8, 0, s, option.text, INK, Math.min(11, 63 / wide(option.text))))))
    .children(arrow(X, 8 + 72 * (hand.at & 1), 8 + 16 * (hand.at >> 1), s))
    .child(word(168, 8, s, "PP", ppLook(pp, full), 10)).child(endAt(231, 8, s, `${pp}/${full}`, ppLook(pp, full), 11))
    .child(word(168, 24, s, `屬性/${type}`, INK, 10));
}

/** The party: the one out first and large. An option is { who: one of the battle's team }, and the last may be to go back. */
export function partyScreen(X, says, options, hand, s) {
  const menus = X.art.menus?.party, slots = options.filter(({ who }) => who), back = options.findIndex(({ who }) => !who);
  const slot = (option, i) => {
    const { mon, hp, stats, status } = option.who, lead = i === 0, top = 24 * (i - 1), id = `${option.id}-i`, here = i === hand.at;
    const [x, y, w, h] = lead ? [8, 24, 80, 56] : [96, 8 + top, 144, 24], [bx, by] = lead ? [24, 35] : [88, 10], [nx, ny] = lead ? [24, 10] : [22, 1], [lx, ly] = lead ? [32, 20] : [30, 12];
    const look = `${hp ? "" : "fainted"}${here ? `${hp ? "" : "-"}picked` : hp ? "mon" : ""}`, full = Math.ceil(48 * hp / stats[0]);
    return spot(option, i, hand, x, y, w, h, s).bg(menus ? "#00000000" : here ? "#7bd5ee" : "#3994de").children(art(X, menus?.slots[look][lead ? "main" : "wide"], 0, 0, w, h, s))
      .child(div().absolute().left(0).top(0).w(w * s).h(h * s).opacity(option.on || here ? 1 : 0.6)
        .child(word(nx, ny, s, `${monLabel(mon.species)}${mon.shiny ? " ★" : ""}`, PALE, 8))
        .child(status ? at(lx - 4, ly + 1, s).child(statusTag(status.kind, `${id}-status`, s)) : word(lx, ly, s, `Lv${mon.level}`, PALE, 7))
        .child(word(lx + (status ? 24 : 30), ly, s, genderMark(mon), PALE, 7))
        .child(endAt(lead ? 74 : 138, lead ? 37 : 12, s, `${hp}/${stats[0]}`, PALE, 7))
        .child(at(bx, by, s).w(full * s).h(3 * s).bg(hpColor(hp, stats[0]))));
  };
  // Icons and balls reach over their slot's edge, so they lie on top and leave the mouse to it.
  const face = ({ id, who: { mon } }, i) => { const [x, y] = i ? [104, 18 + 24 * (i - 1)] : [16, 40], here = i === hand.at;
    return [at(x - (i ? 10 : 8), y - (i ? 1 : 14), s).w(16 * s).h(16 * s).overflow_hidden().children(menus?.ball ? [image(`${X.dir}/${menus.ball}`).absolute().left(0).top(here ? -16 * s : 0).w(16 * s).h(32 * s)] : []),
      at(x - 16, y - 16 - (here ? 2 : 0), s).child(icon(X, mon.species, animPref() && (here ? "fast" : true), `${id}-face`, s, mon.shiny))]; };
  return page(X, "hm-mon-fight-team", 160, s, menus?.back, "#cdd57b")
    .children(Array.from({ length: Math.max(0, 6 - slots.length) }, (_, i) => art(X, menus?.empty, 96, 8 + 24 * (slots.length - 1 + i), 144, 24, s)).flat())
    .children(slots.map(slot)).children(slots.flatMap(face))
    .child(at(0, 128, s).w(184 * s).h(32 * s).children(frame(X, X.frameN())).child(word(9, 9, s, says, INK, says.length > 16 ? 8 : 10)))
    .children(back < 0 ? [] : [spot(options[back], back, hand, 186, 136, 52, 16, s).flex().items_center().justify_center().rounded(4 * s)
      .border(s).border_color(back === hand.at ? "#ff7331" : "#00000000").child(txt("取消", { size: 9 * s, ...PALE }))]);
}

/** The Bag. An option is { key, text, count, about } for an item, and the last goes back. */
export function bagScreen(X, options, hand, s) {
  const { key, about } = options[hand.at], { bag, items, menus } = X.art, view = 8, first = Math.max(0, Math.min(hand.at - view + 2, options.length - view));
  return page(X, "hm-mon-fight-bag", 160, s, menus?.bag, "#fff6cd")
    .child(at(32, 8, s).w(64 * s).flex().justify_center().child(txt("道具", { size: 10 * s, color: "#4a4a4a", shadow: "#bd9c5a" })))
    .children(bag ? [at(36, 34, s).w(64 * s).h(64 * s).overflow_hidden().child(image(`${X.dir}/${bag.file}`).absolute().left(0).top(-64 * s).w(64 * s).h(64 * bag.frames * s))] : [])
    .children(key && items?.[key] ? art(X, items[key], 12, 76, 24, 24, s) : [])
    .children(linesOf(about, 11).slice(0, 3).map((line, i) => word(5, 104 + 15 * i, s, line, INK, 9)))
    .children(options.slice(first, first + view).map((option, n) => spot(option, first + n, hand, 112, 16 + 16 * n, 120, 16, s).opacity(option.on ? 1 : 0.45)
      .child(word(8, 1, s, option.text, INK, 9)).children(option.count ? [endAt(118, 1, s, `×${option.count}`, INK, 9)] : [])
      .children(first + n === hand.at ? [word(0, 2, s, "▶", INK, 7)] : [])));
}

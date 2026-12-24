// A Pokémon's summary as Emerald draws it, 240 × 160 game pixels, and the later games' chart of its IVs. `s` is logical px
// per game pixel. Places are those of src/pokemon_summary_screen.c. pokemon.js gives the moves to click and what a click does.
import { PathBuilder, div, image } from "gpui-kit";
import { P, front, txt, uiFont, uiSz } from "./kit.js";
import { INK, PALE, art, at, endAt, linesOf, page, spot, wide, word } from "./battle-menu.js";
import { genderMark } from "./party-menu.js";
import { itemName, nameOf } from "./roster.js";
import { ABILITY_NAMES, GROUP_NAMES } from "./editions/names.js";
import { POKEDEX, monTypes } from "./editions/pokedex.js";
import { MOVE_STATS } from "./editions/battle-data.js";
import { MOVES } from "./editions/growth-data.js";
import { ABILITY_TEXT, MOVE_TEXT } from "./editions/move-text.js";
import { MAX_LEVEL, NATURES, STAT_LABELS, TYPE_LABELS, abilityOf, expAt, expRatio, growthOf, ivGrade, moveLabel, natureEffect, natureOf, statsOf } from "./growth.js";

// The words are small here, so their shadow lies closer.
const DARK = { ...INK, drop: 1 }, LIGHT = { ...PALE, drop: 1 };
export const SHEETS = [["info", "寶可夢資訊"], ["skills", "寶可夢能力"], ["moves", "對戰招式"]];
const MET = { starter: "最初的夥伴", wild: "野外捕捉", egg: "從蛋孵化" };
const GROUND = { info: "#9cdea4", egg: "#9cdea4", skills: "#7b5ad5", moves: "#5a5ad5" }; // without the art
const dateOf = (time) => { const d = new Date(time); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
/** A game text in at most `most` lines of `room` characters, the last cut short with …; its own line breaks go. */
function fit(text, room, most) {
  const lines = linesOf(text.replaceAll("\n", ""), room);
  return lines.length > most ? [...lines.slice(0, most - 1), `${[...lines[most - 1]].slice(0, -1).join("")}…`] : lines;
}
/** `text` as large as `size`, or as `room` game pixels allow. */
const within = (x, y, s, text, look, size, room) => word(x, y, s, text, look, Math.min(size, room / wide(text)));
const heading = (x, y, s, text, look = LIGHT) => word(x, y - 1, s, text, look, 7.5);
const plate = (X, type, x, y, s) => at(x, y, s).w(32 * s).h(16 * s).flex().items_center().justify_center().bg(X.art.summary ? "#00000000" : "#6a5a73")
  .children(art(X, X.art.summary?.types[type], 0, 0, 32, 16, s)).child(txt(TYPE_LABELS[type], { size: 8 * s, ...LIGHT }));
/** A stat's name, marked when its nature raises or lowers it. */
export function statLabel(mon, i) {
  const nature = natureEffect(natureOf(mon));
  return `${STAT_LABELS[i]}${nature?.up === i ? "↑" : nature?.down === i ? "↓" : ""}`;
}

function info(X, mon, s) {
  const ability = abilityOf(mon), about = ABILITY_TEXT[ability];
  return [heading(94, 24, s, "基本資料"), heading(94, 64, s, "特性"), heading(94, 104, s, "訓練家筆記"),
    word(88, 34, s, `蛋群/${growthOf(mon.species).groups.map((key) => GROUP_NAMES[key]).join("、")}`, DARK, 8.5), word(88, 50, s, "屬性/", DARK, 8.5),
    ...monTypes(mon.species).map((type, i) => plate(X, type, 120 + 40 * i, 48, s)),
    word(88, 74, s, ABILITY_NAMES[ability], DARK, 8.5),
    ...fit(about, 18, 1).map((line) => word(88, 90, s, line, DARK, 8)),
    at(84, 72, s).id("hm-mon-ability").w(152 * s).h(32 * s).tooltip(`${ABILITY_NAMES[ability]}\n${about}`),
    ...[`個性${NATURES[natureOf(mon)]}。`, `${MET[mon.met.how]}，當時 Lv ${mon.met.level}。`, dateOf(mon.met.at)].map((line, i) => word(88, 114 + 14 * i, s, line, DARK, 8.5))];
}

function skills(mon, s) {
  const stats = statsOf(mon), full = mon.level >= MAX_LEVEL;
  return [heading(94, 24, s, "攜帶道具", DARK), heading(174, 24, s, "親密度", DARK), heading(94, 48, s, "能力", DARK), heading(94, 104, s, "經驗值", DARK),
    within(86, 34, s, mon.item ? itemName(mon.item) : "沒有", DARK, 8.5, 70), endAt(232, 34, s, `${mon.friendship} / 255`, DARK, 8.5),
    // The game's order: HP, Attack and Defense, then Special Attack, Special Defense and Speed.
    ...[[0, 1, 2], [4, 5, 3]].flatMap((column, right) => column.flatMap((i, row) => [
      word(right ? 180 : 86, 58 + 15 * row, s, statLabel(mon, i), DARK, 8.5), endAt(right ? 236 : 170, 58 + 15 * row, s, `${stats[i]}`, DARK, 8.5)])),
    word(86, 113, s, "目前經驗值", DARK, 8.5), endAt(234, 113, s, `${mon.exp}`, DARK, 8.5),
    word(86, 128, s, "距離升級", DARK, 8.5), endAt(234, 128, s, full ? "已滿級" : `${expAt(mon.species, mon.level + 1) - mon.exp}`, DARK, 8.5),
    at(168, 146, s).id("hm-mon-exp").w(64 * s * (full ? 0 : expRatio(mon))).h(3 * s).bg("#40c8f8")];
}

/** `rows`: { id, move, tip, on } each, with no `move` for a free slot; a fifth is the move it wants to learn. */
function moves(X, rows, hand, s) {
  const shown = rows[hand.at]?.move, [, power, accuracy] = MOVE_STATS[shown] ?? [];
  return [heading(94, 24, s, "招式"), heading(14, 112, s, "效果"), heading(94, 112, s, "說明"),
    word(6, 122, s, "威力", DARK, 8.5), word(6, 137, s, "命中", DARK, 8.5),
    ...(shown != null ? [endAt(78, 122, s, `${power || "—"}`, DARK, 8.5), endAt(78, 137, s, `${accuracy || "必中"}`, DARK, 8.5), ...fit(MOVE_TEXT[MOVES[shown]], 18, 2).map((line, i) => word(88, 122 + 14 * i, s, line, DARK, 8))] : []),
    ...rows.map((row, i) => {
      const look = i > 3 ? LIGHT : DARK, stats = MOVE_STATS[row.move];
      return spot(row, i, hand, 84, 32 + 16 * i, 154, 16, s).rounded(2 * s).border(1).border_color(i === hand.at ? "#ff3939" : "#00000000")
        .children(stats ? [plate(X, stats[0], 1, 0, s), within(36, 2, s, moveLabel(row.move), look, 9, 70), endAt(150, 2, s, `PP ${stats[3]}`, look, 8.5)] : [word(36, 2, s, "＋", look, 9)]);
    })];
}

/** `sheet` is a key of SHEETS, `open(step or index)` turns the pages, `face` is an egg's picture. */
export function summaryScreen(X, mon, { sheet, turn, face, rows, hand }, s) {
  const key = mon.egg ? "egg" : sheet, on = SHEETS.findIndex(([name]) => name === key), sick = mon.pokerus ? mon.pokerus.until > Date.now() ? "寶可病毒" : "病毒痊癒" : "正常";
  const go = (id, x, w, to, tip) => at(x, 0, s).id(id).w(w * s).h(16 * s).flex().items_center().justify_center().cursor_pointer().tooltip(tip)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => turn(to, cx));
  const el = page(X, "hm-mon-sheet", 160, s, X.art.summary?.pages[key], GROUND[key]).child(word(6, 2, s, SHEETS[Math.max(0, on)][1], LIGHT, 9));
  if (mon.egg) {
    return el.child(at(8, 32, s).w(64 * s).h(64 * s).flex().items_center().justify_center().child(face)).child(word(8, 97, s, "蛋", LIGHT, 9.5))
      .children([heading(94, 24, s, "基本資料"), heading(94, 64, s, "狀態"), heading(94, 104, s, "訓練家筆記"), word(88, 34, s, "不知道會孵出什麼", DARK, 8.5),
        word(88, 74, s, `再完成 ${mon.egg} 個任務就會孵化。`, DARK, 8.5), word(88, 114, s, "帶在隊伍裡完成任務，", DARK, 8.5), word(88, 128, s, "蛋就會慢慢孵化。", DARK, 8.5)]);
  }
  return el.children(SHEETS.map(([name, title], i) => go(`hm-mon-sheet-${name}`, 88 + 16 * i, 16, i, title)))
    .child(go("hm-mon-sheet-prev", 184, 24, (on + 2) % 3, "上一頁").child(txt("◀", { size: 9 * s, color: "#9c20ac", shadow: null })))
    .child(go("hm-mon-sheet-next", 210, 24, (on + 1) % 3, "下一頁").child(txt("▶", { size: 9 * s, color: "#9c20ac", shadow: null })))
    .child(word(8, 18, s, `No.${String(POKEDEX.indexOf(mon.species) + 1).padStart(3, "0")}`, LIGHT, 8)).child(at(8, 32, s).child(front(X, mon.species, 64 * s, mon.shiny)))
    .child(within(8, 97, s, `${nameOf(mon)}${mon.shiny ? " ★" : ""}`, LIGHT, 9.5, 68))
    // On the page of the moves their power lies here.
    .children(key === "moves" ? moves(X, rows, hand, s) : [word(8, 114, s, `Lv ${mon.level} ${genderMark(mon)}`, LIGHT, 9), word(4, 146, s, "狀態", LIGHT, 8), word(49, 147, s, sick, DARK, 7),
      ...(key === "info" ? info(X, mon, s) : skills(mon, s))]);
}

// From the top clockwise, as the later games have them: HP, Attack, Defense, Speed, Special Defense, Special Attack.
const CORNERS = [0, 1, 2, 3, 5, 4], CHART = { w: 314, h: 164, x: 157, y: 82, r: 50 };
const GRADES = { 最棒: "#f8d038", 了不起: "#ff9c5a", 非常好: "#70f8a8", 相當好: "#8bd5ff" };
/** Where corner `n` is, `part` of the way out from the middle. */
const corner = (n, part) => [CHART.x + CHART.r * part * Math.sin(n * Math.PI / 3), CHART.y - CHART.r * part * Math.cos(n * Math.PI / 3)];
const shape = (points, color, line) => window.paint_path((line ? PathBuilder.stroke(line) : PathBuilder.fill()).add_polygon(points, true).build(), color).absolute().left(0).top(0).w(CHART.w).h(CHART.h);
/** The six IVs as a hexagon with the judge's word at every corner. */
export function ivChart(mon) {
  const ring = (part) => CORNERS.map((_, n) => corner(n, part)), ivs = CORNERS.map((i, n) => corner(n, mon.ivs[i] / 31));
  const small = (text, color, size) => div().font_family(uiFont()).text_size(uiSz(size)).text_color(color).whitespace_nowrap().child(text);
  return div().id("hm-mon-chart").relative().w(CHART.w).h(CHART.h).flex_none()
    .child(shape(ring(1), "#2a5890")).children([1, 2 / 3, 1 / 3].map((part) => shape(ring(part), "#68aaf0", 1)))
    .children(CORNERS.map((_, n) => shape([corner(n, 0), corner(n, 1)], "#68aaf066", 1)))
    .child(shape(ivs, "#f8d038a0")).child(shape(ivs, "#f8d038", 1.5))
    .children(CORNERS.map((i, n) => {
      const [x, y] = corner(n, 1), grade = ivGrade(mon.ivs[i]), side = n % 3 ? n < 3 ? "right" : "left" : null;
      const el = div().id(`hm-mon-grade-${i}`).absolute().w(110).flex().flex_col().top(side ? y - 15 : n ? y + 2 : y - 31).left(side === "right" ? x + 6 : side ? x - 116 : x - 55);
      return (side === "right" ? el.items_start() : side ? el.items_end() : el.items_center())
        .child(div().flex().gap(5).child(small(statLabel(mon, i), P.paper, 11)).child(small(grade, GRADES[grade] ?? "#b0bccc", 11)))
        .child(small(`個體 ${mon.ivs[i]} · 努力 ${mon.evs[i]}`, "#d4e8fc", 10));
    }));
}

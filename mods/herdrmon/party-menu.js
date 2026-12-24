// The game's party menu: its colours, its slots, and your six in them. The left column (party.js) and the
// 隊伍 tab (pokemon.js) draw it, each at its own size and with its own clicks.
import { div } from "gpui-kit";
import { P, animPref, clip, partnerIcon, txt, uiFont, uiSz, upper } from "./kit.js";
import { TEAM_SIZE, midTask, nameOf, onDuty } from "./roster.js";
import { expRatio, genderOf } from "./growth.js";

// The party menu's own colours: the striped olive ground, its slots in two shades, and the purple button.
export const G = { ground: "#cdd57b", stripe: "#b4b45a", edge: "#8b9c29", slate: "#4a4a62", purple: "#735ab4", dark: "#203048", menu: "#706888" };
const SLOTS = {
  mon: { hi: "#3994de", lo: "#83c5de", edge: G.slate }, focus: { hi: "#7bd5ee", lo: "#aceeff", edge: "#ff7331" },
  out: { hi: "#7bde83", lo: "#b4ffa4", edge: G.slate }, folk: { hi: "#6f7862", lo: "#c4ccb0", edge: G.slate },
  empty: { hi: "#8b947b", lo: "#8b947b", edge: "#625a00" },
};
/** A party slot; its lower `low` px carry the light band. */
export const slotBox = (kind, low) => div().relative().flex_none().overflow_hidden().bg(SLOTS[kind].hi).border(2).border_color(SLOTS[kind].edge).rounded(5)
  .child(div().absolute().left(0).right(0).bottom(0).h(low).bg(SLOTS[kind].lo));
/** Lettering for the upper part: dark on the two light slots, white elsewhere. */
export const slotText = (kind) => kind === "focus" || kind === "out" ? { color: G.dark, shadow: SLOTS[kind].lo } : { color: P.paper, shadow: P.line };
export const small = (s, color = P.shade, size = 12) => div().font_family(uiFont()).text_size(uiSz(size)).text_color(color).truncate().child(String(s ?? ""));
export const genderMark = (mon) => ({ m: "♂", f: "♀" })[genderOf(mon)] ?? "";

export const ownTip = (mon, out) => mon.egg ? `蛋 · 再完成 ${mon.egg} 個任務孵化`
  : `${upper(nameOf(mon))}${mon.shiny ? " ★" : ""} Lv ${mon.level} · ${out ? "上場中" : "待命中"}${mon.learn.length ? " · 想學新招式" : ""}`;
const stateOf = (own, mon) => mon.egg ? `還要 ${mon.egg} 個任務`
  : `${midTask(own, mon.id) ? "任務中" : onDuty(own, mon.id) ? "上場中" : "待命中"}${mon.learn.length ? " · 想學新招" : ""}`;

/** The sizes of the left column's menu, in px. `low` is the light band of a slot, `icon` px per game pixel. */
export const COLUMN = { h: 152, gap: 4, rowGap: 3, lead: { w: 104, low: 52, icon: 1.6, face: 52 }, row: { h: 28, low: 9, icon: 0.9, face: [29, 24] } };
/** And of the 隊伍 tab's. */
export const TAB = { h: 300, gap: 6, rowGap: 5, lead: { w: 190, low: 72, icon: 4, face: 128 }, row: { h: 56, low: 20, icon: 1.5, face: [48, 46] } };

/** Your six as the party menu shows them: the first large on the left, the others beside it. Green: with a session.
 *  `ids(i, mon)` names a slot and its icon. With `pick(mon)`, what a click on a slot does (no mon: an empty one), it also tells what
 *  the left column keeps in its tooltips, and `selected` is the one framed. */
export function partyMenu(X, own, size, { ids, pick = null, selected = null }) {
  const slot = (i) => {
    const mon = own.mons[own.team[i]], lead = i === 0, { low, icon, face: room, h, w } = lead ? size.lead : size.row;
    const [id, iconId] = ids(i, mon), kind = mon && mon.id === selected ? "focus" : !mon || mon.egg ? "empty" : onDuty(own, mon.id) ? "out" : "mon";
    const el = slotBox(kind, low).id(id).hover((s) => s.border_color(P.gold))
      .when(!!pick, (e) => e.cursor_pointer().on_click(pick(mon)));
    if (!mon) return lead ? el.w(w).h_full() : el.h(h);
    if (!pick) el.tooltip(ownTip(mon, onDuty(own, mon.id)));
    // Art baked before eggs had an icon keeps the word. In the tab they all hop, the one selected faster, as in the game.
    const word = mon.egg && !X.art.mons.egg, hop = !!pick && animPref() && (mon.id === selected ? "fast" : true);
    const face = word ? small("蛋", P.paper, pick ? 24 : 13) : partnerIcon(X, mon.egg ? "egg" : mon, hop, iconId, icon);
    const name = txt(pick ? `${nameOf(mon)}${mon.shiny ? " ★" : ""}` : clip(nameOf(mon), lead ? 6 : 7), { size: 14, ...slotText(kind) });
    const level = (look) => mon.egg ? [] : [txt(pick ? `${genderMark(mon)} Lv${mon.level}` : `${mon.learn.length ? "!" : ""}Lv${mon.level}`, { size: 13, ...look })];
    const exp = () => mon.egg ? [] : [div().h(5).p(1).bg(G.slate).rounded(2).child(div().h_full().w(`${Math.round(100 * expRatio(mon))}%`).bg("#41cdff"))];
    const state = pick ? [small(stateOf(own, mon), kind === "empty" ? P.paper : G.dark, 11)] : [];
    return lead
      ? el.w(w).h_full().flex().flex_col().items_center().justify_between().p(5)
        .child(div().relative().h(room).overflow_hidden().child(face)).child(div().relative().child(name))
        .child(div().relative().w_full().flex().flex_col().items_center().gap(6).children(level({ color: G.dark, shadow: P.paper })).children(exp().map((bar) => bar.w_full())).children(state))
      : el.h(h).flex().items_center().gap(5).pl(3).pr(6)
        .child(div().relative().w(room[0]).h(room[1]).flex_none().overflow_hidden().child(div().mt(word ? 3 : -3).child(face)))
        .child(div().relative().flex_1().min_w(0).flex().flex_col().gap(1)
          .child(div().flex().justify_between().child(name).children(level(slotText(kind)))).children(exp()).children(state));
  };
  return div().flex_none().h(size.h).flex().gap(size.gap).child(slot(0))
    .child(div().flex_1().min_w(0).flex().flex_col().gap(size.rowGap).children(Array.from({ length: TEAM_SIZE - 1 }, (_, i) => slot(i + 1))));
}

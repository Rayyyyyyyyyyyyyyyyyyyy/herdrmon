// A pane's header, as the battle screen's name box: the partner's icon, species and level, the HP
// bar and status condition (agents), or the townsperson and what runs (shells); then the tab and
// folder, and the pane buttons.

import { div } from "gpui-kit";
import { panes, props, run, shared, spaces } from "herdr";
import { P, txt, uiFont, uiSz, upper, clip, partnerIcon, pxSz, walker, stateWord, animOn, blockShown, clearEvolutionWake, shouldHop, syncEvolutionWake } from "./kit.js";
import { cast } from "./model.js";
import * as emu from "./emu.js";
import { battleScreenOn } from "./battle-view.js";

/** The battle screen's name box. */
const plate = (el) => div().h(26).flex_none().overflow_hidden().flex().items_center().px(7).bg(P.cream).border(2).border_color(P.line).rounded(6).child(el);
const button = (id, label, cmd, args) => div().id(id).flex_none().px(5).rounded(3).cursor_pointer()
  .hover((s) => s.bg("#3a7880")).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(() => run(cmd, args))
  .child(txt(label, { size: 13, color: "#c8dcf0", shadow: null }));

/** Room the four buttons need, at the pixel font's size. */
const BUTTONS_W = 140;

export default class PaneHead {
  init(pr, X) { this.X = X; this.pane = pr.pane; this.demo = !!pr.demo; }

  close() { clearEvolutionWake(this); }

  paneVisible(pane) {
    if (!blockShown("middle")) return false;
    const tab = spaces().find((s) => s.active)?.tabs?.find((t) => t.active);
    if (!tab) return false;
    const siblings = panes().filter((p) => p.tab === tab.id);
    const zoomed = siblings.find((p) => p.zoomed);
    return zoomed ? zoomed.pane === pane : siblings.some((p) => p.pane === pane);
  }

  render(cx) {
    const X = this.X, pane = props()?.pane ?? this.pane, demo = !!(props()?.demo ?? this.demo);
    const info = demo ? null : panes().find((p) => p.pane === pane);
    const curEmu = demo ? null : shared(emu.EMU_KEY);
    const isFocused = demo || info?.focused;
    if (!demo && curEmu?.terminal && info?.terminal === curEmu.terminal) {
      clearEvolutionWake(this);
      const ui = uiFont();
      return div().id("hm-pane").size_full().flex().items_center().justify_between().gap(8).px(8)
        .bg(isFocused ? P.versionLo : P.versionDim).border_b(2).border_color(P.line)
        .child(div().flex().items_center().gap(6).min_w(0).flex_1()
          .child(div().flex_none().px(5).py(1).rounded(3).bg(P.seaLo).border(1).border_color(P.gold)
            .child(div().font_family(ui).text_size(uiSz(10)).text_color(P.gold).child(curEmu.system || "ROM")))
          .child(div().min_w(0).truncate().child(txt(clip(upper(curEmu.name || "GAME"), 36), { size: 13, color: P.paper, shadow: P.line }))))
        .child(emu.renderEmuControls(X, curEmu, { demo, inTab: true, pane, zoomed: !!info?.zoomed }));
    }
    const now = Date.now(), who = demo ? cast(X, { demo: true })[0] : cast(X, { now }).find((p) => p.pane === pane);
    syncEvolutionWake(this, cx, who ? [who] : [], now, { coarse: true, demo, visible: () => this.paneVisible(pane) });
    const dir = demo ? "herdrmon" : (info?.cwd ? info.cwd.split("/").filter(Boolean).pop() : "");
    const anim = animOn();
    const lead = !who ? txt(upper(info?.title ?? ""), { size: 14 })
      : who.kind === "agent"
        ? div().flex().items_center().gap(6)
          .child(div().h(22).w(32).overflow_hidden().child(div().mt(who.customFile ? -5 : -9).child(partnerIcon(X, who, shouldHop(who, anim), `hm-ph-${pane}`, 1))))
          .when(!!who.shiny, (e) => e.child(div().font_family(uiFont()).text_size(uiSz(12)).text_color("#a06000").child("★")))
          .child(txt(upper(who.displaySpecies ?? who.species), { size: 15 })).child(txt(`Lv${who.level}`, { size: 13 }))
          .child(div().px(6).bg(P.line).rounded(3).child(stateWord(who.status)))
        : div().flex().items_center().gap(6)
          .child(div().h(22).w(18).overflow_hidden().child(div().mt(-9).ml(1).child(walker(X, who.trainer, "down", false, `hm-pw-${pane}`, 1))))
          .when(!!who.ko, (e) => e.child(div().flex().items_center().gap(4)
            .child(div().h(22).w(28).overflow_hidden().opacity(0.65).child(div().mt(-4).child(partnerIcon(X, who.ko, false, `hm-pko-${pane}`, 1))))
            .child(div().px(4).py(1).bg(P.blocked).border(1).border_color(P.line).rounded(3).child(txt("KO", { size: 10, color: P.paper, shadow: null })))))
          .child(txt(upper(who.program?.name ?? "SHELL"), { size: 15 }));
    const buttons = [
      button(`hm-split-r-${pane}`, "▸", "pane.split", { pane, direction: "right" }),
      button(`hm-split-d-${pane}`, "▾", "pane.split", { pane, direction: "down" }),
      button(`hm-zoom-${pane}`, info?.zoomed ? "▫" : "□", "pane.zoom", { pane }),
      button(`hm-close-${pane}`, "✕", "pane.close", { pane }),
    ];
    // too narrow for all four: only the buttons, close first, so what gets cut off is a split
    const narrow = this.roomW < pxSz(BUTTONS_W);
    return div().id("hm-pane").size_full().flex().items_center().gap(8).px(8)
      .bg(isFocused ? "#1f484e" : "#16363c").border_b(1).border_color("#6aa4a4")
      // Herdr's drag grip covers the middle of the header in a split tab: all of it stays left of that
      .child(div().id("hm-pane-room").flex_1().w(0).min_w(0).flex().items_center().gap(narrow ? 2 : 8).overflow_hidden()
      .on_size_change((size, c) => { if (this.roomW !== size.width) { this.roomW = size.width; c.notify(); } })
      // narrow panes: lead and tab/folder text clip instead of running under or past the buttons
      .when(!narrow, (e) => e.child(div().flex().min_w(0).overflow_hidden().when(!isFocused, (x) => x.opacity(0.7)).child(plate(lead)))
      // the battle screen floats in the right corner: the buttons stay beside the title, clear of it
      .child(div().when(!battleScreenOn(), (x) => x.flex_1()).min_w(0).overflow_hidden().child(txt(clip(`${who?.tabName ?? ""}${dir ? ` · ${dir}` : ""}`, 48), { size: 13, color: "#c0dcd8", shadow: P.line }))))
      .children(narrow ? buttons.reverse() : buttons))
      .when(!!info?.movable, (e) => e.child(div().flex_none().w(40)).child(div().flex_1().w(0)));
  }
}

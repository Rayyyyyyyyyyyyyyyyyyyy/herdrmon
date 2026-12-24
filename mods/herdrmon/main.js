// Herdrmon: your agents as Pokémon trainers, in the region of a Pokémon game. One mod, one role per
// block (props.role), one edition per layout (props.edition, default "emerald"):
//   bar    the top bar: the town's sign, the weather, the clock, OPTION (window frame type)
//   party  the left column: the POKéMON screen, the townsfolk, the town map
//   world  the overworld: the shown space's town and everyone in it
//   pane   a pane's header: the battle name box
//   frame  one side of the text window frame around the terminals (props.side)
//   tracks the soundtrack's track list (a popup from the bar's player)
//   pokemon your own party, bag, Pokédex, items and Day Care
//   keys, fly, space-menu, sprites, fonts, options, tabs, reply, sanctuary,
//   emulator, and emu-bar provide the remaining popups, dialogs, and emulator chrome.
//   battle the battle screen floating over the terminals, live from the World
//   bag    Files / Changes as an Emerald Bag (props.pocket), when Options picks a Bag style

import { View, div, image } from "gpui-kit";
import { checking, props, shared } from "herdr";
import { edition, frame, frameT, registerOverlay, unregisterOverlay } from "./kit.js";
import Bar from "./bar.js";
import Party, { PartyHead } from "./party.js";
import World from "./world.js";
import PaneHead from "./pane.js";
import Tracks from "./tracks.js";
import Keys from "./keys.js";
import Fly from "./fly.js";
import SpaceMenu from "./menu.js";
import Sprites from "./sprites.js";
import Pokemon from "./pokemon.js";
import FontsDialog from "./fonts.js";
import Options from "./options.js";
import TabsMenu from "./tabs.js";
import Reply from "./reply.js";
import SubagentView from "./subagent.js";
import Sanctuary from "./sanctuary.js";
import Emulator, { EmuBar } from "./emu.js";
import Bag from "./bag.js";
import BattleView from "./battle-view.js";

/** The battle screen's message box: a red frame, thick at the sides, around the terminal's green. */
const battleBox = (t, fill) => [
  div().absolute().left(0).right(0).top(0).bottom(0).bg("#4a4152"),
  div().absolute().left(2).right(2).top(2).bottom(2).rounded(14).bg("#d54a39"),
  div().absolute().left(t - 2).right(t - 2).top(6).bottom(6).rounded(11).bg(fill).border(2).border_color("#838b8b"),
];

class Frame {
  init(pr, X) { this.X = X; this.side = pr.side ?? "top"; this.battle = !!pr.battle; }
  // A side shows its part of the whole frame: the frame is drawn at the side's size plus the
  // corners, and the box crops it.
  render() {
    const t = frameT(), side = this.side, X = this.X;
    const whole = div().absolute().children(this.battle ? battleBox(t, side === "bottom" ? "#16363c" : "#1f484e") : frame(X, X.frameN(), { fill: false }));
    const placed = side === "top" ? whole.left(0).right(0).top(0).h(4 * t)
      : side === "bottom" ? whole.left(0).right(0).bottom(0).h(4 * t)
        : side === "left" ? whole.left(0).w(4 * t).top(-t).bottom(-t)
          : whole.right(0).w(4 * t).top(-t).bottom(-t);
    return div().size_full().relative().overflow_hidden().child(placed);
  }
}

const ROLES = { bar: Bar, "party-head": PartyHead, party: Party, world: World, pane: PaneHead, frame: Frame, tracks: Tracks, keys: Keys, fly: Fly, "space-menu": SpaceMenu, sprites: Sprites, pokemon: Pokemon, fonts: FontsDialog, options: Options, tabs: TabsMenu, reply: Reply, subagent: SubagentView, sanctuary: Sanctuary, emulator: Emulator, "emu-bar": EmuBar, bag: Bag, battle: BattleView };
export const ROLE_NAMES = Object.freeze(Object.keys(ROLES));

export default class Herdrmon extends View {
  init(p, cx) {
    const pr = props() ?? p ?? {};
    this.X = edition(pr.edition);
    const demoFrame = Number.isInteger(pr.demoFrame) && pr.demoFrame >= 1 && pr.demoFrame <= 20 ? pr.demoFrame : null;
    this.X.frameN = () => demoFrame ?? Number(shared("herdrmon.frame") ?? 1);
    this.overlayId = !checking() && pr.overlay && pr.role ? pr.overlay : null;
    this.overlayRole = this.overlayId ? pr.role : null;
    if (this.overlayId && this.overlayRole) registerOverlay(this.overlayRole, this.overlayId);
    const R = ROLES[pr.role] ?? (pr.pane ? PaneHead : null);
    this.role = R ? new R() : null;
    this.role?.init?.(pr, this.X, cx);
    // No role (herdr-app check): every role at once, so the check covers them all.
    if (!this.role) this.all = Object.entries(ROLES).map(([name, K]) => {
      const role = new K();
      role.init?.({ demo: true }, this.X, cx);
      return { name, role };
    });
  }

  async close(cx) {
    if (this.overlayId && this.overlayRole) unregisterOverlay(this.overlayRole, this.overlayId);
    await this.role?.close?.(cx);
  }

  render(cx) {
    if (!this.role) {
      return div().id("hm-check-all-roles").flex().flex_col().size_full()
        .children(this.all.map(({ name, role }) => div().id(`hm-check-role-${name}`).h(240).relative().child(role.render(cx))));
    }
    return this.role.render(cx);
  }
}

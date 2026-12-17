// Claude's 5-hour and weekly limits as bars of what is used, in herdrmon's look.
// Data: the cache agent-usage/claude-statusline.mjs writes, fed by ~/.claude/statusline.sh.
import { View, div } from "gpui-kit";
import { checking, home, readTextFile, shared, window as app } from "herdr";

const CACHE = () => `${home()}/.claude/statusline/.usage-cache.json`;
// herdrmon's palette; mods can't import each other.
const INK = "#484848", LINE = "#303030", PAPER = "#f8f8f8", FRAME = "#706888", HP_BACK = "#506858";
const txt = (s, size) => div().text_size(size).text_color(INK).whitespace_nowrap().child(s);
// pace: how much of the window has passed, drawn as a tick like the statusline's pace marker.
const usedBar = (used, pace) => div().w_full().h(10).bg(LINE).p(2).child(div().relative().size_full().bg(HP_BACK)
  .child(div().h_full().w(`${used}%`).bg(used < 50 ? "#58d080" : used < 80 ? "#f8d038" : "#f85838"))
  .when(pace != null, (e) => e.child(div().absolute().top(-2).size_full().flex()
    .child(div().flex_none().w(`${pace}%`)).child(div().flex_none().w(4).h(10).bg(LINE).px(1).child(div().size_full().bg(PAPER))))));
const two = (n) => String(n).padStart(2, "0");
const WINDOW_MS = { fiveHour: 5 * 3600_000, sevenDay: 7 * 86400_000 };

export function reading(cache, key, now) {
  const used = cache?.[key], resets = cache?.[`${key}Resets`];
  if (!Number.isFinite(used) || !Number.isFinite(resets)) return null;
  if (resets <= now) return { used: 0, when: "已重置" };
  const d = new Date(resets), time = `${two(d.getHours())}:${two(d.getMinutes())}`;
  const day = key === "sevenDay" ? `${d.getMonth() + 1}/${d.getDate()} ` : "";
  const pace = Math.round(Math.min(100, Math.max(0, 100 - (resets - now) / WINDOW_MS[key] * 100)));
  return { used: Math.min(100, Math.max(0, used)), pace, when: `${day}${time} 重置` };
}

export default class ClaudeLimits extends View {
  init(_props, cx) {
    this.cache = null;
    if (checking()) return;
    cx.timer.every(15_000, (cx) => { if (app()?.visible !== false) this.load(cx); });
    this.load(cx);
  }

  load(cx) {
    cx.spawn(async (cx) => {
      // Keep the last reading when the file is missing or unreadable.
      try { this.cache = JSON.parse(await readTextFile(CACHE())) ?? this.cache; } catch {}
      cx.notify();
    });
  }

  row(label, key) {
    const r = reading(this.cache, key, Date.now());
    return div().flex().flex_col().gap(4)
      .child(div().flex().justify_between().child(txt(label, 14)).child(txt(r ? `已用 ${r.used}%` : "尚無資料", 14)))
      .when(!!r, (e) => e.child(usedBar(r.used, r.pace)).child(txt(r.when, 12)));
  }

  render() {
    return div().size_full().bg(LINE).p(4).font_family(shared("herdrmon.fontPixel") ?? "JetBrains Mono")
      .child(div().size_full().bg(PAPER).border(4).border_color(FRAME).rounded(4).px(10).py(8)
        .flex().flex_col().justify_between()
        .child(this.row("CLAUDE 5 小時", "fiveHour")).child(this.row("CLAUDE 本週", "sevenDay")));
  }
}

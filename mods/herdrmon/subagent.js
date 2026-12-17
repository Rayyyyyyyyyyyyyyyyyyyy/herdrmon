// Live Subagent Inspector role ("subagent"): works either inside a split mod pane
// (`pane.split`) or in a floating window overlay (`openOverlay`).

import { div } from "gpui-kit";
import { ScrollHandle } from "gpui-base";
import { checking, closeOverlay, hc, panes, props, readTextFile, run, shared, terminals } from "herdr";
import { P, STATE, animOn, clip, copyText, icon, pick, txt, uiFont, uiSz, upper } from "./kit.js";
import { shinyOdds } from "./model.js";
import { ROLLS_KEY, agentRollKey, hookRollKey, readRolls, shinyOf } from "./rolls.js";
import { formatElapsedMs, isHookSubagent, parseSubagentTranscript, subagentSourceLabel } from "./subagents-model.js";
import { dialogWithSubagent, openSubagentPane, shortSubId, stopSubagent, subagentsStore } from "./subagents.js";

const stop = (_e, cx) => cx.stop_propagation();

export default class SubagentView {
  init(pr, X, cx) {
    this.X = X;
    this.demo = !!pr.demo;
    this.scroll = ScrollHandle.new();
    this.transcript = { prompt: "", entries: [], ended: false, endStatus: null };
    this.termLines = [];
    this.polling = false;
    this.actionNote = "";
    this.unsub = this.demo || checking() ? null : subagentsStore.subscribe(cx);

    if (!this.demo && !checking()) {
      cx.spawn(async (c) => this.poll(c));
      cx.timer.every(900, (c) => {
        if (!this.polling) this.poll(c);
      });
    }
  }

  close() {
    this.unsub?.();
    this.scroll?.release();
  }

  currentSub() {
    const p = props() ?? {};
    if (this.demo || checking()) {
      return {
        kind: "hook",
        agent: "cursor",
        parentProgramName: "Cursor",
        address: "demo:sub",
        subagentId: "cb2a10",
        parent: "demo",
        status: "working",
        species: pick(this.X.party, "cb2a10"),
        shiny: false,
        name: "explore",
        title: "Inspect subagent wiring",
        model: "claude-4.5-sonnet",
        task: "Inspect subagent hooks and overworld placement",
        startedAt: Date.now() - 14000,
      };
    }
    const parent = p.parent;
    const subId = p.subagentId;
    const rollKey = p.rollKey ?? (p.kind === "terminal" ? agentRollKey(p.address ?? subId) : hookRollKey(parent, subId));
    const rolls = readRolls(shared(ROLLS_KEY));
    const rollInfo = { rollKey, spaceKey: rolls.entries[rollKey]?.space ?? p.spaceKey ?? null, shiny: shinyOf(rolls, rollKey, shinyOdds()) };
    if (p.kind === "terminal") {
      const t = terminals().find((x) => x.address === subId);
      const pane = panes().find((pn) => pn.terminal === subId)?.pane ?? null;
      if (t) {
        return {
          kind: "terminal",
          address: t.address,
          subagentId: t.address,
          parent: t.parent || parent,
          pane,
          status: t.status ?? "idle",
          species: p.species || pick(this.X.party, t.address),
          ...rollInfo,
          name: t.name || t.program?.name || t.address,
          title: t.name || t.title || t.program?.name || t.address,
          program: t.program ?? null,
          model: "",
          task: t.title || "",
          startedAt: p.startedAt ?? null,
        };
      }
    }
    const rec = p.kind === "terminal" ? null : subagentsStore.find(parent, subId);
    if (rec) {
      return {
        kind: "hook",
        agent: rec.agent || p.agent || "",
        parentProgramName: p.parentProgramName || "",
        address: `${parent}:${subId}`,
        subagentId: subId,
        parent,
        pane: null,
        status: rec.status === "working" ? "working" : (rec.status === "error" ? "blocked" : "done"),
        species: p.species || pick(this.X.party, subId),
        ...rollInfo,
        name: rec.type || p.name || "subagent",
        title: rec.task || rec.type || p.title || subId,
        model: rec.model || p.model || "",
        task: rec.task || p.task || "",
        transcriptPath: rec.transcriptPath || p.transcriptPath || null,
        startedAt: rec.startedAt ?? p.startedAt ?? null,
        finishedAt: rec.finishedAt ?? null,
      };
    }
    return {
      kind: p.kind || "hook",
      agent: p.agent || "",
      parentProgramName: p.parentProgramName || "",
      address: p.address || subId || "sub",
      subagentId: subId || p.address || "sub",
      parent,
      pane: null,
      status: p.status || "done",
      species: p.species || pick(this.X.party, subId || "sub"),
      ...rollInfo,
      name: p.name || "subagent",
      title: p.title || p.name || "Subagent",
      model: p.model || "",
      task: p.task || "",
      transcriptPath: p.transcriptPath || null,
      startedAt: p.startedAt ?? null,
    };
  }

  async poll(cx) {
    if (this.polling || this.demo || checking()) return;
    const sub = this.currentSub();
    this.polling = true;
    try {
      if (sub.kind === "terminal") {
        const r = await hc(["read", sub.subagentId, "--lines", "120", "--json"]).catch(() => null);
        if (r && r.code === 0 && r.stdout) {
          const parsed = JSON.parse(r.stdout);
          const lines = String(parsed?.text ?? "")
            .split(/\r?\n/)
            .map((l) => l.trimEnd())
            .filter(Boolean)
            .slice(-36);
          if (JSON.stringify(lines) !== JSON.stringify(this.termLines)) {
            this.termLines = lines;
            cx.notify();
          }
        }
      } else if (sub.transcriptPath) {
        const text = await readTextFile(sub.transcriptPath).catch(() => null);
        if (text) {
          const parsed = parseSubagentTranscript(text, { maxEntries: 48 });
          if (
            parsed.prompt !== this.transcript.prompt
            || parsed.ended !== this.transcript.ended
            || JSON.stringify(parsed.entries) !== JSON.stringify(this.transcript.entries)
          ) {
            this.transcript = parsed;
            cx.notify();
          }
        }
      }
    } finally {
      this.polling = false;
    }
  }

  render() {
    const X = this.X, p = props() ?? {}, ui = uiFont();
    if (checking()) {
      return div().id("hm-subagent").size_full().flex().flex_col().bg(P.sea).border(2).border_color(P.line)
        .child(div().px(10).py(6).bg(P.versionLo).border_b(2).border_color(P.line)
          .child(txt("SUBAGENT · EXPLORE", { size: 14, color: P.paper, shadow: P.line })))
        .child(div().p(8).child(div().font_family(ui).text_size(uiSz(12)).text_color(P.paper).child("Check fixture · transcript tail")));
    }

    const sub = this.currentSub();
    const st = STATE[sub.status] ?? STATE.idle;
    const isHook = isHookSubagent(sub);
    const sourceLabel = subagentSourceLabel(sub);
    const anim = animOn();
    const shortId = shortSubId(sub);
    const inPane = !!p.inPane || !!p.pane;
    const elapsed = sub.startedAt
      ? formatElapsedMs((sub.finishedAt ?? Date.now()) - sub.startedAt)
      : null;

    const btn = (id, label, bg, fg, onClick, tip) => div().id(id).px(8).py(3).rounded(4)
      .bg(bg).border(1).border_color(P.line).cursor_pointer()
      .hover((h) => h.bg(P.pick).border_color(P.gold))
      .on_mouse_down("left", stop)
      .tooltip(tip)
      .on_click(onClick)
      .child(div().font_family(ui).text_size(uiSz(11)).text_color(fg).child(label));

    const entries = isHook
      ? this.transcript.entries
      : this.termLines.map((line) => ({ kind: "term", name: "", detail: line }));

    return div().id(`hm-subagent-${sub.subagentId}`).size_full().flex().flex_col().bg(P.sea).border(2).border_color(P.line).overflow_hidden()
      .child(div().flex_none().flex().items_center().justify_between().gap(8).px(10).py(6).bg(P.versionLo).border_b(2).border_color(P.line)
        .child(div().flex().items_center().gap(6).min_w(0).flex_1()
          .child(icon(X, sub.species, anim && sub.status === "working" ? "fast" : false, `hm-subv-i-${sub.subagentId}`, 1.25, !!sub.shiny, "right"))
          .child(div().flex().flex_col().gap(1).min_w(0)
            .child(div().flex().items_center().gap(5).min_w(0)
              .child(txt(clip(upper(sub.name || "SUBAGENT"), 18), { size: 14, color: P.paper, shadow: P.line }))
              .child(div().px(4).py(0).rounded(3).bg(P.seaLo).border(1).border_color("#4a88c8")
                .child(div().font_family(ui).text_size(uiSz(10)).text_color("#c8dcf0").child(shortId))))
            .child(div().font_family(ui).text_size(uiSz(10.5)).text_color("#d4e8fc").truncate()
              .child([isHook ? sourceLabel : "hc terminal", sub.model || null, elapsed ? `已過 ${elapsed}` : null].filter(Boolean).join(" · ")))))
        .child(div().flex().items_center().gap(5).flex_none()
          .child(div().px(6).py(1).rounded(3).bg(st.color).border(1).border_color(P.line)
            .child(div().font_family(ui).text_size(uiSz(10.5)).text_color(P.line).child(st.word)))
          .when(!inPane && !!p.overlay, (e) => e.child(div().id("hm-subv-x").px(5).py(1).rounded(3).bg(P.seaLo).cursor_pointer()
            .hover((h) => h.bg(P.pick))
            .on_mouse_down("left", stop)
            .on_click(() => closeOverlay(p.overlay))
            .child(div().font_family(ui).text_size(uiSz(11)).text_color(P.paper).child("×"))))))
      .when(!!(sub.task || this.transcript.prompt), (e) => e.child(div().flex_none().px(10).py(6).bg(P.cream).border_b(1).border_color(P.shade)
        .child(copyText(`hm-subv-task-${sub.subagentId}`, clip(sub.task || this.transcript.prompt, 1200), { size: 11.5, color: P.ink }))))
      .child(div().flex_1().min_h(0).p(8).flex().flex_col().gap(4).overflow_y_scroll().track_scroll(this.scroll)
        .when(entries.length === 0, (e) => e.child(div().p(8).rounded(4).bg(P.seaLo).border(1).border_color("#4a88c8")
          .child(div().font_family(ui).text_size(uiSz(11.5)).text_color("#c8dcf0").whitespace_normal()
            .child(isHook
              ? (sub.transcriptPath ? "等待 subagent 的對話紀錄…" : "這個 subagent 還沒有對話紀錄。")
              : "等待終端機輸出…"))))
        .children(entries.map((entry, idx) => div().id(`hm-subv-e-${idx}`).flex_none().px(7).py(4).rounded(4)
          .bg(entry.kind === "text" ? P.paper : P.seaLo)
          .border(1).border_color(entry.kind === "text" ? P.shade : "#3e76b0")
          .child(entry.kind === "term"
            ? copyText(`hm-subv-t-${sub.subagentId}-${idx}`, entry.detail, { size: 11, color: P.paper })
            : div().flex().flex_col().gap(1)
              .child(div().font_family(ui).text_size(uiSz(10.5)).text_color(entry.kind === "text" ? P.versionLo : P.gold).child(entry.name))
              .when(!!entry.detail, (e2) => e2.child(copyText(`hm-subv-d-${sub.subagentId}-${idx}`, entry.detail, { size: 11, color: entry.kind === "text" ? P.ink : P.paper })))))))
      .when(!!this.actionNote, (e) => e.child(div().flex_none().px(10).py(3).bg(P.seaLo).border_t(1).border_color("#4a88c8")
        .child(copyText(`hm-subv-note-${sub.subagentId}`, this.actionNote, { size: 10.5, color: P.gold }))))
      .child(div().flex_none().px(8).py(6).bg(P.seaLo).border_t(2).border_color(P.line).flex().items_center().justify_between().gap(6)
        .child(div().flex().items_center().gap(5)
          .when(!inPane, (e) => e.child(btn("hm-subv-pane", "開啟窗格 ▸", P.seaHi, P.paper, () => {
            if (p.overlay) closeOverlay(p.overlay);
            openSubagentPane(sub, { edition: X.key, place: "right" });
          }, isHook ? "在分割窗格開啟這個檢視" : "在分割窗格開啟這個 subagent 終端機")))
          .child(btn("hm-subv-parent", "上層", P.seaHi, P.paper, () => {
            if (sub.parent) run("agent.focus", { terminal: sub.parent });
          }, `切到上層 agent（${sub.parent}）`))
          .child(btn("hm-subv-reply", "回覆…", P.versionLo, P.paper, (e) => {
            dialogWithSubagent(sub, { edition: X.key, anchor: e.bounds ?? null, demo: this.demo });
          }, isHook ? `傳訊息給上層 agent（${sub.parent}）` : `直接傳訊息給 ${sub.subagentId}`)))
        .child(div().flex().items_center().gap(5)
          .child(btn("hm-subv-stop", isHook ? "中斷上層" : "停止", "#9c3024", P.paper, async (_e, cx) => {
            const ok = await stopSubagent(sub);
            this.actionNote = ok
              ? (isHook ? `已對上層 ${sub.parent} 送出中斷。` : `已對 ${sub.subagentId} 送出中斷。`)
              : "中斷失敗。";
            cx.notify();
          }, isHook ? "這類 subagent 與上層共用行程 — 會對上層送出 Esc／中斷" : `對 ${sub.subagentId} 送出中斷`))
          .when(!isHook, (e) => e.child(btn("hm-subv-kill", "強制結束", P.blocked, P.line, async (_e, cx) => {
            const ok = await stopSubagent(sub, { kill: true });
            this.actionNote = ok ? `已結束 ${sub.subagentId}。` : "強制結束失敗。";
            cx.notify();
          }, `結束 subagent ${sub.subagentId}`)))
          .when(isHook, (e) => e.child(btn("hm-subv-dismiss", "隱藏", P.seaHi, P.paper, async () => {
            await subagentsStore.dismiss(sub.parent, sub.subagentId);
            if (p.overlay) closeOverlay(p.overlay);
            else if (p.pane) run("pane.close", { pane: p.pane });
          }, "從隊伍與世界隱藏這個 subagent")))
          .when(inPane && !!p.pane, (e) => e.child(btn("hm-subv-close-pane", "關閉", P.seaHi, P.paper, () => {
            run("pane.close", { pane: p.pane });
          }, "關閉這個檢視窗格")))));
  }
}

// Herdrmon settings dropdown popup (opened from the top bar's "Herdrmon ▾" button).
// Groups Soundtrack (current track + transport/volume + full list), Agent sprites,
// Animations toggle, Window frame selector, and Key bindings in one menu.

import { div } from "gpui-kit";
import { checking, closeOverlay, focused, openOverlay, props, run, setShared, shared, spaces } from "herdr";
import { P, animPref, blockShown, clip, copyText, icon, paneMode, setAnimPref, setPaneMode, txt, uiFont, uiSize, uiSz, upper, walker } from "./kit.js";
import { COLORWAYS, COLORWAY_KEYS, colorway, needsCompactColorPicker } from "./appearance.js";
import { EVO_DEMO_KEY } from "./evolution.js";
import { SOOTOPOLIS_DEMO_KEY } from "./demo-scenes.js";
import { gitStore, netEnabled } from "./git.js";
import { HOOKS_HELP, WORKTREES_KEY, agentHookState, agentLabel, installedHookAgents, loadHookAgents, setAgentsConnected, setWorktrees, worktreesEnabled } from "./agent-policy.js";
import { PANEL_SHORTCUTS_KEY, PANEL_STYLES, PANEL_STYLE_KEY, readPanelShortcuts, readPanelStyle, setPanelShortcut } from "./panels.js";
import { BATTLE_ON_KEY, battleScreenOn } from "./battle-view.js";
import { GLOBAL_VIEWS, GLOBAL_VIEW_KEY, normalizeGlobalView } from "./pc-model.js";
import { shinyOdds, themeHere } from "./model.js";
import { AFTER_WORK_KEY } from "./rayquaza.js";
import { RNG_REPORT_KEY, formatRngPosition, formatTrainerId, spaceKeyOf } from "./rolls.js";
import { SPACE_SORTS } from "./spaces.js";
import { OPTION_SECTIONS } from "./settings-model.js";
import { SHINY_ODDS, trainerId } from "./shiny.js";
import * as music from "./music.js";
import * as emu from "./emu.js";

const stop = (_e, cx) => cx.stop_propagation();
const SHINY_PRESETS = [
  { odds: SHINY_ODDS, label: "1/128" },
  { odds: 8192, label: "原版 1/8192" },
  { odds: 0, label: "關" },
];
const RNG_TIP = "綠寶石從 seed 0x0 開始，以 60 Hz 加上抽取次數推進。點這裡或執行 herdrmon.rng 取得目前的 frame 與 seed，再抓時機開新終端機。";
const DEMO_RNG = { tid: 0, frame: 0, seed: 0 };

export default class Options {
  init(pr, X, cx) {
    this.X = X;
    this.demo = !!pr.demo;
    this.section = OPTION_SECTIONS.some(({ id }) => id === pr?.section) ? pr.section : "look";
    this.index = null;
    this.loaded = false;
    this.track = -1;
    this.focus = cx.focus_handle();
    this.focus.focus();
    if (!this.demo && !checking()) {
      cx.spawn(async (cx) => { await loadHookAgents(); cx.notify(); });
      cx.spawn(async (cx) => {
        this.index = await music.loadIndex(X.key);
        this.loaded = true;
        await music.sync(this.index);
        cx.notify();
      });
      cx.timer.every(1000, (cx) => {
        if (!this.index) return;
        const n = music.position(this.index).n;
        if (n !== this.track) { this.track = n; cx.notify(); }
      });
    }
  }

  setPreference(key, value) {
    if (this.demo || checking()) return;
    if (key === "herdrmon.animations") setAnimPref(value);
    else if (key === WORKTREES_KEY) setWorktrees(value);
    else setShared(key, value);
  }

  trainerCard() {
    const ui = uiFont(), staticCard = this.demo || checking();
    const all = staticCard ? [] : spaces(), active = staticCard ? null : focused()?.space;
    const key = spaceKeyOf(all.find((space) => active != null && space.id === active) ?? all.find((space) => space.active));
    const tid = staticCard ? DEMO_RNG.tid : key ? trainerId(key) : null;
    const report = staticCard ? DEMO_RNG : shared(RNG_REPORT_KEY);
    return div().id("hm-opt-trainer-card").flex().items_center().justify_between().gap(8).px(10).py(6).bg(P.sea)
      .when(!staticCard, (e) => e.cursor_pointer().hover((s) => s.bg(P.seaHi)).on_click(() => run("herdrmon.rng", {})))
      .tooltip(RNG_TIP)
      .child(div().font_family(ui).text_size(uiSz(12.5)).text_color(P.paper).child("訓練家卡"))
      .child(div().flex().flex_col().items_end().font_family(ui).text_size(uiSz(11)).text_color(P.gold)
        .child(div().child(formatTrainerId(tid)))
        .child(div().text_color("#d4e8fc").child(report ? formatRngPosition(report) : "執行 herdrmon.rng 取樣")));
  }

  openTracks() {
    if (this.demo || checking()) return;
    const id = props()?.overlay;
    closeOverlay(id);
    openOverlay({ mod: "herdrmon", props: { role: "tracks", edition: this.X.key }, kind: "popup", width: 380, height: 550 });
  }

  openPokemon() {
    if (this.demo || checking()) return;
    const id = props()?.overlay;
    closeOverlay(id);
    openOverlay({ mod: "herdrmon", props: { role: "pokemon", edition: this.X.key }, kind: "dialog", width: 900, height: 620 });
  }

  openSprites() {
    if (this.demo || checking()) return;
    const id = props()?.overlay;
    closeOverlay(id);
    openOverlay({ mod: "herdrmon", props: { role: "sprites", edition: this.X.key }, kind: "dialog", width: 860, height: 560 });
  }

  openFonts() {
    if (this.demo || checking()) return;
    const id = props()?.overlay;
    closeOverlay(id);
    openOverlay({ mod: "herdrmon", props: { role: "fonts", edition: this.X.key }, kind: "dialog", width: 820, height: 540 });
  }

  openKeys() {
    if (this.demo || checking()) return;
    const id = props()?.overlay;
    closeOverlay(id);
    openOverlay({ mod: "herdrmon", props: { role: "keys", edition: this.X.key }, kind: "dialog", width: 900, height: 640 });
  }

  openEmulator() {
    if (this.demo || checking()) return;
    const id = props()?.overlay;
    closeOverlay(id);
    emu.openEmulatorLauncher(this.X);
  }

  startSootopolisDemo() {
    if (this.demo || checking()) return;
    const cur = shared(SOOTOPOLIS_DEMO_KEY), evolution = shared(EVO_DEMO_KEY);
    const restorePaneMode = cur?.restorePaneMode ?? evolution?.restorePaneMode ?? (!blockShown("world") && paneMode() === "maximized" ? "maximized" : null);
    if (!blockShown("world") && paneMode() === "maximized") setPaneMode("split");
    setShared(SOOTOPOLIS_DEMO_KEY, {
      action: "play",
      token: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      restorePaneMode,
    });
    if (evolution) setShared(EVO_DEMO_KEY, null);
    closeOverlay(props()?.overlay);
  }

  startEvolutionDemo() {
    if (this.demo || checking()) return;
    const cur = shared(EVO_DEMO_KEY), sootopolis = shared(SOOTOPOLIS_DEMO_KEY);
    const maximized = !blockShown("world") && paneMode() === "maximized";
    const restorePaneMode = cur?.restorePaneMode ?? sootopolis?.restorePaneMode ?? (maximized ? "maximized" : null);
    if (maximized) setPaneMode("split");
    setShared(EVO_DEMO_KEY, { action: "play", token: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, restorePaneMode });
    closeOverlay(props()?.overlay);
  }

  stopSootopolisDemo() {
    if (this.demo || checking()) return;
    const cur = shared("herdrmon.sootopolisDemo");
    if (cur?.restorePaneMode) setPaneMode(cur.restorePaneMode);
    setShared("herdrmon.sootopolisDemo", null);
  }

  render() {
    const X = this.X;
    const ui = uiFont();
    if (checking()) {
      const checkRow = (id, label, value) => div().id(id).flex().items_center().justify_between().px(10).py(6).bg(P.sea)
        .child(div().font_family(ui).text_size(uiSz(12.5)).text_color(P.paper).child(label))
        .child(div().px(6).py(1).rounded(3).border(1).border_color(P.line).bg(P.seaLo)
          .child(div().font_family(ui).text_size(uiSz(11)).text_color(P.gold).child(value)));
      return div().id("hm-options-menu").size_full().flex().flex_col().bg(P.sea).border(2).border_color(P.line)
        .child(div().px(10).py(5).bg(P.versionLo).border_b(2).border_color(P.line)
          .child(txt("HERDRMON 設定", { size: 13, color: P.paper, shadow: P.line })))
        .child(div().id("hm-opt-music-empty").px(10).py(6).bg(P.sea)
          .child(div().font_family(ui).text_size(uiSz(12.5)).text_color(P.paper).child("配樂 · 沒有配樂")))
        .when(this.section === "tools", (e) => e.child(this.trainerCard())
          .child(checkRow("hm-opt-ray-after-work", "收工時召喚 Rayquaza", "關")))
        .child(checkRow("hm-opt-net", "PR 與 git fetch", "關"))
        .child(checkRow("hm-opt-frame", "視窗外框", "1 / 20"));
    }
    const n = X.frameN?.() ?? 1;
    const pref = animPref();
    const sfxOn = shared("herdrmon.sfx") === true, follows = music.following();
    const follow = () => music.setFollow(this.index, !follows, themeHere(X, gitStore.snapshot())?.track);
    const netOn = netEnabled();
    const worktreesOn = worktreesEnabled();
    const hookAgents = this.demo ? null : installedHookAgents();
    const noHooks = Array.isArray(hookAgents) && hookAgents.length === 0;
    const hooks = agentHookState();
    const connected = !noHooks && Array.isArray(hookAgents);
    const toggleAgents = (cx) => {
      if (this.demo || checking() || this.connecting) return;
      this.connecting = true;
      cx.notify();
      cx.spawn(async (cx) => {
        await setAgentsConnected(!connected);
        this.connecting = false;
        cx.notify();
      });
    };
    const agentNames = (hookAgents ?? []).map(agentLabel).join(", ");
    const agentsNote = connected
      ? [`已連接：${agentNames}。Herdrmon 會顯示它們與 subagent 正在做什麼。已經開著的 agent 請重新啟動。`,
        ...hooks.pending.map(({ agent, hint }) => `${agentLabel(agent)}: ${hint}`)].join("\n")
      : hooks.available || this.demo
        ? "已關閉。開啟後 Herdrmon 才能顯示 agent 的 subagent，並把下方的 worktree 規則交給它們。"
        : "要先執行一次 Herdrmon 安裝程式才能使用。";
    const panelShortcuts = readPanelShortcuts(shared(PANEL_SHORTCUTS_KEY));
    const gender = shared("herdrmon.trainerGender") === "may" ? "may" : "brendan";
    const currentTrainerColor = colorway(shared("herdrmon.trainerColor"));
    const trainerColor = currentTrainerColor.key;
    const TRAINER_COLORS = COLORWAY_KEYS.map((key) => COLORWAYS[key]);
    const compactColorPicker = needsCompactColorPicker(uiSize());
    const stepTrainerColor = (delta = 1) => {
      const idx = TRAINER_COLORS.findIndex((x) => x.key === trainerColor);
      this.setPreference("herdrmon.trainerColor", TRAINER_COLORS[(idx + delta + TRAINER_COLORS.length) % TRAINER_COLORS.length].key);
    };
    const sortKey = shared("herdrmon.sort") ?? "manual";
    const sortIdx = Math.max(0, SPACE_SORTS.findIndex((s) => s.key === sortKey));
    const sortCur = SPACE_SORTS[sortIdx];
    const stepSort = (delta) => this.setPreference("herdrmon.sort", SPACE_SORTS[(sortIdx + delta + SPACE_SORTS.length) % SPACE_SORTS.length].key);
    const PANE_MODES = [
      { key: "hidden", label: "隱藏", tip: "隱藏終端機（只看世界）" },
      { key: "split", label: "並排", tip: "同時顯示終端機與世界" },
      { key: "maximized", label: "最大", tip: "終端機最大化（隱藏世界）" },
    ];
    const curPaneMode = paneMode();
    const panelStyle = readPanelStyle(shared(PANEL_STYLE_KEY));
    const globalView = normalizeGlobalView(shared(GLOBAL_VIEW_KEY));
    const stepPanelStyle = () => {
      const i = PANEL_STYLES.findIndex(({ key }) => key === panelStyle);
      this.setPreference(PANEL_STYLE_KEY, PANEL_STYLES[(i + 1) % PANEL_STYLES.length].key);
    };
    const stepPaneMode = () => {
      if (this.demo || checking()) return;
      const idx = PANE_MODES.findIndex((m) => m.key === curPaneMode);
      setPaneMode(PANE_MODES[(idx + 1) % PANE_MODES.length].key);
    };
    const pill = (id, label, onClick, { active = false, tip = null } = {}) => div().id(id)
      .px(6).py(1).rounded(3).border(1).border_color(active ? P.gold : P.line).cursor_pointer()
      .bg(active ? P.pick : P.seaLo)
      .hover((s) => s.bg(active ? P.pick : P.seaHi).border_color(P.gold))
      .on_mouse_down("left", stop)
      .when(!!tip, (e) => e.tooltip(tip))
      .on_click(onClick)
      .child(div().font_family(ui).text_size(uiSz(11)).text_color(active ? P.line : P.paper).child(label));

    const row = (id, label, right, onClick) => div().id(id)
      .flex().items_center().justify_between().gap(8).px(10).py(6).cursor_pointer()
      .bg(P.sea).hover((s) => s.bg(P.seaHi))
      .on_click(onClick)
      .child(div().font_family(ui).text_size(uiSz(12.5)).text_color(P.paper).child(label))
      .when(!!right, (e) => e.child(right));

    const trainerPill = (key, label) => {
      const sprite = X.art.walkers[`${key}_${trainerColor}`] ? `${key}_${trainerColor}` : `${key}_green`;
      const preview = walker(X, sprite, "down", false, `hm-opt-tr-${key}-preview`, 1);
      return div().id(`hm-opt-tr-${key}`)
        .w(38).h(38).flex().items_center().justify_center().rounded(4).border(1)
        .border_color(gender === key ? P.gold : P.line).cursor_pointer()
        .bg(gender === key ? P.pick : P.seaLo)
        .hover((s) => s.bg(gender === key ? P.pick : P.seaHi).border_color(P.gold))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.setPreference("herdrmon.trainerGender", key); })
        .tooltip(label)
        .child(preview);
    };

    const colorChoice = (tc) => div().id(`hm-opt-tc-${tc.key}`)
      .flex().items_center().gap(4).px(6).py(1).rounded(3).border(1)
      .border_color(trainerColor === tc.key ? P.gold : P.line).cursor_pointer()
      .bg(trainerColor === tc.key ? P.pick : P.seaLo)
      .hover((s) => s.bg(trainerColor === tc.key ? P.pick : P.seaHi).border_color(P.gold))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { cx.stop_propagation(); this.setPreference("herdrmon.trainerColor", tc.key); })
      .child(div().w(7).h(7).rounded(4).bg(tc.bright).border(1).border_color(P.line))
      .child(div().font_family(ui).text_size(uiSz(11)).text_color(trainerColor === tc.key ? P.line : P.paper).child(tc.label));

    const gameColorControls = compactColorPicker
      ? div().flex().items_center().gap(3)
        .child(pill("hm-opt-tc-prev", "◂", (_e, cx) => { cx.stop_propagation(); stepTrainerColor(-1); }, { tip: "上一個配色" }))
        .child(div().id("hm-opt-tc-current").flex().items_center().gap(4).px(6).py(1).rounded(3)
          .bg(P.seaLo).border(1).border_color(P.gold)
          .child(div().w(7).h(7).rounded(4).bg(currentTrainerColor.bright).border(1).border_color(P.line))
          .child(div().font_family(ui).text_size(uiSz(11)).text_color(P.paper).child(currentTrainerColor.label)))
        .child(pill("hm-opt-tc-next", "▸", (_e, cx) => { cx.stop_propagation(); stepTrainerColor(1); }, { tip: "下一個配色" }))
      : div().flex().items_center().gap(3).children(TRAINER_COLORS.map(colorChoice));

    const musicBlock = () => {
      const ix = this.index;
      if (!ix) {
        return div().id("hm-opt-music-empty").px(10).py(6).bg(P.sea).flex().items_center().justify_between().gap(8)
          .when(this.loaded, (e) => e.cursor_pointer().hover((s) => s.bg(P.seaHi)).on_click(() => this.openTracks())
            .tooltip("點擊查看如何加入配樂（單一檔案、--tracks 或資料夾）"))
          .child(div().font_family(ui).text_size(uiSz(12.5)).text_color(P.paper).child("配樂"))
          .child(div().font_family(ui).text_size(uiSz(11)).text_color(this.loaded ? P.gold : "#a8c0d8")
            .child(this.loaded ? "沒有配樂：看說明 ›" : "載入中…"));
      }
      const p = music.position(ix), t = ix.tracks[p.n];
      const muted = p.muted || p.vol === 0;
      const speaker = muted ? "🔇" : p.vol < 50 ? "🔈" : "🔊";
      return div().id("hm-opt-music").flex().flex_col().gap(5).px(10).py(6).bg(P.sea)
        .child(div().id("hm-opt-music-open").flex().items_center().justify_between().gap(6).cursor_pointer()
          .rounded(4).px(6).py(3).bg(P.seaLo).border(1).border_color("#4a88c8")
          .hover((s) => s.bg(P.seaHi).border_color(P.gold))
          .on_click(() => this.openTracks())
          .tooltip("開啟完整曲目清單")
          .child(div().flex().items_center().gap(5).min_w(0).flex_1()
            .child(div().font_family(ui).text_size(uiSz(11)).text_color(p.playing ? P.gold : "#a8c0d8").child(p.playing ? "▶" : "⏸"))
            .child(div().font_family(ui).text_size(uiSz(12)).text_color(P.paper).truncate()
              .child(`${String(t.n).padStart(3, "0")} ${clip(upper(t.name), 22)}`)))
          .child(div().font_family(ui).text_size(uiSz(10.5)).text_color(P.gold).flex_none().child("曲目 ›")))
        .child(div().flex().items_center().justify_between().gap(6)
          .child(div().flex().items_center().gap(3)
            .child(pill("hm-opt-tr-prev", "⏮", (e, cx) => { cx.stop_propagation(); music.skip(ix, -1); }, { tip: "上一首" }))
            .child(pill("hm-opt-tr-play", p.playing ? "⏸" : "▶", (e, cx) => { cx.stop_propagation(); music.toggle(ix); }, { active: p.playing, tip: p.playing ? "暫停" : "播放" }))
            .child(pill("hm-opt-tr-next", "⏭", (e, cx) => { cx.stop_propagation(); music.skip(ix, 1); }, { tip: "下一首" })))
          .child(div().flex().items_center().gap(3)
            .child(pill("hm-opt-tr-mute", speaker, (e, cx) => { cx.stop_propagation(); music.toggleMute(ix); }, { tip: muted ? "取消靜音" : "靜音" }))
            .child(pill("hm-opt-tr-vdown", "−", (e, c) => { c.stop_propagation(); music.setVolume(ix, p.vol - 10, c); }, { tip: "調低音量" }))
            .child(div().w(34).flex().justify_center().font_family(ui).text_size(uiSz(11)).text_color(muted ? "#88a8c8" : P.paper).child(`${p.vol}%`))
            .child(pill("hm-opt-tr-vup", "+", (e, c) => { c.stop_propagation(); music.setVolume(ix, p.vol + 10, c); }, { tip: "調高音量" }))));
    };

    const separator = () => div().h(1).bg(P.seaLo);
    const sectionTab = (section) => {
      const active = this.section === section.id;
      return div().id(`hm-opt-section-${section.id}`).flex_1().min_w(0)
        .flex().items_center().justify_center().gap(4).px(4).py(5)
        .bg(active ? P.pick : P.seaLo).border(1).border_color(active ? P.gold : P.line)
        .cursor_pointer().hover((s) => s.bg(active ? P.pick : P.seaHi).border_color(P.gold))
        .on_mouse_down("left", stop)
        .on_click((_e, cx) => { cx.stop_propagation(); this.section = section.id; cx.notify(); })
        .tooltip(section.description)
        .child(icon(X, section.species, false, `hm-opt-section-${section.id}-icon`, 0.5))
        .child(div().min_w(0).truncate().font_family(ui).text_size(uiSz(10.5))
          .text_color(active ? P.line : P.paper).child(section.label));
    };

    const sections = {
      look: [
        row("hm-opt-trainer", "訓練家",
          div().flex().items_center().gap(3)
            .child(trainerPill("brendan", "Brendan"))
            .child(trainerPill("may", "May")),
          () => this.setPreference("herdrmon.trainerGender", gender === "brendan" ? "may" : "brendan"))
          .tooltip("你在世界裡的角色（Brendan 或 May）"),
        separator(),
        row("hm-opt-trainer-color", "遊戲配色", gameColorControls, () => stepTrainerColor(1))
          .tooltip("訓練家服裝與介面的配色：綠寶石、紅寶石或藍寶石"),
        separator(),
        row("hm-opt-pokemon", "我的寶可夢…",
          div().font_family(ui).text_size(uiSz(11)).text_color("#d4e8fc").child("隊伍／電腦／圖鑑／道具"),
          () => this.openPokemon()),
        separator(),
        row("hm-opt-sprites", "Agent 圖像…",
          div().font_family(ui).text_size(uiSz(11)).text_color("#d4e8fc").child("第 1–3 世代／自訂"),
          () => this.openSprites()),
        separator(),
        row("hm-opt-fonts", "字型…",
          div().font_family(ui).text_size(uiSz(11)).text_color("#d4e8fc").child("地區／像素／介面／終端機"),
          () => this.openFonts()),
        separator(),
        row("hm-opt-frame", "視窗外框",
          div().flex().items_center().gap(4)
            .child(pill("hm-opt-fr-prev", "◂", (_e, cx) => { cx.stop_propagation(); this.setPreference("herdrmon.frame", ((n + 18) % 20) + 1); }))
            .child(div().w(48).flex().justify_center().font_family(ui).text_size(uiSz(11.5)).text_color(P.paper).child(`${n} / 20`))
            .child(pill("hm-opt-fr-next", "▸", (_e, cx) => { cx.stop_propagation(); this.setPreference("herdrmon.frame", (n % 20) + 1); })),
          () => this.setPreference("herdrmon.frame", (n % 20) + 1)),
      ],
      work: [
        row("hm-opt-panes", "終端機",
          div().flex().items_center().gap(3)
            .children(PANE_MODES.map((m) => pill(`hm-opt-pane-${m.key}`, m.label, (_e, cx) => {
              cx.stop_propagation();
              if (!this.demo && !checking()) setPaneMode(m.key);
            }, { active: curPaneMode === m.key, tip: m.tip }))),
          stepPaneMode).tooltip("終端機版面：隱藏（只看世界）、並排（兩者）或最大（只看終端機）"),
        separator(),
        row("hm-opt-sort", "空間排序",
          div().flex().items_center().gap(4)
            .child(pill("hm-opt-sort-prev", "◂", (_e, cx) => { cx.stop_propagation(); stepSort(-1); }))
            .child(div().w(56).flex().justify_center().font_family(ui).text_size(uiSz(11.5)).text_color(P.paper).child(sortCur.label))
            .child(pill("hm-opt-sort-next", "▸", (_e, cx) => { cx.stop_propagation(); stepSort(1); })),
          () => stepSort(1)).tooltip("空間的順序：手動、最近、名稱或狀態（釘選的永遠在前）"),
        separator(),
        row("hm-opt-panel-shortcuts", "上方列面板",
          div().flex().items_center().gap(3)
            .child(pill("hm-opt-panel-files", "檔案", (_e, cx) => {
              cx.stop_propagation();
              this.setPreference(PANEL_SHORTCUTS_KEY, setPanelShortcut(panelShortcuts, "files", !panelShortcuts.files));
            }, { active: panelShortcuts.files, tip: "在上方列顯示「檔案」" }))
            .child(pill("hm-opt-panel-changes", "變更", (_e, cx) => {
              cx.stop_propagation();
              this.setPreference(PANEL_SHORTCUTS_KEY, setPanelShortcut(panelShortcuts, "changes", !panelShortcuts.changes));
            }, { active: panelShortcuts.changes, tip: "在上方列顯示「變更」" })),
          () => {}).tooltip("只是捷徑；隱藏時 ctrl-shift-1/2 仍可使用"),
        // Their look only matters once a top-bar panel is on, so it sits right below them.
        ...(panelShortcuts.files || panelShortcuts.changes ? [
          separator(),
          row("hm-opt-panel-style", "檔案與變更",
            div().flex().items_center().gap(3)
              .children(PANEL_STYLES.map((style) => pill(`hm-opt-panel-style-${style.key}`, style.label, (_e, cx) => {
                cx.stop_propagation();
                this.setPreference(PANEL_STYLE_KEY, style.key);
              }, { active: panelStyle === style.key, tip: style.tip }))),
            stepPanelStyle).tooltip("檔案與變更面板的樣式：經典、背包清單或完整背包畫面"),
        ] : []),
        separator(),
        row("hm-opt-global-view", "全域檢視",
          div().flex().items_center().gap(3)
            .children(GLOBAL_VIEWS.map((view) => pill(`hm-opt-global-view-${view.key}`, view.label, (_e, cx) => {
              cx.stop_propagation();
              this.setPreference(GLOBAL_VIEW_KEY, view.key);
            }, { active: globalView === view.key, tip: view.tip }))),
          () => this.setPreference(GLOBAL_VIEW_KEY, globalView === "pc" ? "sanctuary" : "pc"))
          .tooltip("「N 工作中」（ctrl-shift-v）開啟的畫面：117 號道路保護區或電腦盒子"),
        separator(),
        row("hm-opt-battle", "對戰畫面",
          pill("hm-opt-battle-pill", battleScreenOn() ? "開" : "關", (_e, cx) => { cx.stop_propagation(); this.setPreference(BATTLE_ON_KEY, !battleScreenOn()); }, { active: battleScreenOn() }),
          () => this.setPreference(BATTLE_ON_KEY, !battleScreenOn())).tooltip("每個正在對戰的 session 在終端機右上角各開一格（可以拖到別的角落），跟著右側世界的戰況變化"),
        separator(),
        row("hm-opt-anim", "動畫",
          pill("hm-opt-anim-pill", pref ? "開" : "關", (_e, cx) => { cx.stop_propagation(); this.setPreference("herdrmon.animations", !pref); }, { active: pref }),
          () => this.setPreference("herdrmon.animations", !pref)),
        separator(),
        row("hm-opt-net", "PR 與 git fetch",
          pill("hm-opt-net-pill", netOn ? "開" : "關", (_e, cx) => { cx.stop_propagation(); this.setPreference("herdrmon.net", !netOn); }, { active: netOn, tip: netOn ? "PR 檢查與 git fetch 已開啟" : "PR 檢查與 git fetch 已關閉" }),
          () => this.setPreference("herdrmon.net", !netOn)),
        separator(),
        row("hm-opt-agents", "連接我的 agent",
          pill("hm-opt-agents-pill", this.connecting ? "…" : connected ? "開" : "關", (_e, cx) => { cx.stop_propagation(); toggleAgents(cx); },
            { active: connected, tip: connected ? "從你的 agent 移除 Herdrmon 的 hook" : "在這台電腦的 agent 加入 Herdrmon 的 hook" }),
          (_e, cx) => toggleAgents(cx)),
        div().id("hm-opt-agents-note").px(10).pb(6).bg(P.sea)
          .child(copyText("hm-opt-agents-text", agentsNote, { size: 10.5, color: hooks.pending.length && connected ? P.gold : "#d4e8fc" })),
        separator(),
        row("hm-opt-worktrees", "Agent 使用 worktree",
          div().flex().items_center().gap(6)
            .when(noHooks, (e) => e.child(div().id("hm-opt-worktrees-nohooks").font_family(ui).text_size(uiSz(11)).text_color(P.gold).child("請先連接 agent")))
            .child(pill("hm-opt-worktrees-pill", worktreesOn ? "開" : "關", (_e, cx) => { cx.stop_propagation(); this.setPreference(WORKTREES_KEY, !worktreesOn); }, { active: worktreesOn && !noHooks, tip: noHooks ? `還沒安裝 agent hook，所以不會套用到任何 agent。${HOOKS_HELP}` : worktreesOn ? "Agent 會在 git worktree 裡開發功能" : "Agent 在啟動時的資料夾工作" })),
          () => this.setPreference(WORKTREES_KEY, !worktreesOn)),
        div().id("hm-opt-worktrees-note").px(10).pb(6).bg(P.sea)
          .child(copyText("hm-opt-worktrees-text", noHooks
            ? "Agent 開發與修正時使用各自的 git worktree，放在 Herdr 的 worktree 資料夾。需要先連接 agent。"
            : "Agent 開發與修正時使用各自的 git worktree，放在 Herdr 的 worktree 資料夾。新的 session 會套用；OpenCode 與 Pi 在下一次輸入時套用。",
          { size: 10.5, color: "#d4e8fc" })),
      ],
      sound: [
        musicBlock(),
        ...(this.index ? [row("hm-opt-follow", "配樂跟著地圖換",
          pill("hm-opt-follow-pill", follows ? "開" : "關", (_e, cx) => { cx.stop_propagation(); follow(); }, { active: follows, tip: "播放目前地圖的主題曲，走到別的地方就換曲；道館對戰時換成對戰曲。自己選曲或換上下一首會關掉。" }), follow)] : []),
        separator(),
        row("hm-opt-sfx", "音效",
          pill("hm-opt-sfx-pill", sfxOn ? "開" : "關", (_e, cx) => { cx.stop_propagation(); this.setPreference("herdrmon.sfx", !sfxOn); }, { active: sfxOn, tip: "agent 完成或卡住的提示音，以及丟球、叫聲、招式、對戰和進化的音效（要先執行 node tools/install.mjs --music game）" }),
          () => this.setPreference("herdrmon.sfx", !sfxOn)),
      ],
      tools: () => {
        const odds = this.demo ? SHINY_ODDS : shinyOdds();
        const afterWork = !this.demo && shared(AFTER_WORK_KEY) === true;
        const toggleAfterWork = () => this.setPreference(AFTER_WORK_KEY, !afterWork);
        const activeEmu = this.demo ? null : shared(emu.EMU_KEY);
        const preset = SHINY_PRESETS.findIndex((entry) => entry.odds === odds);
        const stepOdds = () => this.setPreference("herdrmon.shinyOdds", SHINY_PRESETS[(preset + 1) % SHINY_PRESETS.length].odds);
        return [
          this.trainerCard(),
          separator(),
          row("hm-opt-shiny-odds", "異色機率",
            pill("hm-opt-shiny-preset", SHINY_PRESETS[preset]?.label ?? `自訂 1/${odds}`, (_e, c) => {
              c.stop_propagation(); stepOdds();
            }), stepOdds).tooltip("依序切換 1/128 → 原版 1/8192 → 關。會套用到現有的 PID 結果。"),
          separator(),
          row("hm-opt-ray-after-work", "收工時召喚 Rayquaza",
            pill("hm-opt-ray-after-work-pill", afterWork ? "開" : "關", (_e, c) => {
              c.stop_propagation(); toggleAfterWork();
            }, { active: afterWork }), toggleAfterWork)
            .tooltip("最後一個工作中的 agent 停下、而且沒有人卡住時，也召喚 Rayquaza。"),
          separator(),
          row("hm-opt-evolution-demo", "播放進化展示",
            pill("hm-opt-evolution-play", "播放", (_e, cx) => {
              cx.stop_propagation();
              this.startEvolutionDemo();
            }, { active: true, tip: "預覽異色 Treecko 進化成 Grovyle" }), () => this.startEvolutionDemo())
            .tooltip("預覽進化，不會改動你的夥伴"),
          separator(),
          row("hm-opt-sootopolis-demo", "播放琉璃市展示",
            (() => {
              const demoActive = !this.demo && shared("herdrmon.sootopolisDemo")?.action === "play";
              return div().flex().items_center().gap(4)
                .child(pill("hm-opt-sootopolis-play", demoActive ? "重播" : "播放", (_e, cx) => {
                  cx.stop_propagation();
                  this.startSootopolisDemo();
                }, { active: true, tip: "播放 Groudon／Kyogre／Rayquaza 的琉璃市劇情" }))
                .when(demoActive, (e) => e.child(pill("hm-opt-sootopolis-stop", "停止", (_e, cx) => {
                  cx.stop_propagation();
                  this.stopSootopolisDemo();
                }, { tip: "離開展示，回到原本的畫面" })));
            })(),
            () => this.startSootopolisDemo())
            .tooltip("播放忠於原作的琉璃市傳說展示，不影響終端機"),
          separator(),
          row("hm-opt-emu", "玩 ROM…",
            div().font_family(ui).text_size(uiSz(11)).text_color(activeEmu?.terminal ? P.gold : "#d4e8fc")
              .child(activeEmu?.terminal ? `${activeEmu.system}: ${clip(activeEmu.name, 16)}` : "GB · GBC · GBA"),
            () => this.openEmulator()).tooltip("在 Herdrmon 裡玩你自己的 .gb／.gbc／.gba ROM"),
          separator(),
          row("hm-opt-keys", "快捷鍵…",
            div().font_family(ui).text_size(uiSz(11)).text_color("#d4e8fc").child("分組列表"),
            () => this.openKeys()),
        ];
      },
    };
    const selected = OPTION_SECTIONS.find(({ id }) => id === this.section) ?? OPTION_SECTIONS[0];

    return div().id("hm-options-menu").size_full().flex().flex_col().bg(P.sea).border(2).border_color(P.line)
      .track_focus(this.focus)
      .on_key_down((e) => { if (e.key === "escape") closeOverlay(props()?.overlay); })
      .child(div().px(10).py(5).bg(P.versionLo).border_b(2).border_color(P.line)
        .child(txt("HERDRMON 設定", { size: 13, color: P.paper, shadow: P.line })))
      .child(div().flex().gap(4).p(5).bg(P.seaLo).border_b(2).border_color(P.line)
        .children(OPTION_SECTIONS.map(sectionTab)))
      .child(div().flex().items_center().gap(6).px(10).py(4).bg(P.versionLo).border_b(1).border_color(P.line)
        .child(icon(X, selected.species, false, `hm-opt-heading-${selected.id}`, 0.5))
        .child(div().flex_1().min_w(0).child(copyText(`hm-opt-desc-${selected.id}`, selected.description, { size: 10.5, color: "#d4e8fc" }))))
      .child(div().flex_1().min_h(0).overflow_y_scroll().children(selected.id === "tools" ? sections.tools() : sections[selected.id]));
  }
}

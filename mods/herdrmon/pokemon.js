// "My Pokémon": the starter choice, then your party, bag, waiting wild Pokémon, Gyms, Pokédex, items and Day Care with one
// Pokémon's full summary beside them. Opened from the party strip, Options or herdrmon.pokemon.
// All rules live in roster.js, league.js and growth.js; this role only draws them and saves the result.
import { div, image } from "gpui-kit";
import { ScrollHandle } from "gpui-base";
import { checking, closeOverlay, focused, props, setShared, shared, spaces } from "herdr";
import { P, animPref, battleBox, front, icon, renderBallFx, txt, uiFont, uiSz, upper } from "./kit.js";
import { CAUGHT_MS, THROW_MS } from "./balls.js";
import { roster, saveRoster, shinyOdds, towns } from "./model.js";
import { ROADS_KEY, dayOf, fieldMapOf, homesOf, moveToRoad, outbreakOn } from "./scenes.js";
import { ABILITY_NAMES, GROUP_NAMES } from "./editions/names.js";
import { monLabel } from "./editions/pokedex.js";
import { MOVE_STATS } from "./editions/battle-data.js";
import { MOVES } from "./editions/growth-data.js";
import { MOVE_TEXT } from "./editions/move-text.js";
import {
  BADGES, ITEMS, ROSTER_CAP, TEAM_SIZE, WILD_CAP, applyItem, badgeCount, bagOf, boxList, caughtCount, chooseStarter, claimPrize, decideMove, forBattle, forMon, fromDaycare, hasRoster, itemName,
  itemsText, letGo, midTask, moveUp, nameOf, nextMilestone, onDuty, readRoster, release, swapIn, takeEgg, takeItem, throwBalls, toBag, toDaycare, toTeam, useUp,
} from "./roster.js";
import { AILMENTS, barredBy, beatSound, beatsOf, heldBy, helps, lockedIn, movesOf, mustSwitch, onField, opening, passesOn, takeTurn, wonBattle } from "./battle.js";
import * as music from "./music.js";
import { pickAttack } from "./attacks.js";
import { FILM_MS, MOVE_MS, filmMs, filmOf } from "./move-films.js";
import { battleScene, hpBox, picturesOf, readAhead, trimmed } from "./battle-scene.js";
import { LEAGUE, isRematch, leaderBlock, nextLeader, settleChallenge, startChallenge } from "./league.js";
import { STORY, nextStory } from "./story.js";
import {
  MAX_LEVEL, NATURES, STAT_LABELS, TYPE_LABELS, abilityOf, compatibility, evolutionHints, expAt, expRatio, genderOf, growthOf, moveLabel,
  natureEffect, natureOf, statsOf,
} from "./growth.js";

const TABS = [["team", "隊伍"], ["bag", "電腦"], ["wild", "野生"], ["gym", "道館"], ["dex", "圖鑑"], ["items", "道具"], ["daycare", "培育屋"]];
const MET = { starter: "最初的夥伴", wild: "野外捕捉", egg: "從蛋孵化" };
const BALLS = { poke: "精靈球", great: "超級球", ultra: "高級球", master: "大師球" };
const SORTS = [["recent", "最近加入"], ["level", "等級"], ["dex", "圖鑑編號"], ["ivs", "個體值合計"]];
const SCENE = 3.5; // logical px per game pixel
const GRASS = 1.6; // logical px per game pixel on a wild card
const PAGE = { bag: 30, dex: 40 };
const rand16 = () => Math.floor(Math.random() * 65536);
const stop = (_e, cx) => cx.stop_propagation();
const label = (s, { size = 12, color = P.paper } = {}) => div().font_family(uiFont()).text_size(uiSz(size)).text_color(color).child(String(s));
const button = (id, text, onClick, { on = true, active = false, danger = false, tip = null } = {}) => div().id(id).flex_none().px(7).py(3).rounded(4)
  .bg(danger ? P.pickLo : active ? P.pick : P.seaHi).border(2).border_color(active ? P.gold : P.line)
  .when(!on, (e) => e.opacity(0.4)).when(!!tip, (e) => e.tooltip(tip))
  .when(on, (e) => e.cursor_pointer().hover((s) => s.border_color(P.gold)).on_mouse_down("left", stop).on_click(onClick))
  .child(label(text, { size: 11.5 }));

const dateOf = (at) => { const d = new Date(at); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
/** A move's tooltip: what the battles here use, then the game's own description, and why it can't be used. */
function moveTip(move, barred) {
  const [type, power, accuracy, pp] = MOVE_STATS[move] ?? [];
  if (!type) return null;
  return [`${moveLabel(move)} · ${TYPE_LABELS[type]}`, `威力 ${power || "—"} · 命中 ${accuracy || "必中"} · PP ${pp}`, MOVE_TEXT[MOVES[move]], barred].filter(Boolean).join("\n");
}
const titleOf = ({ key, name }) => `${LEAGUE.findIndex((other) => other.key === key) < BADGES ? "館主" : key === LEAGUE.at(-1).key ? "冠軍" : "四天王"} ${name}`;
/** The challenge being played, kept when the window closes so it can't be used to get out of a loss.
 *  shortcut: gone when the app restarts, which costs nothing; save it with the roster if that gets abused. */
let ongoing = null;
const ordinary = (own) => own.wild.filter((foe) => !foe.balls).map((foe) => foe.id);

function sample() {
  let n = 7;
  return chooseStarter(readRoster(null), "treecko", { at: 0, rand16: () => (n = n * 75 % 65537) & 0xFFFF });
}

export default class Pokemon {
  init(pr, X, cx) {
    this.X = X; this.cx = cx;
    this.live = !pr.demo && !checking();
    this.fight = this.live ? ongoing : null; this.tab = pr.tab ?? (this.fight ? "gym" : "team"); this.thrown = null; this.sel = null; this.page = 0; this.box = { sort: "recent", type: null, shiny: false, evolves: false }; this.typesOpen = false; this.item = null; this.releasing = null; this.picks = null; this.note = null;
    this.scroll = ScrollHandle.new();
    this.focus = cx.focus_handle();
    if (this.live) cx.timer.after(40, () => this.focus.focus());
    if (this.fight) this.score();
  }

  close() { this.closed = true; this.scroll?.release(); if (this.fight) { this.fight.beats = null; if (this.tab === "gym") this.tune(); } }

  /** A battle's track over the music that plays, or without `num` that music again. One at a time, in order. */
  tune(num) {
    this.tuning = (this.tuning ?? Promise.resolve()).then(async () => {
      const index = await music.loadIndex(this.X.key);
      if (index) await (num ? music.interlude(index, num) : music.resume(index));
    }).catch(() => {});
  }

  /** The music for what is on show: the battle's while one goes on. */
  score() {
    const { leader, won } = this.fight ?? {}, { battles } = this.X.soundtrack;
    this.tune(this.tab !== "gym" || !leader || won != null ? undefined
      : LEAGUE.indexOf(leader) < BADGES ? battles.leader : leader === LEAGUE.at(-1) ? battles.champion : battles.elite);
  }

  /** Another tab. A battle still going on waits for you in 道館. */
  open(tab, cx) {
    const moved = tab !== this.tab;
    this.tab = tab; this.page = 0; this.thrown = null; this.picks = null; this.note = null;
    if (this.fight) this.fight.beats = null;
    if (this.fight && (moved || this.fight.won != null)) this.score();
    if (this.fight?.won != null) this.fight = null;
    cx.notify();
  }

  save(next, cx, { evolved = [], refused = "現在不能這麼做。", done = null } = {}) {
    if (!this.live) return;
    // An edit that isn't allowed returns the roster it was given.
    this.note = next === this.own ? refused : done;
    if (next !== this.own) saveRoster(next, evolved);
    this.releasing = null;
    cx.notify();
  }

  render() {
    const own = this.own = this.live ? roster() : sample();
    if (this.sel && !own.mons[this.sel]) this.sel = null;
    if (!hasRoster(own)) return this.shell(this.starters());
    const mon = own.mons[this.sel] ?? own.mons[own.team[0]];
    const view = { team: () => this.team(own, mon), bag: () => this.bag(own, mon), wild: () => this.wild(own), gym: () => this.gym(own), dex: () => this.dex(own), items: () => this.items(own, mon), daycare: () => this.daycare(own, mon) }[this.tab]();
    return this.shell(div().flex_1().min_h(0).flex()
      .child(div().id("hm-mon-list").flex_1().min_w(0).h_full().p(10).overflow_y_scroll().track_scroll(this.scroll).child(view))
      .when(!!mon && !["dex", "wild", "gym"].includes(this.tab), (e) => e.child(this.summary(own, mon))), own);
  }

  shell(body, own) {
    return div().id("hm-pokemon").size_full().flex().flex_col().bg(P.sea).border(2).border_color(P.line).track_focus(this.focus)
      .on_key_down((e, cx) => { if (e.key === "escape") { cx.stop_propagation(); closeOverlay(props()?.overlay); } })
      .child(div().flex_none().flex().items_center().justify_between().px(12).py(7).bg(P.versionLo).border_b(2).border_color(P.line)
        .child(txt("我的寶可夢", { size: 16, color: P.paper, shadow: P.line }))
        .child(div().flex().gap(5)
          .children(own ? TABS.map(([key, name]) => button(`hm-mon-tab-${key}`, key === "wild" && own.wild.length ? `${name} ${own.wild.length}` : name, (_e, cx) => this.open(key, cx), { active: this.tab === key })) : [])
          .child(button("hm-mon-close", "關閉", () => closeOverlay(props()?.overlay)))))
      .when(!!this.note, (e) => e.child(div().flex_none().px(12).py(4).bg(P.pickLo).child(label(this.note))))
      .child(body);
  }

  starters() {
    const picks = [...new Set((this.X.mainAgents ?? []).map((key) => this.X.partners[key]?.[0]).filter(Boolean))];
    return div().flex_1().p(18).flex().flex_col().items_center().gap(14)
      .child(txt("選擇你的第一隻寶可夢", { size: 18, color: P.paper, shadow: P.line }))
      .child(label("牠會一直是你的：不論開哪個 session，等級、進化和招式都會留著。", { color: "#d4e8fc" }))
      .child(div().flex().flex_wrap().justify_center().gap(10).children(picks.map((species) => div().id(`hm-mon-start-${species}`)
        .w(130).p(8).flex().flex_col().items_center().bg(P.seaHi).border(2).border_color("#68aaf0").rounded(6).cursor_pointer().hover((s) => s.border_color(P.gold))
        .on_click((_e, cx) => {
          const odds = shinyOdds();
          this.save(chooseStarter(this.own, species, { at: Date.now(), rand16, shiny: odds > 0 && rand16() % odds === 0 }), cx);
        })
        .child(front(this.X, species, 96)).child(label(monLabel(species))))));
  }

  /** With `picks`, a Set of ids, a click also adds the Pokémon to it or takes it out. */
  card(own, mon, id, selected, picks = null) {
    const out = onDuty(own, mon.id);
    return div().id(id).w(92).flex_none().p(4).flex().flex_col().items_center().rounded(5).cursor_pointer()
      .bg(selected ? P.pick : P.seaHi).border(2).border_color(selected ? P.gold : "#5c9ee0").hover((s) => s.border_color(P.gold))
      .on_click((_e, cx) => {
        if (this.live && !mon.egg && this.sel !== mon.id) music.sfx(`cry_${mon.species}`);
        this.sel = mon.id; this.releasing = null; this.note = null;
        if (picks && onDuty(this.own, mon.id)) this.note = "上場中的寶可夢不能野放，沒有選取。";
        else if (picks && !picks.delete(mon.id)) picks.add(mon.id);
        cx.notify();
      })
      .child(mon.egg ? div().h(40).flex().items_center().child(txt("蛋", { size: 20, color: P.paper })) : icon(this.X, mon.species, false, `${id}-i`, 1.25, mon.shiny))
      .child(label(`${picks && selected ? "✓ " : ""}${nameOf(mon)}${mon.shiny ? " ★" : ""}`, { size: 10.5 }).truncate())
      .child(label(mon.egg ? `還要 ${mon.egg} 個任務` : `Lv ${mon.level}${out ? " · 上場中" : ""}`, { size: 9.5, color: out ? P.gold : "#d4e8fc" }));
  }

  team(own, sel) {
    return div().flex().flex_col().gap(10)
      .child(label("開 session 時，由上到下第一隻待命的寶可夢會上場。", { size: 11, color: "#d4e8fc" }))
      .child(div().flex().flex_wrap().gap(8).children(own.team.map((id) => this.card(own, own.mons[id], `hm-mon-t-${id}`, id === sel?.id))))
      .child(label(`${own.team.length} / ${TEAM_SIZE}`, { size: 11 }))
      .children(own.log.slice(-6).reverse().map(({ n, text }) => div().id(`hm-mon-log-${n}`).child(label(text, { size: 11, color: "#d4e8fc" }))));
  }

  pager(key, total) {
    const pages = Math.max(1, Math.ceil(total / PAGE[key]));
    this.page = Math.min(this.page, pages - 1);
    const go = (by) => (_e, cx) => { this.page += by; cx.notify(); };
    return div().flex().items_center().gap(6)
      .child(button("hm-mon-prev", "◂", go(-1), { on: this.page > 0 }))
      .child(label(`${this.page + 1} / ${pages}`))
      .child(button("hm-mon-next", "▸", go(1), { on: this.page < pages - 1 }));
  }

  /** The Pokémon in the PC, sorted and filtered, for the 電腦 tab and the Day Care. */
  boxes(own, sel, prefix, { eggs = true, empty, picks = null }) {
    const fits = (mon) => eggs || !mon.egg, total = bagOf(own).filter(fits).length;
    if (!total) return div().child(label(empty).whitespace_normal());
    const mons = boxList(own, this.box).filter(fits), pager = this.pager("bag", mons.length), from = this.page * PAGE.bag;
    const { sort, type, shiny, evolves } = this.box, set = (change) => (_e, cx) => { Object.assign(this.box, change); this.page = 0; cx.notify(); };
    const row = () => div().flex().flex_wrap().items_center().gap(5);
    return div().flex().flex_col().gap(6)
      .child(row().child(label("排序", { size: 11 })).children(SORTS.map(([key, name]) => button(`hm-mon-sort-${key}`, name, set({ sort: key }), { active: sort === key }))))
      .child(row().child(label("篩選", { size: 11 }))
        .child(button("hm-mon-types", `屬性：${type ? TYPE_LABELS[type] : "全部"} ${this.typesOpen ? "▴" : "▾"}`, (_e, cx) => { this.typesOpen = !this.typesOpen; cx.notify(); }, { active: !!type }))
        .child(button("hm-mon-shiny", "只看異色", set({ shiny: !shiny }), { active: shiny }))
        .child(button("hm-mon-evolves", "還沒進化完", set({ evolves: !evolves }), { active: evolves })))
      .when(this.typesOpen, (e) => e.child(row().child(button("hm-mon-type-all", "全部", set({ type: null }), { active: !type }))
        .children(Object.entries(TYPE_LABELS).map(([key, name]) => button(`hm-mon-type-${key}`, name, set({ type: key }), { active: type === key })))))
      .child(div().flex().items_center().justify_between().child(label(`符合 ${mons.length} 隻`, { size: 11, color: "#d4e8fc" })).child(pager))
      .child(mons.length ? div().flex().flex_wrap().gap(6).children(mons.slice(from, from + PAGE.bag).map((mon) => this.card(own, mon, `${prefix}-${mon.id}`, picks ? picks.has(mon.id) : mon.id === sel?.id, picks)))
        : label("沒有符合條件的寶可夢，換個篩選條件看看。").whitespace_normal());
  }

  bag(own, sel) {
    // One that left the PC or went out since it was picked is no longer picked.
    const picked = this.picks ? bagOf(own).filter(({ id }) => this.picks.has(id) && !onDuty(own, id)) : [], sure = this.releasing === "picks";
    if (this.picks) this.picks = new Set(picked.map(({ id }) => id));
    return div().flex().flex_col().gap(8)
      .child(label(`Subagent 會從這裡派出 · 共 ${Object.keys(own.mons).length} / ${ROSTER_CAP} 隻`, { size: 11, color: "#d4e8fc" }))
      .child(div().flex().flex_wrap().items_center().gap(5)
        .child(button("hm-mon-multi", "複選", (_e, cx) => { this.picks = this.picks ? null : new Set(); this.releasing = null; this.note = null; cx.notify(); }, { active: !!this.picks, tip: "一次選多隻一起野放，換頁或換篩選條件都會記住" }))
        .when(!!this.picks, (e) => e.child(label(`已選 ${picked.length} 隻`, { size: 11 }))
          .child(button("hm-mon-free-picks", sure ? `確定野放 ${picked.length} 隻？無法復原` : "野放", (_e, cx) => {
            if (!sure) { this.releasing = "picks"; return cx.notify(); }
            const next = picked.reduce((r, { id }) => release(r, id), this.own);
            this.save(next, cx, { done: `野放了 ${Object.keys(this.own.mons).length - Object.keys(next.mons).length} 隻寶可夢。` });
          }, { on: picked.length > 0, danger: true }))))
      .when(sure && picked.length > 0, (e) => e.child(label(`要野放的：${picked.map((mon) => `${nameOf(mon)}${mon.shiny ? " ★" : ""}${mon.egg ? "" : ` Lv ${mon.level}`}`).join("、")}`, { size: 11 }).whitespace_normal()))
      .child(this.boxes(own, sel, "hm-mon-b", { picks: this.picks, empty: "電腦還是空的。完成任務時會遇到野生寶可夢，到「野生」丟球，抓到的會放進這裡。" }));
  }

  throwAt(ids, cx, master = false) {
    const { roster: next, thrown } = throwBalls(this.own, ids, { at: Date.now(), rand16, master });
    this.save(next, cx, { refused: "電腦已經滿了，先野放幾隻再丟球。" });
    if (!thrown.length || !this.live) return;
    const mine = this.thrown = { at: animPref() ? Date.now() : 0, list: thrown };
    if (mine.at) music.sfx(thrown.some(({ got }) => got) ? "catch" : "escape");
    const tick = (c) => {
      if (this.closed || this.thrown !== mine) return;
      c.notify();
      if (Date.now() - mine.at < THROW_MS.catch) c.timer.after(40, tick);
    };
    cx.timer.after(40, tick);
  }

  /** Today's swarm, and a button that takes the space you are in to its road. */
  swarm() {
    const X = this.X, today = outbreakOn(X, dayOf(Date.now()));
    if (!today) return null;
    const all = this.live ? spaces() : [], id = this.live ? focused()?.space : null, space = all.find((s) => s.id === id) ?? all.find((s) => s.active);
    const there = !!space && fieldMapOf(X, towns(X, all)[space.id] ?? X.towns[0], shared(ROADS_KEY)?.[space.id]).key === today.road;
    return div().flex().items_center().gap(8).p(6).rounded(5).bg(P.seaHi).border(2).border_color(P.gold)
      .child(icon(X, today.species, false, "hm-mon-swarm-i", 1.1))
      .child(label(`今天 ${X.locations.find(({ key }) => key === today.road).name} 有大量的 ${monLabel(today.species)} 出沒！`).flex_1().min_w(0).whitespace_normal())
      .child(button("hm-mon-swarm", there ? "已經在那裡" : "前往", (_e, cx) => {
        setShared(ROADS_KEY, moveToRoad(shared(ROADS_KEY), all, space.id, today.road));
        cx.notify();
      }, { on: !!space && !there, active: !there }));
  }

  wild(own) {
    const now = Date.now(), rolling = !!this.thrown && now - this.thrown.at < THROW_MS.catch;
    const name = (foe) => `${monLabel(foe.species)}${foe.shiny ? " ★" : ""}`;
    // One card is the foe's half of the battle screen, a plate with its name, then the buttons.
    const card = (foe, id, color, { out = true, over = null, sub, buttons = [] }) => div().id(id).w(208).flex_none().rounded(6).overflow_hidden().bg("#f8f8d8").border(2).border_color(color)
      .child(div().relative().w(204).h(120).overflow_hidden()
        .child(div().absolute().left(-110 * GRASS).top(0).child(battleScene(this.X, { id: `${id}-scene`, place: "tall_grass", mine: null, foe: out ? foe : null, s: GRASS, anim: animPref() })))
        .children(over ? [over] : []))
      .child(div().px(7).py(5).flex().flex_col().gap(4).border_t(2).border_color(P.line)
        .child(div().flex().items_center().justify_between().child(label(name(foe), { size: 12.5, color: P.line })).child(label(`Lv ${foe.level}`, { size: 11.5, color: P.line })))
        .child(label(sub, { size: 10.5, color: "#5a5a4a" }))
        .children(buttons.length ? [div().flex().gap(4).children(buttons)] : []));
    const swarm = this.swarm();
    return div().flex().flex_col().gap(10)
      .when(!!swarm, (e) => e.child(swarm))
      .child(div().flex().items_center().justify_between()
        .child(label(`每隻只能丟一次球，抓到的會放進電腦。最多等你 ${WILD_CAP} 隻，再多時最舊的先離開，異色和傳說的不會走。異色必定抓到。`, { size: 11, color: "#d4e8fc" }).flex_1().min_w(0).whitespace_normal())
        .child(button("hm-mon-throw-all", "全部丟球", (_e, cx) => this.throwAt(ordinary(this.own), cx), { on: ordinary(own).length > 0 && !rolling, active: true, tip: "傳說的寶可夢要一隻一隻丟" })))
      .when(!!this.thrown, (e) => e.child(div().flex().flex_wrap().gap(8).children(this.thrown.list.map(({ foe, got, left }) => {
        const kind = got ? "catch" : "escape", over = now - this.thrown.at >= (got ? CAUGHT_MS : THROW_MS.escape);
        return card(foe, `hm-mon-thrown-${foe.id}`, over && got ? P.gold : P.line, { out: now - this.thrown.at < 250 || (over && !got), // the same picture as on its card, until the ball takes it in
          over: div().absolute().left(0).top(0).w(204).h(120)
            .child(renderBallFx(this.X, { actor: { id: foe.id, who: foe }, spot: { bare: true, x: 0, y: 0, scale: 3, offsetX: 66 * GRASS - 16, offsetY: 70 * GRASS - 36 }, ball: foe.ball, at: this.thrown.at, kind }, now, "hm-mon")),
          sub: !over ? "……" : got ? "抓到了！" : left ? `掙脫了，還能丟 ${left} 次` : "掙脫跑掉了" });
      }))))
      .child(own.wild.length ? div().flex().flex_wrap().gap(8).children(own.wild.map((foe) => card(foe, `hm-mon-w-${foe.id}`, foe.shiny || foe.balls ? P.gold : P.line, {
        sub: [foe.balls ? `傳說 · 還能丟 ${foe.balls} 次` : own.dex.caught[foe.species] != null ? "已抓過" : "還沒抓過", BALLS[foe.ball]].join(" · "),
        buttons: [button(`hm-mon-throw-${foe.id}`, "丟球", (_e, cx) => this.throwAt([foe.id], cx), { on: !rolling, active: true }),
          ...(own.items.master_ball > 0 && !foe.shiny ? [button(`hm-mon-master-${foe.id}`, `大師球 ×${own.items.master_ball}`, (_e, cx) => this.throwAt([foe.id], cx, true), { on: !rolling, tip: "必定抓到，用掉一顆" })] : []),
          button(`hm-mon-letgo-${foe.id}`, "放走", (_e, cx) => this.save(letGo(this.own, foe.id), cx))],
      })))
        : label("現在沒有等著你的野生寶可夢。完成任務後，遇到的會出現在這裡。"));
  }

  dex(own) {
    const all = this.X.pokedex, pager = this.pager("dex", all.length), from = this.page * PAGE.dex;
    const prize = nextMilestone(own), have = caughtCount(own), ready = !!prize && have >= prize.need;
    return div().flex().flex_col().gap(8)
      .child(div().flex().items_center().justify_between()
        .child(label(`抓到 ${have} · 看過 ${Object.keys(own.dex.seen).length} · 全部 ${all.length}`)).child(pager))
      .child(prize ? div().flex().items_center().gap(8).p(6).rounded(5).bg(P.seaHi).border(2).border_color(ready ? P.gold : P.line)
        .child(label(`${ready ? "達成" : "下一個"}里程碑：抓到 ${prize.need} 種${ready ? "" : `，還差 ${prize.need - have} 種`}。獎勵：${itemsText(prize.items)}`, { size: 11 }).flex_1().min_w(0).whitespace_normal())
        .child(button("hm-mon-prize", "領取", (_e, cx) => this.save(claimPrize(this.own, prize.need, Date.now()), cx, { done: `得到 ${itemsText(prize.items)}！` }), { on: ready, active: ready }))
        : label("圖鑑里程碑的獎勵都領完了，恭喜你！", { size: 11 }))
      .child(div().flex().flex_wrap().gap(6).children(all.slice(from, from + PAGE.dex).map((species, i) => {
        const seen = own.dex.seen[species] != null, got = own.dex.caught[species] != null;
        return div().id(`hm-mon-d-${species}`).w(98).h(74).flex_none().p(4).flex().flex_col().items_center().rounded(5).bg(got ? P.seaHi : P.seaLo).border(2).border_color(got ? P.gold : P.line)
          .when(seen, (e) => e.tooltip([got ? `${monLabel(species)} · ${dateOf(own.dex.caught[species])}` : `${monLabel(species)} · 還沒抓到`,
            this.homes(species), ...(got ? this.hints(species) : [])].filter(Boolean).join("\n")))
          .child(seen ? div().opacity(got ? 1 : 0.35).child(icon(this.X, species, false, `hm-mon-di-${species}`, 1.1)) : div().h(35).flex().items_center().child(txt("?", { size: 18, color: P.shade })))
          .child(label(`#${String(from + i + 1).padStart(3, "0")} ${seen ? monLabel(species) : "———"}`, { size: 9.5 }).truncate());
      })));
  }

  takeOn(leader, cx) {
    if (!this.live) return;
    const battle = startChallenge(this.own, leader.key);
    this.note = battle ? null : "現在不能這麼做。";
    if (!battle) return cx.notify();
    this.fight = ongoing = { leader, battle, won: null, news: [], beats: null, recap: null, menu: null, item: null, pass: null, quitting: false };
    this.score();
    this.show(opening(battle), null);
  }

  /** Your choice for this turn, as takeTurn() has it. */
  choose(action, cx) {
    const { battle, won } = this.fight, out = onField(battle);
    if (won != null || this.beat()) return;
    if (action.item) {
      if (!helps(battle, action.item, action.to)) return;
      // Gone from the save before it works, so a restart doesn't bring it back.
      const next = useUp(this.own = roster(), action.item);
      this.save(next, cx, { refused: `${itemName(action.item)}已經用完了。` });
      if (next === this.own) return;
    }
    const rounds = takeTurn(battle, action, rand16);
    battle.rounds.push(...rounds);
    this.decide(wonBattle(battle), cx);
    this.show(rounds, out);
  }

  /** A battle that is over is saved at once; what is left only plays back. */
  decide(won, cx) {
    if (won == null) return;
    const { leader, battle } = this.fight, before = this.own = roster();
    const { roster: next, evolved } = settleChallenge(before, leader.key, { ...battle, won }, { at: Date.now(), hour: new Date().getHours(), rand16 });
    this.save(next, cx, { evolved });
    Object.assign(this.fight, { won, news: next.log.filter(({ n }) => n > before.logged).map(({ text }) => text) });
    ongoing = null;
  }

  /** Play `rounds` from who was `out` before them, or without animations tell them. */
  show(rounds, out) {
    const mine = this.fight, beats = beatsOf({ rounds, won: mine.won, out }, titleOf(mine.leader), (round) => {
      const film = this.filmFor(round);
      return film ? Math.max(700, filmMs(film, round.by === "foe", MOVE_MS)) : 900;
    });
    Object.assign(mine, { beats, at: Date.now(), heard: null, recap: null, menu: null, item: null, pass: null, quitting: false });
    if (!animPref()) return this.skip(this.cx);
    const tick = (c) => {
      if (this.closed || this.fight !== mine || mine.beats !== beats) return;
      c.notify();
      const beat = this.beat();
      if (!beat) { mine.beats = null; if (mine.won != null) this.tune(); return; }
      if (beat !== mine.heard) { mine.heard = beat; this.hear(beat); }
      c.timer.after(FILM_MS, tick);
    };
    tick(this.cx);
  }

  skip(cx) {
    const { beats, won } = this.fight;
    this.fight.recap = beats?.map(({ text }) => text).filter((text, i, all) => text !== all[i - 1]).join(" ") ?? null;
    this.fight.beats = null;
    if (won != null) this.tune();
    cx.notify();
  }

  attackOf({ species, move }) { return pickAttack(species, false, "", move == null ? [] : [move], 0); }
  filmFor(round, ready) { return filmOf(this.X, this.attackOf(round)?.key, ready); }

  /** What a beat sounds like: a move that is shown its own sounds, Hyper Voice also the user's voice. */
  hear(beat) {
    const { kind, by, round, len } = beat, move = kind === "move" && len > 700 && this.attackOf(round)?.key;
    const name = move ? `move_${move}${by === "foe" ? "_foe" : ""}` : beatSound(beat, this.fight.won);
    if (name) music.sfx(name);
    if (move === "hyper_voice") music.sfx(`cry_${round.species}`);
  }

  /** What the battle shows now, or null once it is over. */
  beat() {
    const { beats, at } = this.fight, now = Date.now() - at;
    return beats?.find((beat) => now < beat.at + beat.len) ?? null;
  }

  replay(beat) {
    const X = this.X, { leader, battle } = this.fight, { kind, by, len, text, round } = beat, t = Date.now() - this.fight.at - beat.at, s = SCENE;
    const part = (from, ms) => Math.max(0, Math.min(1, (t - from) / ms)), rest = { x: 0, y: 0, w: 1, h: 1 }, poses = { mine: rest, foe: rest };
    const hit = by === "mine" ? "foe" : "mine";
    if (kind === "send") { const w = 0.1 + 0.9 * part(by === "foe" ? 450 : 150, 300); poses[by] = { ...rest, w, h: w, feet: true, alpha: w > 0.1 ? 1 : 0 }; }
    if (kind === "back") { const w = 1 - 0.9 * part(300, 300); poses[by] = { ...rest, w, h: w, feet: true, alpha: w > 0.1 ? 1 : 0 }; }
    if (kind === "hit" && t < 420 && Math.floor(t / 70) % 2) poses[hit] = { ...rest, alpha: 0 };
    if (kind === "faint") poses[by] = { ...rest, sink: 1 + 64 * part(100, 400) };
    const trainer = X.art.trainers?.[leader.key];
    // The trainer slides in from the left, leaves to the right for the first Pokémon, and comes back beaten.
    const slide = kind === "intro" ? -180 * (1 - part(0, 700)) : kind === "send" && by === "foe" && !beat.mine ? 100 * part(0, 400) : kind === "end" && this.fight.won ? 100 * (1 - part(0, 500)) : null;
    const box = (side) => beat[side] && !(kind === "send" && by === side && t < 750) && !(kind === "faint" && by === side && t > 500)
      ? [hpBox(X, `hm-mon-hp-${side}`, beat[side], beat[side].was + (beat[side].hp - beat[side].was) * part(100, 450), side === "mine", s)] : [];
    const play = kind === "move" && len > 700 ? { move: this.attackOf(round), film: this.filmFor(round) || null, byFoe: by === "foe", ms: t, maxMs: MOVE_MS } : null;
    return this.arena(battleScene(X, { id: "hm-mon-fight", place: this.hall(leader), mine: beat.mine?.mon ?? null, foe: beat.foe?.mon ?? null, s, anim: true, play, poses })
      .children(slide != null && trainer ? [trimmed(image(`${X.dir}/${trainer}`).w(64 * s).h(64 * s), 64 * s, 64 * s).absolute().left((144 + slide) * s).top(8 * s)] : [])
      .children(box("foe")).children(box("mine")).children(kind === "intro" ? readAhead(X, this.pictures(battle)) : []),
    [txt(text, { size: 19, color: P.paper, shadow: "#183038" }).whitespace_normal(),
      div().absolute().right(28).bottom(20).child(button("hm-mon-skip", "略過", (_e, cx) => this.skip(cx)))]);
  }

  hall({ key }) { return this.X.art.battle?.[key] ? key : "leader"; }

  /** The battle screen over its message box, which holds `says`. */
  arena(scene, says) {
    return div().flex().flex_col().items_center().child(scene)
      .child(div().id("hm-mon-fight-says").relative().w(240 * SCENE).min_h(140).children(battleBox(16, "#285068"))
        .child(div().relative().px(32).py(18).flex().flex_col().gap(7).children(says)));
  }

  /** Everyone's picture, and the films of the two who fight, read before the turn that needs them. */
  pictures(battle) {
    const ready = () => { if (!this.closed) this.cx.notify(); }, both = [battle.mine, battle.foe].map(({ team, out }) => team[out].mon);
    return picturesOf(this.X, [...battle.foe.team.map(({ mon }) => [mon, false]), ...battle.mine.team.map(({ mon }) => [mon, true])],
      both.flatMap(({ species, moves }) => moves.map((move) => this.filmFor({ species, move }, ready))));
  }

  /** Your turn: a move, another Pokémon, an item, or giving up. */
  command() {
    const X = this.X, { leader, battle, menu, item, pass, quitting, recap } = this.fight, { mine, foe } = onField(battle), fallen = mustSwitch(battle);
    const { team, out } = battle.mine, usable = movesOf(battle), held = heldBy(battle), locked = lockedIn(battle) != null, row = () => div().flex().flex_wrap().items_center().gap(6);
    const set = (change) => (_e, cx) => { Object.assign(this.fight, change); cx.notify(); };
    const box = (side, who) => who ? [hpBox(X, `hm-mon-hp-${side}`, who, who.hp, side === "mine", SCENE)] : [];
    const move = (id) => {
      const [type, power, , pp] = MOVE_STATS[id], left = team[out].pp[team[out].mon.moves.indexOf(id)]; // none for one that another move called
      return button(`hm-mon-fight-move-${id}`, `${moveLabel(id)} · ${TYPE_LABELS[type]} ${power || "—"}${left == null ? "" : ` · PP ${left}/${pp}`}`,
        passesOn(battle, id) ? set({ menu: "party", pass: id }) : (_e, cx) => this.choose({ move: id }, cx), { on: usable.includes(id), tip: moveTip(id, barredBy(battle, id)) }).w(380);
    };
    const bag = Object.keys(ITEMS).filter((key) => forBattle(key) && this.own.items[key] > 0);
    const choices = !fallen && menu === "items" && !item
      ? [bag.length ? row().children(bag.map((key) => button(`hm-mon-fight-item-${key}`, `${itemName(key)} ×${this.own.items[key]}`, set({ item: key }), { on: team.some((_, at) => helps(battle, key, at)), tip: ITEMS[key].text })))
        : label("沒有對戰用的道具。完成任務時會撿到。")]
      : fallen || menu
      ? [row().children(team.map(({ mon, hp, stats, status }, at) => div().w(250).flex().items_center().gap(4).child(icon(X, mon.species, false, `hm-mon-fight-i-${at}`, 1, mon.shiny))
        .child(button(`hm-mon-fight-to-${at}`, `${monLabel(mon.species)} Lv${mon.level} · ${hp}/${stats[0]}${status ? ` · ${AILMENTS[status.kind].label}` : ""}`, (_e, cx) => this.choose(item ? { item, to: at } : pass != null ? { move: pass, to: at } : { to: at }, cx), { on: item ? helps(battle, item, at) : hp > 0 && at !== out, tip: mon.moves.map(moveLabel).join("、") }))))]
      : [row().children((locked ? usable : team[out].mon.moves).map(move)).children(usable[0] == null ? [button("hm-mon-fight-struggle", "掙扎", (_e, cx) => this.choose({ move: null }, cx))] : [])];
    return this.arena(battleScene(X, { id: "hm-mon-fight", place: this.hall(leader), mine: mine?.mon ?? null, foe: foe.mon, s: SCENE, anim: animPref() })
      .children(box("foe", foe)).children(box("mine", mine)).children(readAhead(X, this.pictures(battle))),
    [...(recap ? [label(recap, { size: 11, color: "#d4e8fc" }).whitespace_normal()] : []),
      div().flex().items_center().gap(6)
        .child(div().flex_1().min_w(0).child(txt(fallen ? "要派出哪隻寶可夢？" : item ? `${itemName(item)}要用在哪隻身上？會用掉這一回合。` : menu === "items" ? "要用哪個道具？" : pass != null ? "要接棒給哪隻？" : menu ? "要換哪隻上場？會用掉這一回合。" : `${monLabel(team[out].mon.species)} 要做什麼？`, { size: 16, color: P.paper, shadow: "#183038" })))
        .children(fallen ? [] : menu ? [button("hm-mon-fight-back", "返回", set({ menu: item ? menu : null, item: null, pass: null, quitting: false }))]
          : [button("hm-mon-fight-party", "寶可夢", set({ menu: "party", quitting: false }), { on: !held, tip: held }),
            button("hm-mon-fight-items", "道具", set({ menu: "items", quitting: false }), { on: !locked, tip: locked ? "招式還沒有結束，不能用道具" : null })])
        .child(button("hm-mon-fight-quit", quitting ? "確定認輸？" : "認輸", (_e, cx) => {
          if (!quitting) return set({ quitting: true })(_e, cx);
          this.decide(false, cx);
          this.skip(cx);
        }, { danger: quitting })),
      ...choices]);
  }

  gym(own) {
    const beat = this.fight && this.beat();
    if (beat) return this.replay(beat);
    if (this.fight && this.fight.won == null) return this.command();
    const next = nextLeader(own), story = this.live ? STORY[own.story] : null;
    return div().flex().flex_col().gap(6)
      .when(!!this.fight, (e) => e.child(div().id("hm-mon-fight-over").p(8).rounded(5).bg(this.fight.won ? P.pick : P.pickLo).border(2).border_color(this.fight.won ? P.gold : P.line)
        .children(this.fight.news.map((text) => label(text).whitespace_normal()))))
      .child(label(`隊伍第一隻先上場，招式和換誰上場由你決定。徽章 ${badgeCount(own)} / ${BADGES}${next ? "" : " · 你是冠軍！"}`, { size: 11, color: "#d4e8fc" }))
      .when(!!story, (e) => e.child(label(`${story.chapter}：${nextStory(own) ? `${story.name}在路上等你說話。`
        : `要先打贏 ${LEAGUE.find(({ key }) => key === story.after).name}，故事才會繼續。`}`, { size: 11, color: "#d4e8fc" }).id("hm-mon-story")))
      .children(LEAGUE.map((leader, i) => {
        const block = leaderBlock(own, leader.key), badge = i < BADGES, again = isRematch(own, leader.key), won = again || block === "won";
        const status = { won: `已取得徽章 · ${dateOf(own.gym.badges[leader.key])}`, locked: `要先打贏 ${next?.name}`,
          rest: "隊伍在休息，完成任一個任務後才能再挑戰" }[block] ?? (again ? `已打贏 · ${dateOf(own.gym.badges[leader.key])}，再戰只給經驗值` : `獎勵：${itemsText(leader.items)}`);
        return div().id(`hm-mon-gym-${leader.key}`).flex().items_center().gap(8).p(6).rounded(5).bg(won ? P.seaHi : P.seaLo).border(2).border_color(won ? P.gold : P.line)
          .child(div().w(190).flex_none().child(label(leader.name)).child(label(`${leader.town} · ${badge ? `第 ${i + 1} 枚徽章` : i === LEAGUE.length - 1 ? "冠軍" : "四天王"}`, { size: 10, color: "#d4e8fc" })))
          .child(div().flex().flex_1().min_w(0).children(leader.party.map((mon, slot) => div().w(48).flex_none().flex().flex_col().items_center()
            .child(icon(this.X, mon.species, false, `hm-mon-gym-${leader.key}-${slot}`, 1)).child(label(`Lv ${mon.level}`, { size: 9.5 })))))
          .child(div().w(190).flex_none().flex().flex_col().gap(4).child(label(status, { size: 10.5, color: "#d4e8fc" }).whitespace_normal())
            .when(!block || block === "rest", (e) => e.child(button(`hm-mon-challenge-${leader.key}`, again ? "再戰" : "挑戰", (_e, cx) => this.takeOn(leader, cx), { on: !block, active: !block }))));
      }));
  }

  homes(species) {
    const roads = homesOf(this.X, species);
    return roads.length ? `出沒道路：${roads.join("、")}` : this.X.outbreaks.includes(species) ? "只在大量出沒時出現" : null;
  }

  hints(species) { return evolutionHints(species, itemName).map(({ to, text }) => `→ ${monLabel(to)}：${text}`); }

  items(own, mon) {
    const mine = Object.keys(ITEMS).filter((key) => own.items[key] > 0);
    return div().flex().flex_col().gap(5)
      .child(label(`完成任務時會撿到道具。點「給牠」就用在右邊的 ${mon ? nameOf(mon) : "寶可夢"} 身上，「對戰用」的留到道館對戰時用。`, { size: 11, color: "#d4e8fc" }))
      .when(!mine.length, (e) => e.child(label("還沒有道具。")))
      .children(mine.map((key) => div().id(`hm-mon-it-${key}`).flex().items_center().gap(8).px(8).py(5).bg(P.seaHi).border(2).border_color(P.line).rounded(4)
        .child(div().flex_1().min_w(0).child(label(`${ITEMS[key].name} × ${own.items[key]}`)).child(label(`${ITEMS[key].kind} · ${ITEMS[key].text}`, { size: 10.5, color: "#d4e8fc" })))
        .when(forMon(key), (e) => e.child(button(`hm-mon-use-${key}`, "給牠", (_e, cx) => {
          const { roster: next, evolved } = applyItem(this.own, mon.id, key, { at: Date.now(), hour: new Date().getHours() });
          this.save(next, cx, { evolved, refused: `${ITEMS[key].name}對${nameOf(mon)}沒有效果。` });
        }, { on: !!mon && !mon.egg })))));
  }

  daycare(own, sel) {
    const guests = own.daycare.ids.map((id) => own.mons[id]);
    const chance = guests.length === 2 ? compatibility(...guests) : null;
    return div().flex().flex_col().gap(10)
      .child(label("寄放兩隻寶可夢，每完成一個任務各得 256 經驗值；合得來就會生蛋。從下面選一隻，再按右邊的「寄放」。", { size: 11, color: "#d4e8fc" }).whitespace_normal())
      .child(div().flex().gap(8).children(guests.map((mon) => this.card(own, mon, `hm-mon-c-${mon.id}`, mon.id === sel?.id))))
      .when(chance != null, (e) => e.child(label(chance ? `每個任務有 ${chance}% 機會發現蛋` : "這兩隻對彼此沒有興趣")))
      .when(!!own.daycare.egg, (e) => e.child(button("hm-mon-egg", "領取蛋", (_e, cx) => this.save(takeEgg(this.own), cx, { refused: "隊伍要先空出一格才能帶走蛋。" }), { active: true })))
      // Only Pokémon in the PC can board, so the choice is right here.
      .when(guests.length < 2, (e) => e.child(label(`電腦裡的寶可夢 · 還能寄放 ${2 - guests.length} 隻`))
        .child(this.boxes(own, sel, "hm-mon-cp", { eggs: false, empty: "電腦裡沒有寶可夢。先到「隊伍」把一隻放進電腦，或到「野生」抓一隻。" })));
  }

  summary(own, mon) {
    const box = div().id("hm-mon-summary").w(330).flex_none().h_full().p(10).flex().flex_col().gap(6).bg(P.seaLo).border_l(2).border_color(P.line).overflow_y_scroll();
    const act = (id, text, change, opts) => button(`hm-mon-a-${id}`, text, (_e, cx) => this.save(change(this.own, mon.id), cx), opts);
    const inTeam = own.team.includes(mon.id), boarded = own.daycare.ids.includes(mon.id), out = onDuty(own, mon.id);
    const busy = midTask(own, mon.id), reserves = own.team.filter((id) => id !== mon.id && !own.mons[id].egg);
    const actions = div().flex().flex_wrap().gap(5)
      .when(inTeam, (e) => e.child(act("up", "往前排", moveUp, { on: own.team[0] !== mon.id }))
        .child(act("bag", "放進電腦", toBag, { on: !out, tip: out ? "上場中，先換別隻上場" : null })))
      .when(inTeam && out, (e) => e.child(label(busy ? "任務進行中，完成後才能換別隻上場" : "換誰上場：", { size: 11 }).w_full())
        .children(reserves.map((id) => {
          const other = own.mons[id], waiting = midTask(own, id);
          return act(`out-${id}`, `${nameOf(other)} Lv ${other.level}${onDuty(own, id) ? " · 上場中" : ""}`, (r, outId) => swapIn(r, id, outId),
            { on: !busy && !waiting, tip: waiting ? "牠的任務進行中，完成後才能交換" : null });
        }))
        .child(button("hm-mon-a-pick", "從電腦選…", (_e, cx) => { this.tab = "bag"; this.page = 0; this.note = null; cx.notify(); }, { on: !busy })))
      .when(!inTeam && !boarded, (e) => e.child(act("team", "加入隊伍", toTeam, { on: !out && own.team.length < TEAM_SIZE }))
        .when(!mon.egg, (e2) => e2.child(act("care", "寄放", toDaycare, { on: !out && own.daycare.ids.length < 2 })))
        .child(button("hm-mon-a-free", this.releasing === mon.id ? "確定野放？無法復原" : "野放", (_e, cx) => {
          if (this.releasing === mon.id) this.save(release(this.own, mon.id), cx);
          else { this.releasing = mon.id; cx.notify(); }
        }, { on: !out, danger: true })))
      .when(!inTeam && !boarded, (e) => e.child(label("替換隊伍中的：", { size: 11 }).w_full()).children(own.team.map((id) => {
        const busy = midTask(own, id), other = own.mons[id];
        return act(`swap-${id}`, other.egg ? "蛋" : `${nameOf(other)} Lv ${other.level}`, (r, inId) => swapIn(r, inId, id),
          { on: !out && !busy, tip: out ? "這隻正在上場，不能換進隊伍" : busy ? "任務進行中，完成後才能替換" : null });
      })))
      .when(boarded, (e) => e.child(act("back", "送回電腦", fromDaycare)));
    if (mon.egg) return box.child(txt("蛋", { size: 17, color: P.paper, shadow: P.line })).child(label(`帶在隊伍裡再完成 ${mon.egg} 個任務就會孵化。`)).child(actions);

    const nature = natureEffect(natureOf(mon)), stats = statsOf(mon), next = mon.level < MAX_LEVEL ? expAt(mon.species, mon.level + 1) - mon.exp : 0;
    const row = (cells, color) => div().flex().children(cells.map((text, i) => div().w(i ? 58 : 66).flex_none().child(label(text, { size: 11, color: color ?? P.paper }))));
    const line = (text) => label(text, { size: 11, color: "#d4e8fc" }).whitespace_normal();
    const sick = mon.pokerus ? mon.pokerus.until > Date.now() ? " · 寶可病毒" : " · 寶可病毒已痊癒" : "";
    const effort = mon.evs.reduce((a, b) => a + b, 0);
    return box
      .child(div().flex().items_center().gap(8).child(front(this.X, mon.species, 80, mon.shiny))
        .child(div().flex().flex_col().gap(3)
          .child(txt(`${upper(monLabel(mon.species))}${mon.shiny ? " ★" : ""}`, { size: 16, color: P.paper, shadow: P.line }))
          .child(label(`Lv ${mon.level} ${{ m: "♂", f: "♀" }[genderOf(mon)] ?? ""}${sick}`))
          .child(label(`個性${NATURES[natureOf(mon)]} · 特性 ${ABILITY_NAMES[abilityOf(mon)]}`, { size: 10.5, color: "#d4e8fc" }))))
      .child(div().h(7).w(306).bg(P.line).child(div().h_full().w(Math.round(306 * expRatio(mon))).bg("#40c8f8")))
      .child(line(mon.level < MAX_LEVEL ? `經驗值 ${mon.exp} · 距離升級還差 ${next}` : `經驗值 ${mon.exp} · 已滿級`))
      .child(actions)
      .child(row(["能力", "數值", "個體值", "努力值"], P.gold))
      .children(STAT_LABELS.map((name, i) => row([`${name}${nature?.up === i ? "↑" : nature?.down === i ? "↓" : ""}`, stats[i], mon.ivs[i], mon.evs[i]])))
      .child(line(`努力值合計 ${effort} / 510 · 親密度 ${mon.friendship} / 255 · 美麗 ${mon.beauty}`))
      .child(div().flex().items_center().gap(6).child(line(`攜帶：${mon.item ? itemName(mon.item) : "無"}`)).when(!!mon.item, (e) => e.child(act("take", "取下", takeItem))))
      .when(mon.learn.length > 0, (e) => e.child(div().p(6).bg(P.pickLo).rounded(4).flex().flex_col().gap(4)
        .child(div().id("hm-mon-learn").tooltip(moveTip(mon.learn[0])).child(label(`想學 ${moveLabel(mon.learn[0])}！點下面一個招式忘掉它，或：`, { size: 11 }).whitespace_normal()))
        .child(act("skip", "放棄學習", (r, id) => decideMove(r, id, null)))))
      .child(div().flex().flex_wrap().gap(4).children(mon.moves.map((move, slot) => mon.learn.length
        ? act(`mv-${slot}`, moveLabel(move), (r, id) => decideMove(r, id, slot), { tip: moveTip(move) })
        : div().id(`hm-mon-move-${slot}`).px(7).py(3).bg(P.slot).rounded(4).tooltip(moveTip(move)).child(label(moveLabel(move), { size: 11.5 })))))
      .children(this.hints(mon.species).map(line))
      .child(line(`蛋群 ${growthOf(mon.species).groups.map((key) => GROUP_NAMES[key]).join("、")}`))
      .child(line(`${MET[mon.met.how]} · ${dateOf(mon.met.at)} · 當時 Lv ${mon.met.level}`));
  }
}


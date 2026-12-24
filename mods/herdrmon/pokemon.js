// "My Pokémon": the starter choice, then your party, bag, waiting wild Pokémon, Gyms, Pokédex, items and Day Care with one
// Pokémon's full summary beside them. Opened from the party strip, Options, herdrmon.pokemon,
// or the World for a battle of the story (props.story, the event's id).
// All rules live in roster.js, league.js and growth.js; this role only draws them and saves the result.
import { div, image } from "gpui-kit";
import { ScrollHandle } from "gpui-base";
import { checking, closeOverlay, focused, props, setShared, shared, spaces } from "herdr";
import { P, animPref, effect, front, icon, renderBallFx, txt, uiFont, uiSz, upper } from "./kit.js";
import { CAUGHT_MS, THROW_MS } from "./balls.js";
import { roster, saveRoster, shinyOdds, towns } from "./model.js";
import { ROADS_KEY, dayOf, fieldMapOf, homesOf, moveToRoad, outbreakOn } from "./scenes.js";
import { ABILITY_NAMES, GROUP_NAMES } from "./editions/names.js";
import { monLabel } from "./editions/pokedex.js";
import { MOVE_STATS } from "./editions/battle-data.js";
import { MOVES } from "./editions/growth-data.js";
import { MOVE_TEXT } from "./editions/move-text.js";
import {
  BADGES, ITEMS, ROSTER_CAP, TEAM_SIZE, WILD_CAP, applyItem, badgeCount, bagOf, boxList, caughtCount, chooseStarter, claimPrize, decideMove, eggBlock, forBattle, forMon, fromDaycare, hasRoster, itemName,
  itemsText, letGo, midTask, moveUp, nameOf, nextMilestone, onDuty, readRoster, release, setMove, swapIn, takeEgg, takeItem, throwBalls, toBag, toDaycare, toTeam, useUp,
} from "./roster.js";
import { barredBy, beatSound, beatsOf, heldBy, helps, lockedIn, movesOf, mustSwitch, onField, opening, passesOn, takeTurn, wonBattle } from "./battle.js";
import * as music from "./music.js";
import { pickAttack } from "./attacks.js";
import { FILM_MS, MOVE_MS, filmMs, filmOf } from "./move-films.js";
import { battleScene, hpBox, picturesOf, readAhead, trimmed } from "./battle-scene.js";
import { actionBox, bagScreen, moveBox, partyScreen, saysBox } from "./battle-menu.js";
import { TAB, genderMark, partyMenu } from "./party-menu.js";
import { drawBox } from "./pc.js";
import { BOX_SLOTS, DEFAULT_WALLPAPERS, pcMove } from "./pc-model.js";
import { LEAGUE, STORY_FOES, isRematch, leaderBlock, nextLeader, settleChallenge, startChallenge } from "./league.js";
import { LEAGUE_LINES, STORY, nextStory } from "./story.js";
import {
  MAX_LEVEL, NATURES, STAT_LABELS, TYPE_LABELS, abilityOf, evolutionHints, expAt, expRatio, genderOf, growthOf, learnable, moveLabel,
  natureEffect, natureOf, pairing, statsOf,
} from "./growth.js";

const TABS = [["team", "隊伍"], ["bag", "電腦"], ["wild", "野生"], ["gym", "道館"], ["dex", "圖鑑"], ["items", "道具"], ["daycare", "培育屋"]];
const MET = { starter: "最初的夥伴", wild: "野外捕捉", egg: "從蛋孵化" };
const BALLS = { poke: "精靈球", great: "超級球", ultra: "高級球", master: "大師球" };
const SORTS = [["recent", "最近加入"], ["level", "等級"], ["dex", "圖鑑編號"], ["ivs", "個體值合計"]];
const SCENE = 3.5; // logical px per game pixel
const GRASS = 1.6; // logical px per game pixel on a wild card
const PAGE = { dex: 40 };
// The Day Care's yard on the picture of Route 117, at half its size, and where its guests and an egg are, in px.
const YARD = { x: 1600, y: 192, w: 544, h: 192, guests: [[224, 100], [320, 100]], heart: [288, 68], egg: [272, 134] };
const APART = { no_eggs: "有一隻不能生蛋", dittos: "兩隻都是百變怪，不會生蛋", genderless: "沒有性別的寶可夢只能和百變怪生蛋", groups: "蛋群不同，不會生蛋", gender: "性別相同，不會生蛋" };
const EGG_BLOCKS = { team: "隊伍滿了，先空出一格才能帶走蛋。", mons: `寶可夢已經有 ${ROSTER_CAP} 隻，先野放幾隻才能帶走蛋。` };
const rand16 = () => Math.floor(Math.random() * 65536);
const stop = (_e, cx) => cx.stop_propagation();
const label = (s, { size = 12, color = P.paper } = {}) => div().font_family(uiFont()).text_size(uiSz(size)).text_color(color).child(String(s));
const button = (id, text, onClick, { on = true, active = false, danger = false, tip = null } = {}) => div().id(id).flex_none().px(7).py(3).rounded(4)
  .bg(danger ? P.pickLo : active ? P.pick : P.seaHi).border(2).border_color(active ? P.gold : P.line)
  .when(!on, (e) => e.opacity(0.4)).when(!!tip, (e) => e.tooltip(tip))
  .when(on, (e) => e.cursor_pointer().hover((s) => s.border_color(P.gold)).on_mouse_down("left", stop).on_click(onClick))
  .child(label(text, { size: 11.5 }));

/** A picture of the art, or its room while there is none. */
const picture = (X, file, size) => (file ? image(`${X.dir}/${file}`) : div()).w(size).h(size).flex_none();
const dateOf = (at) => { const d = new Date(at); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
/** A move's tooltip: what the battles here use, then the game's own description, and why it can't be used. */
function moveTip(move, barred) {
  const [type, power, accuracy, pp] = MOVE_STATS[move] ?? [];
  if (!type) return null;
  return [`${moveLabel(move)} · ${TYPE_LABELS[type]}`, `威力 ${power || "—"} · 命中 ${accuracy || "必中"} · PP ${pp}`, MOVE_TEXT[MOVES[move]], barred].filter(Boolean).join("\n");
}
const aboutMon = (own, mon) => mon.egg ? `蛋 · 還要 ${mon.egg} 個任務`
  : `${[`${nameOf(mon)}${mon.shiny ? " ★" : ""}`, genderMark(mon), `Lv ${mon.level}`].filter(Boolean).join(" ")}${onDuty(own, mon.id) ? " · 上場中" : ""}`;
/** What someone says, a line of the script to a row. */
const spoken = (text, size) => text.split("\n").map((line) => label(line, { size }).whitespace_normal());
const toNext = (mon) => mon.level < MAX_LEVEL ? expAt(mon.species, mon.level + 1) - mon.exp : 0;
const titleOf = ({ key, name, title }) => title != null ? `${title} ${name}`.trim() : `${LEAGUE.findIndex((other) => other.key === key) < BADGES ? "館主" : key === LEAGUE.at(-1).key ? "冠軍" : "四天王"} ${name}`;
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
    this.fight = this.live ? ongoing : null; this.tab = pr.tab ?? (this.fight ? "gym" : "team"); this.thrown = null; this.sel = null; this.page = 0; this.box = { sort: "recent", type: null, shiny: false, evolves: false }; this.menu = null; this.matching = false; this.item = null; this.releasing = null; this.picks = null; this.note = null; this.slot = null; this.meets = null;
    this.scroll = ScrollHandle.new();
    this.focus = cx.focus_handle();
    if (this.live) cx.timer.after(40, () => this.focus.focus());
    if (this.fight) this.score();
    const foe = this.live && STORY_FOES.find(({ key }) => key === pr.story);
    if (!foe || ongoing?.leader === foe) return;
    this.own = roster();
    if (ongoing) this.note = `先打完和${titleOf(ongoing.leader)}的對戰，才能和${titleOf(foe)}對戰。`;
    else this.takeOn(foe, cx);
  }

  close() { this.closed = true; this.scroll?.release(); if (this.fight) { this.fight.beats = null; if (this.tab === "gym") this.tune(); } }

  /** A battle's track over the music that plays, or without `num` that music again. One at a time, in order. */
  tune(num) {
    this.tuning = (this.tuning ?? Promise.resolve()).then(async () => {
      const index = await music.loadIndex(this.X.key);
      if (index) await (num ? music.interlude(index, num) : music.resume(index));
    }).catch(() => {});
  }

  /** The music for what is on show: the battle's while one goes on, a Gym Leader's also in the story. */
  score() {
    const { leader, won } = this.fight ?? {}, { battles } = this.X.soundtrack;
    this.tune(this.tab !== "gym" || !leader || won != null ? undefined
      : LEAGUE.indexOf(leader) < BADGES ? battles.leader : leader === LEAGUE.at(-1) ? battles.champion : battles.elite);
  }

  /** Another tab. A battle still going on waits for you in 道館. */
  open(tab, cx) {
    const moved = tab !== this.tab;
    this.tab = tab; this.page = 0; this.menu = null; this.thrown = null; this.picks = null; this.note = null; this.meets = null;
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
    const list = this.listed(own), mon = this.shown(own, list?.here);
    const view = { team: () => this.team(own, mon), bag: () => this.bag(own, mon, list), wild: () => this.wild(own), gym: () => this.gym(own), dex: () => this.dex(own), items: () => this.items(own, mon), daycare: () => this.daycare(own, mon, list) }[this.tab]();
    return this.shell(div().flex_1().min_h(0).flex()
      .child(div().id("hm-mon-list").flex_1().min_w(0).h_full().p(10).overflow_y_scroll().track_scroll(this.scroll).child(view))
      .when(!!mon && !["dex", "wild", "gym"].includes(this.tab), (e) => e.child(this.summary(own, mon))), own);
  }

  /** Who the 電腦 tab or the Day Care offers from the PC, sorted and filtered, and the Box of them on show; null without one. */
  listed(own) {
    const care = this.tab === "daycare", guest = care && own.daycare.ids.length === 1 ? own.mons[own.daycare.ids[0]] : null;
    if (!guest) this.matching = false; // 只看合得來 needs someone to match
    if (this.tab !== "bag" && (!care || own.daycare.ids.length > 1)) return null;
    const fits = (mon) => !care || !mon.egg, mons = boxList(own, this.box).filter((mon) => fits(mon) && (!this.matching || pairing(guest, mon).chance > 0)), pages = Math.max(1, Math.ceil(mons.length / BOX_SLOTS));
    this.page = Math.min(this.page, pages - 1);
    return { guest, total: bagOf(own).filter(fits).length, mons, pages, here: mons.slice(this.page * BOX_SLOTS, (this.page + 1) * BOX_SLOTS) };
  }

  /** Who stands on the right: the one you picked while this tab has it on show, else the tab's first. `here` is the Box on show. */
  shown({ mons, team, daycare }, here = []) {
    const all = { team: team.map((id) => mons[id]), bag: here, daycare: [...daycare.ids.map((id) => mons[id]), ...here] }[this.tab];
    return (all ? all.find(({ id }) => id === this.sel) ?? all[0] : mons[this.sel]) ?? mons[team[0]];
  }

  /** An arrow key moves the hand, past an edge into the next Box. It always rests on a Pokémon. */
  move(key, cx) {
    const own = this.own, list = this.listed(own);
    if (!list?.here.length) return;
    const at = list.here.indexOf(this.shown(own, list.here)), next = at < 0 ? { slot: 0, box: 0 } : pcMove(at, key, list.pages);
    this.page = (this.page + next.box + list.pages) % list.pages;
    const { here } = this.listed(own);
    this.sel = here[Math.min(next.slot, here.length - 1)].id; this.releasing = null; this.note = null;
    cx.notify();
  }

  /** A click on a Pokémon. */
  select(mon, cx) {
    if (this.live && !mon.egg && this.sel !== mon.id) music.sfx(`cry_${mon.species}`);
    this.sel = mon.id; this.releasing = null; this.note = null;
    cx.notify();
  }

  shell(body, own) {
    return div().id("hm-pokemon").size_full().flex().flex_col().bg(P.sea).border(2).border_color(P.line).track_focus(this.focus)
      .on_key_down((e, cx) => {
        if (own && this.press(e.key, cx)) cx.stop_propagation();
        else if (e.key === "escape") { cx.stop_propagation(); closeOverlay(props()?.overlay); }
        else if (own && ["left", "right", "up", "down"].includes(e.key)) { cx.stop_propagation(); this.move(e.key, cx); }
      })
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

  team(own, sel) {
    return div().flex().flex_col().gap(10)
      .child(label("開 session 時，由上到下第一隻待命的寶可夢會上場。", { size: 11, color: "#d4e8fc" }))
      .child(partyMenu(this.X, own, TAB, { selected: sel?.id, ids: (i, mon) => [`hm-mon-t-${mon?.id ?? `empty-${i}`}`, `hm-mon-ti-${i}`],
        pick: (mon) => (_e, cx) => mon ? this.select(mon, cx) : this.open("bag", cx) }))
      .when(own.log.length > 0, (e) => e.child(div().id("hm-mon-news").p(8).flex().flex_col().gap(3).bg(P.seaLo).border(2).border_color(P.line).rounded(5)
        .child(label("最近發生的事", { size: 11.5, color: P.gold }))
        .children(own.log.slice(-6).reverse().map(({ n, text }) => div().id(`hm-mon-log-${n}`).child(label(text, { size: 11, color: "#d4e8fc" }))))));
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

  /** A Pokémon's icon or an egg's, `s` px per game pixel; the word where the art was baked before eggs had one. */
  face(mon, id, s, hop = false) {
    return mon.egg && !this.X.art.mons.egg ? div().w(32 * s).h(32 * s).flex().items_center().justify_center().child(txt("蛋", { size: 10 * s, color: P.paper, shadow: P.line, scale: false }))
      : icon(this.X, mon.egg ? "egg" : mon.species, hop, id, s, mon.shiny);
  }

  /** The buttons that sort and filter the PC, for the 電腦 tab and the Day Care. */
  controls() {
    const { sort, type, shiny, evolves } = this.box, set = (change) => (_e, cx) => { Object.assign(this.box, change); this.page = 0; cx.notify(); };
    const drop = (key, text, active) => button(`hm-mon-${key}`, `${text} ${this.menu === key ? "▴" : "▾"}`, this.toggle(key), { active });
    return [drop("sorts", `排序：${SORTS.find(([key]) => key === sort)[1]}`, false), drop("types", `屬性：${type ? TYPE_LABELS[type] : "全部"}`, !!type),
      button("hm-mon-shiny", "只看異色", set({ shiny: !shiny }), { active: shiny }), button("hm-mon-evolves", "還沒進化完", set({ evolves: !evolves }), { active: evolves })];
  }

  toggle(menu) { return (_e, cx) => { this.menu = this.menu === menu ? null : menu; cx.notify(); }; }

  /** The list of choices that is open: orders, types or Boxes. Choosing closes it. */
  choices({ pages }) {
    const { sort, type } = this.box, choose = (page, change) => (_e, cx) => { this.page = page; Object.assign(this.box, change); this.menu = null; cx.notify(); };
    const buttons = {
      sorts: () => SORTS.map(([key, name]) => button(`hm-mon-sort-${key}`, name, choose(0, { sort: key }), { active: sort === key })),
      types: () => [["all", "全部"], ...Object.entries(TYPE_LABELS)].map(([key, name]) => button(`hm-mon-type-${key}`, name, choose(0, { type: key === "all" ? null : key }), { active: (type ?? "all") === key })),
      boxes: () => Array.from({ length: pages }, (_, i) => button(`hm-mon-to-box-${i + 1}`, `盒子 ${i + 1}`, choose(i), { active: i === this.page })),
    }[this.menu];
    return buttons ? [div().flex().flex_wrap().gap(5).children(buttons())] : [];
  }

  count({ mons, pages }) { return `盒子 ${this.page + 1} / ${pages} · 符合 ${mons.length} 隻`; }

  /** The Box on show at `s` px per game pixel, or `empty` when the PC holds nobody. `cell(mon)` is what differs between the tabs. */
  pc(sel, { total, mons, pages, here }, { s, prefix, empty, cell }) {
    if (!mons.length) return label(total ? "沒有符合條件的寶可夢，換個篩選條件看看。" : empty).whitespace_normal();
    return drawBox(this.X, {
      prefix: "hm-mon", s, name: `盒子 ${this.page + 1}`, wallpaper: DEFAULT_WALLPAPERS[this.page % DEFAULT_WALLPAPERS.length], at: here.indexOf(sel),
      tip: "跳到另一個盒子", onName: this.toggle("boxes"),
      onTurn: pages > 1 && ((by) => (_e, cx) => { this.page = (this.page + by + pages) % pages; cx.notify(); }),
      cells: here.map((mon) => ({ id: `${prefix}-${mon.id}`, tip: aboutMon(this.own, mon), icon: this.face(mon, `${prefix}-${mon.id}-i`, s), onClick: (_e, cx) => this.select(mon, cx), ...cell?.(mon) })),
    }).relative().flex_none();
  }

  bag(own, sel, list) {
    // One that left the PC or went out since it was picked is no longer picked.
    const picked = this.picks ? bagOf(own).filter(({ id }) => this.picks.has(id) && !onDuty(own, id)) : [], sure = this.releasing === "picks";
    if (this.picks) this.picks = new Set(picked.map(({ id }) => id));
    const row = () => div().flex().flex_wrap().items_center().gap(5);
    return div().flex().flex_col().gap(6)
      .child(row().child(button("hm-mon-multi", "複選", (_e, cx) => { this.picks = this.picks ? null : new Set(); this.releasing = null; this.note = null; cx.notify(); }, { active: !!this.picks, tip: "一次選多隻一起野放，換盒子或換篩選條件都會記住" }))
        .children(this.controls()))
      .children(this.choices(list))
      .when(!!this.picks, (e) => e.child(row().child(label(`已選 ${picked.length} 隻`, { size: 11 }))
        .child(button("hm-mon-free-picks", sure ? `確定野放 ${picked.length} 隻？無法復原` : "野放", (_e, cx) => {
          if (!sure) { this.releasing = "picks"; return cx.notify(); }
          const next = picked.reduce((r, { id }) => release(r, id), this.own);
          const gone = Object.keys(this.own.mons).length - Object.keys(next.mons).length;
          this.save(next, cx, { done: `野放了 ${gone} 隻寶可夢，得到神奇糖果 ×${gone}。` });
        }, { on: picked.length > 0, danger: true }))))
      .when(sure && picked.length > 0, (e) => e.child(label(`要野放的：${picked.map((mon) => `${nameOf(mon)}${mon.shiny ? " ★" : ""}${mon.egg ? "" : ` Lv ${mon.level}`}`).join("、")}`, { size: 11 }).whitespace_normal()))
      .child(div().flex().justify_between().child(label(`${this.count(list)} · 共 ${Object.keys(own.mons).length} / ${ROSTER_CAP} 隻`, { size: 11, color: "#d4e8fc" }))
        .child(label("Subagent 會從這裡派出", { size: 11, color: "#d4e8fc" })))
      .child(div().flex().justify_center().child(this.pc(sel, list, {
        s: 3, prefix: "hm-mon-b", empty: "電腦還是空的。完成任務時會遇到野生寶可夢，到「野生」丟球，抓到的會放進這裡。",
        cell: (mon) => this.picks && {
          mark: this.picks.has(mon.id) ? "✓" : null,
          onClick: (_e, cx) => {
            this.select(mon, cx);
            if (onDuty(this.own, mon.id)) this.note = "上場中的寶可夢不能野放，沒有選取。";
            else if (!this.picks.delete(mon.id)) this.picks.add(mon.id);
          },
        },
      })));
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

  /** `leader` speaks before the battle; null goes back to the list. */
  meet(leader, cx) {
    if (!this.live) return;
    this.meets = leader && { leader, hand: 0 }; this.note = null;
    this.focus.focus();
    cx.notify();
  }

  /** What can be done while a leader speaks: [id, text, go(cx)]. */
  replies() {
    return [["hm-mon-meet-start", "開始對戰", (cx) => this.takeOn(this.meets.leader, cx)], ["hm-mon-meet-back", "返回", (cx) => this.meet(null, cx)]];
  }

  meeting() {
    const { leader, hand } = this.meets;
    return div().id("hm-mon-meet").flex().flex_col().items_center().gap(10)
      .child(div().w_full().flex().items_center().gap(16).p(12).rounded(5).bg(P.seaLo).border(2).border_color(P.line)
        .child(picture(this.X, this.X.art.trainers?.[leader.key], 64 * SCENE))
        .child(div().flex_1().min_w(0).flex().flex_col().gap(8).child(txt(titleOf(leader), { size: 18, color: P.paper, shadow: P.line }))
          .children(spoken(LEAGUE_LINES[leader.key].before, 15))))
      .child(div().flex().gap(8).children(this.replies().map(([id, text, go], i) => button(id, text, (_e, cx) => go(cx), { active: i === hand }))))
      .child(label("方向鍵選擇，Enter 決定，Esc 返回", { size: 11, color: "#d4e8fc" }));
  }

  takeOn(leader, cx) {
    if (!this.live) return;
    this.meets = null;
    const battle = startChallenge(this.own, leader.key);
    this.note = battle ? null : "現在不能這麼做。";
    if (!battle) return cx.notify();
    this.fight = ongoing = { leader, battle, won: null, news: [], beats: null, recap: null, menu: null, item: null, pass: null, hands: {} };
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
    const first = next.gym.badges[leader.key] && !before.gym.badges[leader.key]; // no words after a rematch
    Object.assign(this.fight, { won, after: first ? LEAGUE_LINES[leader.key].after : null, news: next.log.filter(({ n }) => n > before.logged).map(({ text }) => text).concat(won && next.storyWon === leader.key ? "關掉視窗，故事會繼續。" : []) });
    ongoing = null;
  }

  /** Play `rounds` from who was `out` before them, or without animations tell them. */
  show(rounds, out) {
    const mine = this.fight, beats = beatsOf({ rounds, won: mine.won, out }, titleOf(mine.leader), (round) => {
      const film = this.filmFor(round);
      return film ? Math.max(700, filmMs(film, round.by === "foe", MOVE_MS)) : 900;
    });
    Object.assign(mine, { beats, at: Date.now(), heard: null, recap: null, menu: null, item: null, pass: null });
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
    const trainer = X.art.trainers?.[leader.look ?? leader.key];
    // The trainer slides in from the left, leaves to the right for the first Pokémon, and comes back beaten.
    const slide = kind === "intro" ? -180 * (1 - part(0, 700)) : kind === "send" && by === "foe" && !beat.mine ? 100 * part(0, 400) : kind === "end" && this.fight.won ? 100 * (1 - part(0, 500)) : null;
    const box = (side) => beat[side] && !(kind === "send" && by === side && t < 750) && !(kind === "faint" && by === side && t > 500)
      ? [hpBox(X, `hm-mon-hp-${side}`, beat[side], beat[side].was + (beat[side].hp - beat[side].was) * part(100, 450), side === "mine", s)] : [];
    const play = kind === "move" && len > 700 ? { move: this.attackOf(round), film: this.filmFor(round) || null, byFoe: by === "foe", ms: t, maxMs: MOVE_MS } : null;
    return this.arena(battleScene(X, { id: "hm-mon-fight", place: this.hall(leader), mine: beat.mine?.mon ?? null, foe: beat.foe?.mon ?? null, s, anim: true, play, poses })
      .children(slide != null && trainer ? [trimmed(image(`${X.dir}/${trainer}`).w(64 * s).h(64 * s), 64 * s, 64 * s).absolute().left((144 + slide) * s).top(8 * s)] : [])
      .children(box("foe")).children(box("mine")).children(kind === "intro" ? readAhead(X, this.pictures(battle)) : []),
    saysBox(X, text, s, (_e, cx) => this.skip(cx)), "點文字框或按 Enter 略過");
  }

  /** Behind a battle: the Elite Four and the Champion have their own, and those of the story are out of doors. */
  hall({ key, look }) { return look ? "tall_grass" : this.X.art.battle?.[key] ? key : "leader"; }

  /** The battle screen over its `box`, and under them a line that isn't the game's. */
  arena(scene, box, note) {
    return div().flex().flex_col().items_center().children(scene ? [scene] : []).child(box).child(div().w(240 * SCENE).pt(5).flex().items_center().gap(8)
      .when(!!this.fight.menu && !this.beat(), (e) => e.child(button("hm-mon-fight-return", "◂ 返回", (_e, cx) => this.back(cx))))
      .child(label(note, { size: 11, color: "#d4e8fc" }).flex_1().min_w(0).whitespace_normal()));
  }

  /** Everyone's picture, and the films of the two who fight, read before the turn that needs them. */
  pictures(battle) {
    const ready = () => { if (!this.closed) this.cx.notify(); }, both = [battle.mine, battle.foe].map(({ team, out }) => team[out].mon);
    return picturesOf(this.X, [...battle.foe.team.map(({ mon }) => [mon, false]), ...battle.mine.team.map(({ mon }) => [mon, true])],
      both.flatMap(({ species, moves }) => moves.map((move) => this.filmFor({ species, move }, ready))));
  }

  /** The menu that is open, "party" also when one has to be sent, and what can be done in it: [{ id, on, tip, go(cx), … }]
   *  in the order battle-menu.js draws them, the way back last. */
  orders() {
    const { battle, menu: open, item, pass } = this.fight, fallen = mustSwitch(battle), menu = fallen || item || pass != null ? "party" : open ?? "actions";
    const { team, out } = battle.mine, { mon, pp } = team[out], usable = movesOf(battle), locked = lockedIn(battle), held = heldBy(battle);
    const to = (change) => (cx) => { Object.assign(this.fight, change); cx.notify(); }, back = { id: "hm-mon-fight-back", on: true, go: (cx) => this.back(cx) };
    const into = (next) => to({ menu: next, hands: { ...this.fight.hands, [next]: next === "moves" ? this.fight.hands.moves : 0 } });
    // `why` it is off.
    const option = (id, text, go, on = true, why = null) => ({ id: `hm-mon-fight-${id}`, text, on, go, why });
    return { menu, options: {
      actions: () => [// A move that goes on needs no choice, and may be none of its own; nor does Struggle.
        option("fight", "戰鬥", locked != null || usable[0] == null ? (cx) => this.choose({ move: usable[0] }, cx) : into("moves")),
        option("items", "背包", into("items"), locked == null, "招式還沒有結束，不能用道具"),
        option("party", "寶可夢", into("party"), !held, held), option("quit", "逃走", into("quit"))],
      quit: () => [option("yes", "是", (cx) => { this.decide(false, cx); this.skip(cx); }), option("no", "否", back.go)],
      moves: () => mon.moves.map((id, i) => { const [type, , , full] = MOVE_STATS[id];
        return { ...option(`move-${id}`, moveLabel(id), passesOn(battle, id) ? to({ pass: id, hands: { ...this.fight.hands, party: 0 } }) : (cx) => this.choose({ move: id }, cx), usable.includes(id), pp[i] ? barredBy(battle, id) : "這招沒有 PP 了"), tip: moveTip(id, barredBy(battle, id)), pp: pp[i], full, type: TYPE_LABELS[type] }; }),
      items: () => [...Object.keys(ITEMS).filter((key) => forBattle(key) && this.own.items[key] > 0).map((key) => ({
        ...option(`item-${key}`, itemName(key), to({ item: key, hands: { ...this.fight.hands, party: 0 } }), team.some((_, at) => helps(battle, key, at))), key, count: this.own.items[key], about: ITEMS[key].text })),
      { ...back, text: "關閉背包", about: "回到對戰。" }],
      party: () => [out, ...team.map((_, at) => at).filter((at) => at !== out)].map((at) => ({ id: `hm-mon-fight-to-${at}`, who: team[at], tip: [team[at].item && `攜帶：${itemName(team[at].item)}`, team[at].mon.moves.map(moveLabel).join("、")].filter(Boolean).join("\n"),
        on: item ? helps(battle, item, at) : team[at].hp > 0 && at !== out, go: (cx) => this.choose(item ? { item, to: at } : pass != null ? { move: pass, to: at } : { to: at }, cx) })).concat(fallen ? [] : [back]),
    }[menu]() };
  }

  back(cx) {
    const { item, pass } = this.fight;
    Object.assign(this.fight, item ? { item: null } : pass != null ? { pass: null } : { menu: null });
    cx.notify();
  }

  /** A key in a battle or while a leader speaks: true when it was for it. */
  press(key, cx) {
    const go = ["enter", "space", "z"].includes(key), leave = ["escape", "x", "backspace"].includes(key);
    if (this.meets) {
      const hand = { left: 0, up: 0, right: 1, down: 1 }[key];
      if (go) this.replies()[this.meets.hand][2](cx);
      else if (leave) this.meet(null, cx);
      else if (hand != null) { this.meets.hand = hand; cx.notify(); }
      return go || leave || hand != null;
    }
    if (this.tab !== "gym" || !this.fight || this.fight.won != null && !this.beat()) return false;
    if (this.beat()) { if (go) this.skip(cx); return go; }
    const { menu, options } = this.orders(), at = this.handAt(menu, options);
    if (leave) {
      if (!this.fight.menu) return false;
      this.back(cx);
      return true;
    }
    if (go) { if (options[at].on) options[at].go(cx); return true; }
    const list = menu === "party" || menu === "items", next = { up: at - (list ? 1 : 2), down: at + (list ? 1 : 2), left: list ? 0 : at & 1 ? at - 1 : at, right: list ? at || 1 : at | 1 }[key];
    if (next == null) return false;
    if (options[next]) this.point(menu, next, cx);
    return true;
  }

  handAt(menu, options) { return Math.min(this.fight.hands[menu] ?? 0, options.length - 1); }
  point(menu, i, cx) { if (this.fight.hands[menu] !== i) { this.fight.hands[menu] = i; cx.notify(); } }

  /** Your turn, on the screen of the menu that is open. */
  command() {
    const X = this.X, s = SCENE, { leader, battle, item, pass, recap } = this.fight, { mine, foe } = onField(battle), { menu, options } = this.orders();
    const hand = { at: this.handAt(menu, options), over: (i, cx) => this.point(menu, i, cx), pick: (i, cx) => { this.focus.focus(); options[i].go(cx); } };
    const { on, why } = options[hand.at], note = (!on && why) || recap || "方向鍵選擇，Enter 決定，Esc 返回";
    if (menu === "items") return this.arena(null, bagScreen(X, options, hand, s), note);
    if (menu === "party") return this.arena(null, partyScreen(X, item ? `${itemName(item)}要用在哪隻身上？` : pass != null ? "要接棒給哪隻？" : mustSwitch(battle) ? "要派出哪隻寶可夢？" : "要換哪隻上場？", options, hand, s), note);
    const box = (side, who) => who ? [hpBox(X, `hm-mon-hp-${side}`, who, who.hp, side === "mine", s)] : [];
    const asks = menu === "quit" ? ["訓練家對戰不能逃走！", "要認輸嗎？"] : [monLabel(mine.mon.species), "要做什麼？"];
    return this.arena(battleScene(X, { id: "hm-mon-fight", place: this.hall(leader), mine: mine.mon, foe: foe.mon, s, anim: animPref() })
      .children(box("foe", foe)).children(box("mine", mine)).children(readAhead(X, this.pictures(battle))),
    menu === "moves" ? moveBox(X, options, hand, s) : actionBox(X, asks, options, hand, s), note);
  }

  gym(own) {
    const beat = this.fight && this.beat();
    if (beat) return this.replay(beat);
    if (this.fight && this.fight.won == null) return this.command();
    if (this.meets) return this.meeting();
    const next = nextLeader(own), story = this.live ? STORY[own.story] : null;
    return div().flex().flex_col().gap(6)
      .when(!!this.fight, (e) => e.child(div().id("hm-mon-fight-over").p(8).rounded(5).bg(this.fight.won ? P.pick : P.pickLo).border(2).border_color(this.fight.won ? P.gold : P.line)
        .children(this.fight.after ? [label(titleOf(this.fight.leader), { size: 14 }), ...spoken(this.fight.after, 13)] : [])
        .children(this.fight.news.map((text) => label(text).whitespace_normal()))))
      .child(label(`隊伍第一隻先上場，招式和換誰上場由你決定。徽章 ${badgeCount(own)} / ${BADGES}${next ? "" : " · 你是冠軍！"}`, { size: 11, color: "#d4e8fc" }))
      .when(!!story, (e) => e.child(label(`${story.chapter}：${nextStory(own) ? `${story.name}在路上等你說話。`
        : `要先打贏 ${LEAGUE.find(({ key }) => key === story.after).name}，故事才會繼續。`}`, { size: 11, color: "#d4e8fc" }).id("hm-mon-story")))
      .children(LEAGUE.map((leader, i) => {
        const block = leaderBlock(own, leader.key), badge = i < BADGES, again = isRematch(own, leader.key), won = again || block === "won";
        const status = { won: `已取得徽章 · ${dateOf(own.gym.badges[leader.key])}`, locked: `要先打贏 ${next?.name}`,
          rest: "隊伍在休息，完成任一個任務後才能再挑戰" }[block] ?? (again ? `已打贏 · ${dateOf(own.gym.badges[leader.key])}，再戰只給經驗值` : `獎勵：${itemsText(leader.items)}`);
        return div().id(`hm-mon-gym-${leader.key}`).flex().items_center().gap(8).p(6).rounded(5).bg(won ? P.seaHi : P.seaLo).border(2).border_color(won ? P.gold : P.line)
          .child(picture(this.X, this.X.art.trainers?.[leader.key], 48))
          .child(div().w(134).flex_none().child(label(leader.name)).child(label(`${leader.town} · ${badge ? `第 ${i + 1} 枚徽章` : i === LEAGUE.length - 1 ? "冠軍" : "四天王"}`, { size: 10, color: "#d4e8fc" })))
          .child(div().flex().flex_1().min_w(0).children(leader.party.map((mon, slot) => div().w(48).flex_none().flex().flex_col().items_center()
            .child(icon(this.X, mon.species, false, `hm-mon-gym-${leader.key}-${slot}`, 1)).child(label(`Lv ${mon.level}`, { size: 9.5 })))))
          .when(badge, (e) => e.child(picture(this.X, this.X.art.badges?.[leader.key], 30).opacity(won ? 1 : 0.25)))
          .child(div().w(badge ? 152 : 190).flex_none().flex().flex_col().gap(4).child(label(status, { size: 10.5, color: "#d4e8fc" }).whitespace_normal())
            .when(!block || block === "rest", (e) => e.child(button(`hm-mon-challenge-${leader.key}`, again ? "再戰" : "挑戰", (_e, cx) => again ? this.takeOn(leader, cx) : this.meet(leader, cx), { on: !block, active: !block }))));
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
        .child(picture(this.X, this.X.art.items?.[key], 32))
        .child(div().flex_1().min_w(0).child(label(`${ITEMS[key].name} × ${own.items[key]}`)).child(label(`${ITEMS[key].kind} · ${ITEMS[key].text}`, { size: 10.5, color: "#d4e8fc" }).whitespace_normal()))
        .when(forMon(key), (e) => e.child(button(`hm-mon-use-${key}`, "給牠", (_e, cx) => {
          const { roster: next, evolved } = applyItem(this.own, mon.id, key, { at: Date.now(), hour: new Date().getHours() });
          this.save(next, cx, { evolved, refused: `${ITEMS[key].name}對${nameOf(mon)}沒有效果。` });
        }, { on: !!mon && !mon.egg })))));
  }

  /** The Day Care's yard with your guests, a heart when they get along, and an egg in the gap of the fence. */
  yard(guests, egg, chance) {
    const X = this.X, map = X.art.locations?.route117, anim = this.live && animPref();
    const at = (el, [x, y]) => el.absolute().left(x).top(y);
    return div().id("hm-mon-yard").relative().w(YARD.w).h(YARD.h).flex_none().overflow_hidden().bg("#73c5a4")
      .when(!!map?.file, (e) => e.child(image(`${X.dir}/${map.file}`).absolute().left(-YARD.x).top(-YARD.y).w(map.w * 32).h(map.h * 32)))
      .children(guests.map((mon, i) => at(div().id(`hm-mon-c-${mon.id}`), YARD.guests[i]).cursor_pointer().tooltip(aboutMon(this.own, mon))
        .on_click((_e, cx) => this.select(mon, cx)).child(this.face(mon, `hm-mon-ci-${mon.id}`, 2, anim))))
      .when(chance > 0, (e) => e.child(at(div().id("hm-mon-heart"), YARD.heart).child(effect(X, "heart", "hm-mon-heart-i", 500, false))))
      .when(!!egg, (e) => e.child(at(div().id("hm-mon-found"), YARD.egg).tooltip("培育屋發現的蛋").child(this.face(egg, "hm-mon-found-i", 2))));
  }

  daycare(own, sel, list) {
    const guests = own.daycare.ids.map((id) => own.mons[id]), { egg } = own.daycare, { chance, why } = guests.length === 2 ? pairing(...guests) : {}, block = eggBlock(own);
    const card = (mon) => div().id(`hm-mon-care-${mon.id}`).p(8).flex().flex_col().gap(5).rounded(5).cursor_pointer()
      .bg(P.seaHi).border(2).border_color(mon === sel ? P.gold : "#5c9ee0").hover((s) => s.border_color(P.gold)).on_click((_e, cx) => this.select(mon, cx))
      .child(div().flex().justify_between().child(label(`${nameOf(mon)}${mon.shiny ? " ★" : ""} ${genderMark(mon)}`)).child(label(`Lv ${mon.level}`)))
      .child(div().h(7).bg(P.line).child(div().h_full().w(`${Math.round(100 * expRatio(mon))}%`).bg("#40c8f8")))
      .child(div().flex().items_center().justify_between().child(label(mon.level < MAX_LEVEL ? `距離升級還差 ${toNext(mon)}` : "已滿級", { size: 11, color: "#d4e8fc" }))
        .child(button(`hm-mon-back-${mon.id}`, "送回電腦", (_e, cx) => this.save(fromDaycare(this.own, mon.id), cx))));
    const vacant = () => div().min_h(60).flex().items_center().justify_center().rounded(5).border(2).border_dashed().border_color("#5c9ee0").child(label("空位", { color: "#d4e8fc" }));
    const line = (text) => label(text, { size: 11, color: "#d4e8fc" }).whitespace_normal();
    const seats = [0, 1].map((i) => guests[i] ? card(guests[i]) : vacant()), side = div().flex_1().min_w(0).flex().flex_col().gap(6);
    const care = () => side.children(list ? seats : [div().flex().gap(8).children(seats.map((seat) => seat.flex_1().min_w(0)))])
      .when(!!egg, (e) => e.child(div().flex().flex_wrap().items_center().gap(6)
        .child(button("hm-mon-egg", "領取蛋", (_e, cx) => this.save(takeEgg(this.own), cx), { on: !block, active: !block }))
        .child(line(block ? EGG_BLOCKS[block] : "領走這顆蛋後才會再生蛋"))))
      .children(!egg && guests.length === 2 ? [line(chance ? `每個任務有 ${chance}% 機會發現蛋` : APART[why])] : [])
      .child(line("每完成一個任務各得 256 經驗值；升級學新招時會忘掉最舊的招式。"))
      .children(list ? [line(`選一隻，再按右邊的「寄放」 · ${this.count(list)}`)] : []);
    // It all has to fit without scrolling: the guests stand beside the Box, and an open list of choices takes their place.
    return div().flex().flex_col().gap(6).child(this.yard(guests, egg, chance))
      // Only Pokémon in the PC can board, so the choice is right here.
      .when(!!list, (e) => e.child(div().flex().flex_wrap().gap(5).children(this.controls())
        .when(!!list.guest, (row) => row.child(button("hm-mon-matching", "只看合得來", (_e, cx) => { this.matching = !this.matching; this.page = 0; cx.notify(); }, { active: this.matching })))))
      .child(div().flex().gap(8)
        .when(!!list, (e) => e.child(div().w(320).flex_none().child(this.pc(sel, list, {
          s: 2, prefix: "hm-mon-cp", empty: "電腦裡沒有寶可夢。先到「隊伍」把一隻放進電腦，或到「野生」抓一隻。",
          cell: (mon) => {
            if (!list.guest) return null;
            const { chance: odds, why: apart } = pairing(list.guest, mon);
            return { dim: !odds, tip: `${aboutMon(own, mon)}\n${odds ? `和${nameOf(list.guest)}生蛋的機率 ${odds}%` : APART[apart]}` };
          },
        }))))
        .child(list && this.menu ? side.children(this.choices(list)) : care()));
  }

  summary(own, mon) {
    const box = div().id("hm-mon-summary").w(330).flex_none().h_full().p(8).flex().flex_col().gap(4).bg(P.seaLo).border_l(2).border_color(P.line).overflow_y_scroll();
    const act = (id, text, change, opts) => button(`hm-mon-a-${id}`, text, (_e, cx) => this.save(change(this.own, mon.id), cx), opts);
    const inTeam = own.team.includes(mon.id), boarded = own.daycare.ids.includes(mon.id), out = onDuty(own, mon.id);
    const busy = midTask(own, mon.id), reserves = own.team.filter((id) => id !== mon.id && !own.mons[id].egg);
    const actions = div().flex().flex_wrap().gap(5)
      .when(inTeam, (e) => e.child(act("up", "往前排", moveUp, { on: own.team[0] !== mon.id }))
        .child(act("bag", "放進電腦", toBag, { on: !out, tip: out ? "上場中，先換別隻上場" : null })))
      .when(inTeam && busy, (e) => e.child(label("任務進行中，完成後才能換別隻上場", { size: 11 }).w_full()))
      .when(inTeam && out && !busy, (e) => e.child(label("換誰上場：", { size: 11 }).w_full())
        .children(reserves.map((id) => {
          const other = own.mons[id], waiting = midTask(own, id);
          return act(`out-${id}`, `${nameOf(other)} Lv ${other.level}${onDuty(own, id) ? " · 上場中" : ""}`, (r, outId) => swapIn(r, id, outId),
            { on: !waiting, tip: waiting ? "牠的任務進行中，完成後才能交換" : null });
        }))
        .child(button("hm-mon-a-pick", "從電腦選…", (_e, cx) => { this.tab = "bag"; this.page = 0; this.note = null; cx.notify(); })))
      .when(!inTeam && !boarded, (e) => e.child(act("team", "加入隊伍", toTeam, { on: !out && own.team.length < TEAM_SIZE }))
        .when(!mon.egg, (e2) => e2.child(act("care", "寄放", toDaycare, { on: !out && own.daycare.ids.length < 2 })))
        .child(button("hm-mon-a-free", this.releasing === mon.id ? "確定野放？無法復原" : "野放", (_e, cx) => {
          if (this.releasing === mon.id) this.save(release(this.own, mon.id), cx, { done: `野放了${nameOf(mon)}，得到神奇糖果 ×1。` });
          else { this.releasing = mon.id; cx.notify(); }
        }, { on: !out, danger: true })))
      .when(!inTeam && !boarded, (e) => e.child(label("替換隊伍中的：", { size: 11 }).w_full()).children(own.team.map((id) => {
        const busy = midTask(own, id), other = own.mons[id];
        return act(`swap-${id}`, other.egg ? "蛋" : `${nameOf(other)} Lv ${other.level}`, (r, inId) => swapIn(r, inId, id),
          { on: !out && !busy, tip: out ? "這隻正在上場，不能換進隊伍" : busy ? "任務進行中，完成後才能替換" : null });
      })))
      .when(boarded, (e) => e.child(act("back", "送回電腦", fromDaycare)));
    if (mon.egg) return box.child(txt("蛋", { size: 17, color: P.paper, shadow: P.line })).child(label(`帶在隊伍裡再完成 ${mon.egg} 個任務就會孵化。`)).child(actions);

    const nature = natureEffect(natureOf(mon)), stats = statsOf(mon);
    const row = (cells, color) => div().flex().children(cells.map((text, i) => div().w(i ? 58 : 66).flex_none().child(label(text, { size: 11, color: color ?? P.paper }))));
    const line = (text) => label(text, { size: 11, color: "#d4e8fc" }).whitespace_normal();
    const sick = mon.pokerus ? mon.pokerus.until > Date.now() ? " · 寶可病毒" : " · 寶可病毒已痊癒" : "";
    const pool = learnable(mon), options = [["level", "升級學會的", pool.level], ["tm", "招式機", pool.tm]].filter(([, , moves]) => moves.length);
    const picking = !mon.learn.length && this.slot?.id === mon.id ? this.slot.at : null;
    const slotButton = (at, text, tip) => button(`hm-mon-move-${at}`, text, (_e, cx) => { this.slot = picking === at ? null : { id: mon.id, at }; cx.notify(); }, { active: picking === at, tip });
    const effort = mon.evs.reduce((a, b) => a + b, 0);
    return box
      .child(div().flex().items_center().gap(8).child(front(this.X, mon.species, 72, mon.shiny))
        .child(div().flex().flex_col().gap(3)
          .child(txt(`${upper(monLabel(mon.species))}${mon.shiny ? " ★" : ""}`, { size: 16, color: P.paper, shadow: P.line }))
          .child(label(`Lv ${mon.level} ${{ m: "♂", f: "♀" }[genderOf(mon)] ?? ""}${sick}`))
          .child(label(`個性${NATURES[natureOf(mon)]} · 特性 ${ABILITY_NAMES[abilityOf(mon)]}`, { size: 10.5, color: "#d4e8fc" }))))
      .child(div().h(7).w(306).bg(P.line).child(div().h_full().w(Math.round(306 * expRatio(mon))).bg("#40c8f8")))
      .child(line(mon.level < MAX_LEVEL ? `經驗值 ${mon.exp} · 距離升級還差 ${toNext(mon)}` : `經驗值 ${mon.exp} · 已滿級`))
      .child(actions)
      .child(div().flex_none().flex().flex_col().child(row(["能力", "數值", "個體值", "努力值"], P.gold))
      .children(STAT_LABELS.map((name, i) => row([`${name}${nature?.up === i ? "↑" : nature?.down === i ? "↓" : ""}`, stats[i], mon.ivs[i], mon.evs[i]]))))
      .child(line(`努力值合計 ${effort} / 510 · 親密度 ${mon.friendship} / 255 · 美麗 ${mon.beauty}`))
      .when(!!mon.item, (e) => e.child(div().flex().items_center().gap(6).child(line(`攜帶：${itemName(mon.item)}`)).child(picture(this.X, this.X.art.items?.[mon.item], 24)).child(act("take", "取下", takeItem))))
      .when(mon.learn.length > 0, (e) => e.child(div().p(6).bg(P.pickLo).rounded(4).flex().items_center().gap(6)
        .child(div().id("hm-mon-learn").flex_1().min_w(0).tooltip(moveTip(mon.learn[0])).child(label(`想學 ${moveLabel(mon.learn[0])}！點下面一個招式忘掉它，或：`, { size: 11 }).whitespace_normal()))
        .child(act("skip", "放棄學習", (r, id) => decideMove(r, id, null)))))
      .child(div().flex().flex_wrap().gap(4).children(mon.moves.map((move, slot) => mon.learn.length
        ? act(`mv-${slot}`, moveLabel(move), (r, id) => decideMove(r, id, slot), { tip: moveTip(move) })
        : slotButton(slot, moveLabel(move), moveTip(move))))
        .when(mon.moves.length < 4 && !mon.learn.length && options.length > 0, (e) => e.child(slotButton(mon.moves.length, "＋", "多學一招"))))
      .when(picking != null, (e) => e.child(line(picking < mon.moves.length ? `把 ${moveLabel(mon.moves[picking])} 換成：` : "多學一招：")).children(options.map(([key, name, moves]) => div().id(`hm-mon-pool-${key}`).flex_none().flex().flex_col().gap(4)
        .child(label(name, { size: 11, color: P.gold }))
        .child(div().flex().flex_wrap().gap(4).children(moves.map((move) => button(`hm-mon-learn-${move}`, moveLabel(move), (_e, cx) => { this.slot = null; this.save(setMove(this.own, mon.id, picking, move), cx); }, { tip: moveTip(move) })))))))
      .children([this.hints(mon.species).join("　")].filter(Boolean).map(line))
      .child(line(`蛋群 ${growthOf(mon.species).groups.map((key) => GROUP_NAMES[key]).join("、")}`))
      .child(line(`${MET[mon.met.how]} · ${dateOf(mon.met.at)} · 當時 Lv ${mon.met.level}`));
  }
}


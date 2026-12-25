// Draws 「我的寶可夢」 (pokemon.js) with the real rules into plain nodes, and clicks its buttons.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as Attacks from "../mods/herdrmon/attacks.js";
import * as Films from "../mods/herdrmon/move-films.js";
import * as Battle from "../mods/herdrmon/battle.js";
import * as League from "../mods/herdrmon/league.js";
import * as Balls from "../mods/herdrmon/balls.js";
import * as Growth from "../mods/herdrmon/growth.js";
import * as Roster from "../mods/herdrmon/roster.js";
import * as Story from "../mods/herdrmon/story.js";
import * as PcModel from "../mods/herdrmon/pc-model.js";
import * as Scenes from "../mods/herdrmon/scenes.js";
import * as Dex from "../mods/herdrmon/editions/pokedex.js";
import * as Names from "../mods/herdrmon/editions/names.js";
import { MOVE_STATS } from "../mods/herdrmon/editions/battle-data.js";
import { MOVES } from "../mods/herdrmon/editions/growth-data.js";
import { ABILITY_TEXT, MOVE_TEXT } from "../mods/herdrmon/editions/move-text.js";
import emerald from "../mods/herdrmon/editions/emerald.js";
import { kidsOf } from "./lib/fake-div.mjs";

// Each file keeps its own names, as a module does, and hands its exports to the next one.
const code = ["battle-scene.js", "battle-menu.js", "party-menu.js", "pc.js", "summary-screen.js", "pokemon.js"].map((file) => {
  const source = readFileSync(new URL(`../mods/herdrmon/${file}`, import.meta.url), "utf8").replace(/^import [\s\S]*?;\n/gm, "").replace("export default class", "export const Pokemon = class");
  const names = [...source.matchAll(/^export (?:const|function) (\w+)/gm)].map(([, name]) => name);
  return `(() => {\n${source.replace(/^export /gm, "")}\nObject.assign(globalThis, { ${names.join(", ")} });\n})();`;
}).join("\n");
const NOON = new Date(2026, 11, 24, 12).getTime();
const lcg = (seed = 1) => () => (seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0) >>> 16;

function div() {
  const data = { kids: [], props: {} };
  const node = new Proxy(data, { get(target, key) {
    if (key in target) return target[key];
    if (key === "when") return (ok, fn) => ok ? fn(node) : node;
    if (key === "child" || key === "children") return (...args) => { data.kids.push(...kidsOf(key, args)); return node; };
    return (...args) => { data.props[key] = args.at(-1); return node; };
  } });
  return node;
}
const path = () => { const p = { add_polygon: (points) => { p.points = points; return p; }, build: () => p }; return p; }, PathBuilder = { fill: path, stroke: path };
const flatten = (node) => !node?.kids ? [] : [node, ...node.kids.flatMap(flatten)];
const textOf = (node) => typeof node === "string" ? node : (node?.kids ?? []).map(textOf).join(" ");

function fixture({ demo = false, checking = false, own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: lcg(3) }), animate = false, ...props } = {}) {
  const state = { now: NOON, own, animate, random: null, timers: [], store: new Map(), sounds: [], town: emerald.towns[0] };
  const spaces = [{ id: "s", active: true }];
  const X = { ...emerald, frameN: () => 1, dir: "art", art: { pc: { wallpapers: Object.fromEntries(PcModel.DEFAULT_WALLPAPERS.map((name) => [name, { file: `pc/${name}.png` }])), hand: { file: "pc/hand.png", frames: 4 } }, towns: Object.fromEntries(emerald.towns.map(({ key }) => [key, {}])), locations: Object.fromEntries(emerald.towns.map(({ route }) => [route, {}])), mons: {} } };
  const globals = {
    ...Attacks, ...Films, image: (file) => div().id(file), frame: () => [], customSprite: () => div(), renderAttack: () => [], ...Balls, ...Battle, ...League, ...Story, ...Growth, ...Scenes, ...PcModel, ...Roster, ...Dex, ...Names, MOVE_STATS, MOVES, MOVE_TEXT, ABILITY_TEXT, PathBuilder, window: { paint_path: ({ points }) => div().points(points) }, div, P: {}, ScrollHandle: { new: () => ({ release() {} }) }, checking: () => checking, closeOverlay() {}, props: () => ({}),
    focused: () => ({ space: "s" }), spaces: () => spaces, shared: (key) => state.store.get(key), setShared: (key, value) => state.store.set(key, value),
    towns: () => ({ s: state.town }), animPref: () => state.animate, icon: (_X, species, hop, id) => div().id(id).hop(hop).child(species), partnerIcon: (_X, mon, _hop, id) => div().id(id).child(mon.species ?? mon), clip: (v) => v, front: (_X, species) => div().child(species),
    effect: (_X, key, id) => div().id(id).child(key), renderBallFx: () => div(), txt: (value) => div().child(value), uiFont: () => "", uiSz: (n) => n, upper: (v) => v.toUpperCase(),
    roster: () => state.own, saveRoster: (next) => { state.own = next; }, shinyOdds: () => 0,
    music: { loadIndex: async () => null, sfx: (name) => state.sounds.push(name) },
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [state.now])); } static now() { return state.now; } },
    Math: Object.assign(Object.create(Math), { random: () => state.random ?? 0.5 }),
  };
  runInNewContext(code, globals);
  const view = new globals.Pokemon();
  const cx = { notify() {}, stop_propagation() {}, focus_handle: () => ({ focus() {} }), timer: { after: (ms, fn) => state.timers.push(fn) } };
  const open = (pr) => Object.assign(view, { closed: false }).init({ demo, ...pr }, X, cx);
  open(props);
  let root;
  const draw = () => { root = view.render(cx); return flatten(root); };
  const find = (id) => draw().find((n) => n.props.id === id);
  return { state, view, X, globals, open, find, text: () => { draw(); return textOf(root); }, tip: (id) => find(id).props.tooltip,
    ids: (prefix) => draw().map((n) => n.props.id).filter((id) => id?.startsWith(prefix)),
    key(key) { draw(); root.props.on_key_down({ key }, cx); }, hand: () => { const { left, top } = find("hm-mon-hand").props; return [left, top]; },
    hover(id) { find(id).props.on_hover(true, cx); },
    can: (id) => !!find(id)?.props.on_click, click(id) { const node = find(id); assert.ok(node?.props.on_click, `${id} can be clicked`); node.props.on_click({}, cx); } };
}

test("the 野生 tab names today's swarm and takes the space to its road", () => {
  const f = fixture(), today = Scenes.outbreakOn(f.X, Scenes.dayOf(NOON));
  f.state.town = f.X.towns.find(({ route }) => route !== today.road);
  f.click("hm-mon-tab-wild");
  assert.match(f.text(), new RegExp(`今天 ${today.road.replace("route", "")} 號道路.* 有大量的 ${Dex.monLabel(today.species)} 出沒`));
  f.state.store.set(Scenes.ROADS_KEY, { closed: "route101" });
  f.click("hm-mon-swarm");
  assert.deepEqual({ ...f.state.store.get(Scenes.ROADS_KEY) }, { s: today.road });
  assert.ok(!f.can("hm-mon-swarm"), "already there");
});

test("the Pokédex says where a species lives once you have seen it", () => {
  const f = fixture();
  f.state.own = { ...f.state.own, dex: { seen: { ...f.state.own.dex.seen, oddish: 1, bulbasaur: 1, charmander: 1 }, caught: { ...f.state.own.dex.caught, charmander: 1 } } };
  f.click("hm-mon-tab-dex");
  assert.match(f.tip("hm-mon-d-bulbasaur"), /還沒抓到\n只在大量出沒時出現$/);
  assert.match(f.tip("hm-mon-d-charmander"), /只在大量出沒時出現\n→ 火恐龍/);
  assert.equal(f.tip("hm-mon-d-squirtle"), undefined);
  f.click("hm-mon-next");
  assert.match(f.tip("hm-mon-d-oddish"), /出沒道路：117 號道路.*110 號道路.*120 號道路.*121 號道路/);
});

/** The starter plus `list` ([species, level, extra]) in the PC, with ids from 2. */
const withBox = (list) => {
  const own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: lcg(3) });
  const mons = Object.fromEntries(list.map(([species, level, extra], i) => [i + 2, { ...Growth.makeMon({ id: String(i + 2), species, level, how: "wild", at: i }, lcg(i + 1)), ...extra }]));
  return { ...own, nextId: list.length + 2, mons: { ...own.mons, ...mons } };
};

test("the PC and the Day Care share one sort and filter, and a change goes back to page 1", () => {
  const f = fixture({ own: withBox([...Array.from({ length: 34 }, (_, i) => ["zubat", i + 2]), ["ralts", 60], ["aron", 5, { egg: 4 }]]) });
  const shown = (prefix) => f.ids(prefix).filter((id) => /-\d+$/.test(id));
  f.click("hm-mon-tab-bag");
  assert.match(f.text(), /符合 36 隻/);
  assert.equal(shown("hm-mon-b-").length, 30);
  f.click("hm-mon-next");
  assert.equal(shown("hm-mon-b-").length, 6);
  f.click("hm-mon-sorts");
  f.click("hm-mon-sort-level");
  assert.match(f.text(), /1 \/ 2/);
  assert.equal(shown("hm-mon-b-")[0], "hm-mon-b-36", "the highest level");
  f.click("hm-mon-types");
  f.click("hm-mon-type-psychic");
  assert.match(f.text(), /屬性：超能力/);
  f.click("hm-mon-tab-daycare");
  assert.deepEqual(shown("hm-mon-cp-"), ["hm-mon-cp-36"]);
  f.click("hm-mon-shiny");
  assert.match(f.text(), /沒有符合條件的寶可夢.*符合 0 隻/);
  f.click("hm-mon-shiny");
  f.click("hm-mon-types");
  f.click("hm-mon-type-all");
  assert.match(f.text(), /符合 35 隻/, "an egg can't board");
});

test("the PC is the game's Box: thirty icons on its wallpaper, with everything else in a tooltip", () => {
  const own = withBox([...Array.from({ length: 66 }, (_, i) => ["zubat", i + 2]), ["ralts", 60, { shiny: true }], ["aron", 5, { egg: 4 }]]);
  const f = fixture({ own: { ...own, duty: { "a:t1": { mon: "68", working: true } } } });
  const wallpaper = () => PcModel.DEFAULT_WALLPAPERS.find((name) => f.find(`art/pc/${name}.png`));
  f.click("hm-mon-tab-bag");
  assert.match(f.text(), /盒子 1 \/ 3 · 符合 68 隻 · 共 69 \/ 420 隻 Subagent 會從這裡派出/);
  const { w, h } = f.find("hm-mon-box").props;
  assert.deepEqual([w, h], [480, 432]);
  assert.match(f.tip("hm-mon-b-68"), /^拉魯拉絲 ★ [♂♀] Lv 60 · 上場中$/);
  assert.match(f.tip("hm-mon-b-67"), /^超音蝠 [♂♀] Lv 67$/);
  assert.equal(f.tip("hm-mon-b-69"), "蛋 · 還要 4 個任務");
  assert.equal(textOf(f.find("hm-mon-b-67")), "zubat", "just the picture");
  assert.match(textOf(f.find("hm-mon-summary")), / 蛋 .*再完成 \d+ 個任務/, "the first of the Box until you pick one");
  assert.equal(wallpaper(), "forest");
  f.click("hm-mon-prev");
  assert.match(f.text(), /盒子 3 \/ 3/, "round from the first to the last");
  assert.equal(wallpaper(), "desert");
  assert.match(textOf(f.find("hm-mon-summary")), /Lv 9/, "the first of that Box");
  f.click("hm-mon-next");
  assert.match(f.text(), /盒子 1 \/ 3/);
  assert.ok(!f.find("hm-mon-to-box-2"));
  f.click("hm-mon-box-name");
  assert.equal(f.ids("hm-mon-to-box-").length, 3);
  f.click("hm-mon-to-box-2");
  assert.match(f.text(), /盒子 2 \/ 3/);
  assert.ok(!f.find("hm-mon-to-box-2"), "choosing closes the list");
  assert.ok(!fixture({ own: withBox([["ralts", 5]]), tab: "bag" }).find("hm-mon-next"), "a single Box has no arrows");
  assert.match(fixture({ own: withBox([]), tab: "bag" }).text(), /電腦還是空的/);
});

test("the arrow keys move the hand between Pokémon and past an edge into the next Box", () => {
  const f = fixture({ tab: "bag", own: withBox(Array.from({ length: 38 }, (_, i) => ["zubat", i + 2])) }); // 30 and 8, newest first
  const at = () => Number(textOf(f.find("hm-mon-summary")).match(/Lv (\d+)/)[1]), slot = (level) => (39 - level) % 30;
  assert.equal(at(), 39);
  const start = f.hand();
  f.key("right");
  assert.equal(slot(at()), 1);
  assert.ok(f.hand()[0] > start[0] && f.hand()[1] === start[1], "the hand goes along");
  f.key("down");
  assert.equal(slot(at()), 7);
  f.key("up");
  f.key("left");
  f.key("left");
  assert.match(f.text(), /盒子 2 \/ 2/);
  assert.equal(slot(at()), 5, "the same row's last cell");
  f.key("down");
  assert.equal(slot(at()), 7, "never on an empty cell");
  f.key("up");
  assert.equal(slot(at()), 1);
  f.click("hm-mon-b-4"); // slot 5 of the second Box
  f.key("right");
  assert.match(f.text(), /盒子 1 \/ 2/);
  assert.equal(at(), 39);
  f.click("hm-mon-tab-dex");
  f.key("right");
  assert.match(f.text(), /1 \/ 10/, "other tabs have no hand");
});

test("複選 in the PC keeps its picks across pages and filters, and releases them together after asking", () => {
  const own = withBox([...Array.from({ length: 32 }, (_, i) => ["zubat", i + 2]), ["ralts", 60, { item: "exp_share" }]]);
  const f = fixture({ own: { ...own, duty: { "a:t1": { mon: "20", working: true } } } });
  f.click("hm-mon-tab-bag");
  f.click("hm-mon-b-34");
  assert.ok(!f.can("hm-mon-free-picks"), "a click only picks in 複選");
  f.click("hm-mon-multi");
  assert.ok(!f.can("hm-mon-free-picks"), "nothing picked yet");
  f.click("hm-mon-b-34");
  f.click("hm-mon-b-33");
  f.click("hm-mon-b-33");
  f.click("hm-mon-b-20");
  assert.match(f.text(), /上場中的寶可夢不能野放.*已選 1 隻/);
  f.click("hm-mon-next");
  f.click("hm-mon-b-2");
  f.click("hm-mon-types");
  f.click("hm-mon-type-psychic");
  assert.match(f.text(), /已選 2 隻/);
  assert.match(textOf(f.find("hm-mon-b-34")), /✓/);
  f.click("hm-mon-free-picks");
  assert.equal(Object.keys(f.state.own.mons).length, 34, "asks first");
  assert.match(f.text(), /確定野放 2 隻.*要野放的：拉魯拉絲 Lv 60、超音蝠 Lv 2|確定野放 2 隻.*要野放的：超音蝠 Lv 2、拉魯拉絲 Lv 60/);
  f.click("hm-mon-free-picks");
  assert.ok(!f.state.own.mons[34] && !f.state.own.mons[2] && f.state.own.mons[33]);
  assert.equal(f.state.own.items.exp_share, 1, "what it held comes back");
  assert.match(f.text(), /野放了 2 隻寶可夢，得到神奇糖果 ×2。.*已選 0 隻/);
  f.click("hm-mon-types");
  f.click("hm-mon-type-all");
  f.click("hm-mon-b-33");
  f.click("hm-mon-tab-team");
  f.click("hm-mon-tab-bag");
  assert.doesNotMatch(f.text(), /已選/, "another tab ends it");
});

test("隊伍 shows all there is to know about your six, and a click picks one", () => {
  const own = withBox([["ralts", 60, { shiny: true, learn: [1] }], ["aron", 5, { egg: 4 }], ["zubat", 9], ["abra", 9]]);
  const f = fixture({ own: { ...own, team: ["1", "2", "3", "4"], duty: { "a:t1": { mon: "1", working: true }, "a:t2": { mon: "4", working: false } } } });
  const slot = (id) => textOf(f.find(`hm-mon-t-${id}`)), of = (id) => ({ m: "♂", f: "♀" })[Growth.genderOf(own.mons[id])];
  assert.match(slot(1), new RegExp(`treecko 木守宮 ${of(1)} Lv5 +任務中$`));
  assert.match(slot(2), new RegExp(`拉魯拉絲 ★ ${of(2)} Lv60 +待命中 · 想學新招$`));
  assert.match(slot(3), /蛋 +還要 4 個任務$/);
  assert.match(slot(4), /上場中$/);
  assert.doesNotMatch(f.text(), /4 \/ 6|最近發生的事/);
  assert.match(f.text(), /開 session 時，由上到下第一隻待命的寶可夢會上場/);
  const frame = (id) => f.find(`hm-mon-t-${id}`).props.border_color;
  assert.notEqual(frame(1), frame(2), "the first one is picked until you click");
  const chosen = frame(1);
  f.click("hm-mon-t-2");
  assert.equal(frame(2), chosen);
  assert.notEqual(frame(1), chosen);
  assert.match(textOf(f.find("hm-mon-summary")), /拉魯拉絲/);
  assert.equal(f.state.own.team.join(), "1,2,3,4", "nothing moves");
  f.click("hm-mon-t-empty-4");
  assert.match(f.text(), /Subagent 會從這裡派出/);
  assert.match(textOf(fixture({ own: { ...own, log: [{ n: 1, text: "撿到 連接線！", at: 0 }] } }).find("hm-mon-news")), /最近發生的事 撿到 連接線！/);
});

test("a party member in the middle of a task only says why it can't be swapped", () => {
  const own = withBox([["ralts", 60], ["aron", 5]]), team = ["1", "2"];
  const on = (working) => fixture({ own: { ...own, team, duty: { "a:t1": { mon: "1", working } } } });
  const busy = on(true), free = on(false);
  assert.match(busy.text(), /任務進行中，完成後才能換別隻上場/);
  assert.ok(!busy.find("hm-mon-a-out-2") && !busy.find("hm-mon-a-pick"));
  assert.doesNotMatch(free.text(), /任務進行中/);
  assert.ok(free.can("hm-mon-a-out-2") && free.can("hm-mon-a-pick"));
});

/** The Day Care with `guests` boarded and `list` after them in the PC: [species, level, extra], ids from 2. `pid` 0 is female, 255 male. */
const care = (guests, list = [], daycare = {}, opts = {}) => {
  const own = withBox([...guests, ...list]);
  return fixture({ tab: "daycare", ...opts, own: { ...own, ...opts.own, mons: { ...own.mons, ...opts.own?.mons }, daycare: { ids: guests.map((_, i) => String(i + 2)), egg: null, ...daycare } } });
};
const F = { pid: 0 }, M = { pid: 255 };

test("two guests who get along stand in the yard with a heart, and their cards say how they do", () => {
  const guests = [["ralts", 20, { ...F, shiny: true }], ["ralts", 100, M]], f = care(guests);
  assert.match(f.text(), /每個任務有 50% 機會發現蛋 每完成一個任務各得 256 經驗值；升級學新招時會忘掉最舊的招式。/);
  const spot = (id) => { const { left, top } = f.find(id).props; return [left, top]; };
  assert.deepEqual([spot("hm-mon-c-2"), spot("hm-mon-c-3")], [[224, 100], [320, 100]]);
  assert.ok(f.find("hm-mon-heart") && !f.find("hm-mon-found") && !f.find("hm-mon-box"), "no Box while both places are taken");
  const left = Growth.expAt("ralts", 21) - Growth.expAt("ralts", 20);
  assert.match(textOf(f.find("hm-mon-care-2")), new RegExp(`^拉魯拉絲 ★ ♀ Lv 20 +距離升級還差 ${left} 送回電腦$`));
  assert.match(textOf(f.find("hm-mon-care-3")), /♂ Lv 100 +已滿級 送回電腦$/);
  assert.match(textOf(f.find("hm-mon-summary")), /Lv 20 ♀/, "the first guest until you pick one");
  f.click("hm-mon-c-3");
  assert.match(textOf(f.find("hm-mon-summary")), /Lv 100 ♂/);
  f.click("hm-mon-back-3");
  assert.equal(f.state.own.daycare.ids.join(), "2");
  assert.ok(f.find("hm-mon-cp-3") && !f.find("hm-mon-heart"));
  assert.match(f.text(), /空位/);
});

test("the yard uses Route 117's picture, does without it, and only moves with animations on", () => {
  const guests = [["ralts", 20, F], ["ralts", 21, M]], moves = (opts) => care(guests, [], {}, opts).find("hm-mon-ci-2").props.hop;
  assert.equal(moves({ animate: true }), true);
  assert.equal(moves({ animate: false }), false);
  for (const still of [{ demo: true }, { checking: true }]) {
    const f = care(guests, [], {}, { animate: true, ...still });
    assert.ok(f.find("hm-mon-yard") && !flatten(f.find("hm-mon-yard")).some((n) => n.props.hop));
  }
  const f = care(guests);
  assert.ok(f.find("hm-mon-yard").props.bg);
  f.X.art.locations.route117 = { file: "locations/route117.png", w: 84, h: 32 };
  const { left, top, w, h } = f.find("art/locations/route117.png").props;
  assert.deepEqual([left, top, w, h], [-1600, -192, 2688, 1024]);
  f.X.art.locations = undefined;
  assert.ok(f.find("hm-mon-c-2"));
});

test("the Day Care says why two guests have no eggs", () => {
  for (const [a, b, why] of [
    [["ralts", 5, F], ["ralts", 5, F], /性別相同/], [["magnemite", 5], ["ralts", 5, F], /沒有性別的寶可夢只能和百變怪生蛋/],
    [["ralts", 5, F], ["zubat", 5, M], /蛋群不同/], [["mewtwo", 5], ["ditto", 5], /有一隻不能生蛋/], [["ditto", 5], ["ditto", 5], /兩隻都是百變怪/],
  ]) {
    const f = care([a, b]);
    assert.match(f.text(), why);
    assert.doesNotMatch(f.text(), /機會發現蛋/);
    assert.ok(!f.find("hm-mon-heart"));
  }
});

test("with one guest the Box beside the filters shows who gets along with it", () => {
  const f = care([["ralts", 20, F]], [["ralts", 9, M], ["zubat", 9, M], ["ditto", 9], ["aron", 5, { egg: 4 }], ["kirlia", 30, M]]);
  f.state.own = { ...f.state.own, duty: { "h:a:job": { mon: "7", working: false } } };
  const dim = (id) => flatten(f.find(`hm-mon-cp-${id}`)).some((n) => n.props.opacity < 1);
  assert.deepEqual([3, 4, 5, 7].map(dim), [false, true, false, false]);
  assert.match(f.tip("hm-mon-cp-3"), /Lv 9\n和拉魯拉絲生蛋的機率 50%$/);
  assert.match(f.tip("hm-mon-cp-5"), /20%$/);
  assert.match(f.tip("hm-mon-cp-4"), /蛋群不同，不會生蛋$/);
  assert.ok(!f.find("hm-mon-cp-6"), "an egg can't board");
  const { w, h } = f.find("hm-mon-box").props;
  assert.deepEqual([w, h], [320, 288]);
  f.click("hm-mon-matching");
  assert.match(f.text(), /符合 3 隻/);
  assert.ok(!f.find("hm-mon-cp-4"));
  f.click("hm-mon-tab-bag");
  assert.match(f.text(), /符合 5 隻/, "only while you are here");
  f.click("hm-mon-tab-daycare");
  assert.match(f.text(), /符合 4 隻/);
  f.click("hm-mon-matching");
  f.click("hm-mon-cp-7");
  assert.ok(!f.can("hm-mon-a-care"), "one that is out can't board");
  f.click("hm-mon-back-2");
  assert.match(f.text(), /符合 5 隻/, "nobody left to match");
  assert.ok(!f.find("hm-mon-matching") && !dim(4));
  f.click("hm-mon-cp-4");
  f.click("hm-mon-a-care");
  assert.equal(f.state.own.daycare.ids.join(), "4");
  assert.match(f.text(), /符合 4 隻/, "it starts switched off again");
});

test("an egg comes first, can be taken once, and the button says which room is missing", () => {
  const egg = { ...Growth.makeMon({ id: "900", species: "aron", level: 5, how: "egg", at: 0 }, lcg(9)), egg: 20 }, pair = [["ralts", 20, F], ["ralts", 21, M]];
  const f = care(pair, [], { egg });
  assert.match(f.text(), /領取蛋 領走這顆蛋後才會再生蛋/);
  assert.doesNotMatch(f.text(), /機會發現蛋|可可多拉/, "nor what is inside");
  const { left, top } = f.find("hm-mon-found").props;
  assert.deepEqual([left, top], [272, 134]);
  f.click("hm-mon-egg");
  assert.equal(f.state.own.team.join(), "1,900");
  assert.ok(!f.find("hm-mon-egg") && !f.find("hm-mon-found"));
  assert.match(f.text(), /機會發現蛋/);
  const more = (n) => Array.from({ length: n }, () => ["zubat", 5]);
  const team = care(pair, more(5), { egg }, { own: { team: ["1", "4", "5", "6", "7", "8"] } });
  assert.ok(!team.can("hm-mon-egg"));
  assert.match(team.text(), /隊伍滿了/);
  const full = care(pair, more(Roster.ROSTER_CAP - 3), { egg });
  assert.ok(!full.can("hm-mon-egg"));
  assert.match(full.text(), /寶可夢已經有 420 隻，/);
  assert.doesNotMatch(full.text(), /隊伍滿了/);
});

test("an egg is a picture in all three tabs, or the word with older art", () => {
  const egg = (id) => ({ ...Growth.makeMon({ id, species: "aron", level: 5, how: "egg", at: 0, shiny: true }, lcg(9)), egg: 20 });
  const own = { ...withBox([]), team: ["1", "5"] }, all = { ...own, mons: { ...own.mons, 5: egg("5"), 6: egg("6") }, daycare: { ids: [], egg: egg("7") } };
  const seen = (art) => {
    const f = fixture({ own: all });
    Object.assign(f.X.art.mons, art);
    const show = (tab, id) => { f.click(`hm-mon-tab-${tab}`); return textOf(f.find(id)).trim().split(" ")[0]; };
    return [show("team", "hm-mon-t-5"), show("bag", "hm-mon-b-6"), show("daycare", "hm-mon-found")];
  };
  assert.deepEqual(seen({ egg: { icon: "mons/egg-icon.png", iconCols: 2 } }), ["egg", "egg", "egg"]);
  assert.deepEqual(seen({}), ["蛋", "蛋", "蛋"]);
});

test("a move's tooltip has its type, power, accuracy and text, also when one has to go", () => {
  assert.deepEqual(MOVES.filter((key) => !MOVE_TEXT[key]), []);
  const own = fixture().state.own, id = own.team[0], move = (key) => MOVES.indexOf(key);
  const withMoves = (extra) => fixture({ own: { ...own, mons: { [id]: { ...own.mons[id], moves: ["slam", "disable", "swift", "swords_dance"].map(move), learn: [], ...extra } } } });
  const f = withMoves();
  f.click("hm-mon-sheet-moves");
  assert.match(f.tip("hm-mon-move-0"), /^摔打 · 一般\n威力 80 · 命中 75 · PP 20\n將長長的尾巴/);
  assert.match(f.tip("hm-mon-move-1"), /威力 — · 命中 55 · PP 20\n/);
  assert.match(f.tip("hm-mon-move-2"), /命中 必中/);
  const full = withMoves({ learn: [move("twister")] });
  assert.match(full.tip("hm-mon-learn"), /^龍捲風 · 龍/);
  assert.match(full.tip("hm-mon-a-mv-0"), /^摔打/);
});

test("a click on a move lists what can take its place, and a click there changes it", () => {
  const own = fixture().state.own, id = own.team[0], move = (key) => MOVES.indexOf(key), known = ["pound", "leer"].map(move);
  const f = fixture({ own: { ...own, mons: { [id]: { ...own.mons[id], level: 20, moves: known, learn: [] } } } }), moves = () => [...f.state.own.mons[id].moves];
  f.click("hm-mon-sheet-moves");
  assert.ok(!f.find("hm-mon-pool-tm"));
  f.click("hm-mon-move-0");
  assert.match(f.text(), /把 拍擊 換成：.*升級學會的.*招式機/);
  assert.match(f.tip(`hm-mon-learn-${move("solar_beam")}`), /^日光束 · 草/);
  f.click("hm-mon-move-0");
  assert.ok(!f.find("hm-mon-pool-tm"), "a second click closes it");
  f.click("hm-mon-move-0");
  f.click(`hm-mon-learn-${move("solar_beam")}`);
  assert.deepEqual(moves(), ["solar_beam", "leer"].map(move));
  assert.ok(!f.find("hm-mon-pool-tm"));
  f.click("hm-mon-move-2");
  f.click(`hm-mon-learn-${move("pound")}`);
  assert.deepEqual(moves(), ["solar_beam", "leer", "pound"].map(move), "＋ fills a free slot");
  f.state.own = { ...f.state.own, mons: { [id]: { ...f.state.own.mons[id], learn: [move("slam")] } } };
  assert.ok(!f.find("hm-mon-move-0"), "the one it wants to learn comes first");
});

/** 班基拉斯 in the first place of the party, with `extra`. */
const tyranitar = (extra = {}) => {
  const own = fixture().state.own, id = own.team[0], move = (key) => MOVES.indexOf(key);
  const mon = { ...Growth.makeMon({ id, species: "tyranitar", level: 67, how: "wild", at: NOON }, lcg(4)), exp: Growth.expAt("tyranitar", 67) + 100, met: { how: "wild", at: NOON, level: 6 },
    pid: 21, ivs: [31, 30, 26, 16, 1, 0], evs: [79, 126, 100, 92, 51, 62], friendship: 255, item: null, moves: ["bite", "rock_slide", "earthquake", "crunch"].map(move), learn: [], ...extra };
  return { ...own, mons: { ...own.mons, [id]: mon } };
};
const summaryOf = (f) => textOf(f.find("hm-mon-summary"));

test("the summary has the game's three pages, and the page stays for the next Pokémon", () => {
  const own = tyranitar(), other = { ...Growth.makeMon({ id: "2", species: "ditto", level: 9, how: "egg", at: NOON }, lcg(5)), item: "leftovers" };
  const f = fixture({ own: { ...own, team: [...own.team, "2"], mons: { ...own.mons, 2: other }, nextId: 3 } }), needs = Growth.expAt("tyranitar", 68) - Growth.expAt("tyranitar", 67) - 100;
  assert.match(summaryOf(f), /寶可夢資訊 .*No\.248 .*班基拉斯 Lv 67 [♂♀] 狀態 正常 .*蛋群\/怪獸 屬性\/ 岩石 惡 揚沙 出場時，會把天氣變為沙暴。 +個性溫順。 野外捕捉，當時 Lv 6。 2026\/12\/24/);
  f.click("hm-mon-sheet-next");
  const stats = Growth.statsOf(own.mons[own.team[0]]);
  assert.match(summaryOf(f), new RegExp(`寶可夢能力 .*沒有 255 / 255 HP ${stats[0]} 攻擊 ${stats[1]} 防禦↓ ${stats[2]} 特攻 ${stats[4]} 特防↑ ${stats[5]} 速度 ${stats[3]} 目前經驗值 ${own.mons[own.team[0]].exp} 距離升級 ${needs}`));
  f.click("hm-mon-t-2");
  assert.match(summaryOf(f), /寶可夢能力 .*百變怪 Lv 9 +狀態 .*吃剩的東西/, "no gender, and what it holds");
  f.click("hm-mon-a-take");
  assert.equal(f.state.own.mons[2].item, null);
  f.click("hm-mon-sheet-prev");
  assert.match(summaryOf(f), /從蛋孵化/);
  f.click("hm-mon-sheet-prev");
  assert.match(summaryOf(f), /對戰招式/, "round to the last page");
});

test("the page of the moves describes the one pointed at, and is where a new one is decided", () => {
  const f = fixture({ own: tyranitar() }), move = (key) => MOVES.indexOf(key);
  f.click("hm-mon-sheet-moves");
  assert.match(summaryOf(f), /威力 命中 60 100 .*惡 咬住 PP 25 岩石 岩崩 PP 10 地面 地震 PP 10 惡 咬碎 PP 15/);
  f.hover("hm-mon-move-1");
  assert.match(summaryOf(f), /威力 命中 75 90 /);
  const g = fixture({ own: tyranitar({ learn: [move("swords_dance")] }) });
  assert.match(summaryOf(g), /對戰招式 .*威力 命中 — 必中 .*劍舞 PP 30.*想學 劍舞/, "shown at once, with the new one described");
  assert.ok(!g.can("hm-mon-move-new"));
  g.click("hm-mon-a-mv-2");
  const mon = g.state.own.mons[g.state.own.team[0]];
  assert.deepEqual([[...mon.moves], [...mon.learn]], [["bite", "rock_slide", "swords_dance", "crunch"].map(move), []]);
});

test("the summary marks a shiny one, Pokérus and the last level, and an egg has one page", () => {
  const f = fixture({ own: tyranitar({ shiny: true, level: 100, exp: Growth.expAt("tyranitar", 100), pokerus: { until: NOON + 1 } }) });
  assert.match(summaryOf(f), /班基拉斯 ★ Lv 100 .*寶可病毒/);
  f.click("hm-mon-sheet-skills");
  assert.match(summaryOf(f), /距離升級 已滿級/);
  assert.equal(f.find("hm-mon-exp").props.w, 0);
  f.state.now = NOON + 2;
  assert.match(summaryOf(f), /病毒痊癒/);
  const egg = fixture({ own: tyranitar({ egg: 4 }) });
  assert.match(summaryOf(egg), /寶可夢資訊 .*再完成 4 個任務就會孵化/);
  assert.ok(!egg.can("hm-mon-sheet-next") && !egg.find("hm-mon-chart"));
});

test("the summary is drawn over the game's pages, and in plain colours by art baked before them", () => {
  const f = fixture({ own: tyranitar() }), pictures = () => f.ids("art/summary/");
  assert.deepEqual(pictures(), []);
  f.X.art.summary = { pages: { info: "summary/info.png", skills: "summary/skills.png", moves: "summary/moves.png" }, types: { rock: "summary/type-rock.png", dark: "summary/type-dark.png", ground: "summary/type-ground.png" } };
  assert.deepEqual(pictures(), ["info", "type-rock", "type-dark"].map((name) => `art/summary/${name}.png`));
  f.click("hm-mon-sheet-skills");
  assert.deepEqual(pictures(), ["art/summary/skills.png"]);
});

test("the hexagon has a grade at every corner, and its shape reaches a corner with an IV of 31", () => {
  const f = fixture({ own: tyranitar() }), grade = (stat) => textOf(f.find(`hm-mon-grade-${stat}`));
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(grade), ["HP 最棒 個體 31 · 努力 79", "攻擊 了不起 個體 30 · 努力 126", "防禦↓ 非常好 個體 26 · 努力 100",
    "速度 相當好 個體 16 · 努力 92", "特攻 一般般 個體 1 · 努力 51", "特防↑ 也許不行 個體 0 · 努力 62"]);
  assert.deepEqual([29, 25, 15].map(Growth.ivGrade), ["非常好", "相當好", "一般般"]);
  // The hexagon itself comes first, the IVs last; from the top clockwise, Special Defense is the fifth.
  const shapes = f.find("hm-mon-chart").kids.map((kid) => kid.props.points).filter((points) => points?.length === 6), [whole, ivs] = [shapes[0], shapes.at(-1)];
  assert.deepEqual(ivs[0], whole[0]);
  const middle = [0, 1].map((axis) => (whole[0][axis] + whole[3][axis]) / 2);
  assert.ok(ivs[4].every((value, axis) => Math.abs(value - middle[axis]) < 1e-9), "0 is the middle");
  assert.ok(whole[1][0] > middle[0] && whole[1][1] < middle[1], "Attack is at the upper right");
});

test("Master Balls show beside each foe while you have one, and milestones are collected in the Pokédex", () => {
  const own = fixture().state.own, caught = Object.fromEntries(Dex.POKEDEX.slice(0, 50).map((species) => [species, 1]));
  const foe = { id: "9", species: "mewtwo", level: 5, shiny: false, ball: "poke", at: 0 };
  const f = fixture({ own: { ...own, wild: [foe], prizes: [10, 25], dex: { seen: caught, caught } } });
  f.click("hm-mon-tab-wild");
  assert.ok(!f.can("hm-mon-master-9"));
  f.click("hm-mon-tab-dex");
  assert.match(f.text(), /達成里程碑：抓到 50 種。獎勵：大師球 ×1/);
  f.click("hm-mon-prize");
  assert.match(f.text(), /得到 大師球 ×1.*下一個里程碑：抓到 100 種，還差 50 種/);
  assert.ok(!f.can("hm-mon-prize"));
  f.click("hm-mon-tab-items");
  assert.match(f.text(), /大師球 × 1/);
  assert.ok(!f.find("emerald/items/master_ball.png"), "no picture before the art has one");
  Object.assign(f.X, { dir: "emerald" }).art.items = { master_ball: "items/master_ball.png" };
  assert.ok(f.find("emerald/items/master_ball.png"));
  assert.ok(!f.can("hm-mon-use-master_ball") && f.can("hm-mon-use-exp_share"));
  f.click("hm-mon-tab-wild");
  f.click("hm-mon-master-9");
  assert.match(f.text(), /抓到了/);
  assert.ok(f.state.own.dex.caught.mewtwo && !f.state.own.items.master_ball);
});

/** Run the timers of a playing view, `ms` apart, until none is left. */
const play = (f, ms, seen = () => {}) => {
  for (let i = 0; f.state.timers.length && i < 999; i++) { f.state.now += ms; f.state.timers.splice(0).forEach((fn) => fn({ notify() {}, timer: { after: (_ms, next) => f.state.timers.push(next) } })); seen(); }
};
const strong = (level) => {
  const own = withBox([]), lead = Growth.makeMon({ id: "1", species: "swampert", level, how: "starter", at: 0 }, lcg(4));
  return { ...own, mons: { 1: lead } };
};

/** Challenge a leader and start once they have spoken. */
const challenge = (f, key) => { f.click(`hm-mon-challenge-${key}`); f.click("hm-mon-meet-start"); };

/** Take turns with the first thing that can be done until the battle is over. */
const battleOn = (f, seen, ms = 100) => {
  for (let i = 0; i < 200; i++) {
    play(f, ms, seen);
    const [next] = [...f.ids("hm-mon-fight-move-"), ...f.ids("hm-mon-fight-fight"), ...f.ids("hm-mon-fight-to-")].filter((id) => f.can(id));
    if (!next) return;
    f.click(next);
  }
  assert.fail("the battle never ends");
};

test("a Gym battle is played turn by turn, saved once decided, shown the way the game does, and can be skipped", () => {
  const f = fixture({ own: strong(60), animate: true });
  f.click("hm-mon-tab-gym");
  assert.match(f.text(), /徽章 0 \/ 8.*杜娟 卡那茲市 · 第 1 枚徽章.*要先打贏 杜娟.*米可利 彩悠市 · 冠軍/);
  assert.ok(f.can("hm-mon-challenge-roxanne") && !f.find("hm-mon-challenge-brawly"));
  const keys = League.LEAGUE.map(({ key }) => key), files = (dir, some) => Object.fromEntries(some.map((key) => [key, `${dir}/${key}.png`]));
  Object.assign(f.X, { dir: "emerald" }).art.badges = files("badges", keys.slice(0, 8));
  f.X.art.trainers = files("trainers", keys);
  assert.deepEqual([f.ids("emerald/trainers/").length, f.ids("emerald/badges/").length], [13, 8]);
  const shine = (key) => f.find(`emerald/badges/${key}.png`).props.opacity;
  assert.ok(shine("roxanne") < 1, "not won yet");
  challenge(f, "roxanne");
  assert.match(f.text(), /館主 杜娟 要求對戰！/);
  assert.ok(f.find("hm-mon-fight") && !f.find("hm-mon-hp-mine") && !f.find("hm-mon-gym-roxanne"));
  const seen = new Set();
  battleOn(f, () => { if (f.find("hm-mon-fight")) seen.add(f.text()); if (f.find("hm-mon-hp-foe") && f.find("hm-mon-hp-mine")) seen.add("both"); });
  const said = [...seen].join("\n");
  assert.ok(seen.has("both"));
  for (const sound of ["cry_geodude", "cry_swampert", "faint_geodude", "badge"]) assert.ok(f.state.sounds.includes(sound), sound);
  assert.equal(f.state.sounds.filter((sound) => sound === "badge").length, 1);
  assert.ok(f.state.sounds.some((sound) => sound.startsWith("move_")), "a move is heard");
  for (const line of ["派出了 小拳石！", "去吧！巨沼怪！", "巨沼怪 使出了 ", "對手的 小拳石 倒下了！", "打贏了 館主 杜娟！"]) assert.ok(said.includes(line), line);
  assert.match(f.text(), /打贏了 杜娟！得到.*徽章 1 \/ 8.*已取得徽章/);
  assert.ok(shine("roxanne") === 1 && shine("brawly") < 1);
  const saved = f.state.own;
  challenge(f, "brawly");
  f.click("hm-mon-skip");
  assert.match(f.text(), /巨沼怪 要做什麼？.*要求對戰/);
  assert.equal(f.state.own, saved, "nothing is decided yet");
  f.click("hm-mon-fight-fight");
  const [first] = f.ids("hm-mon-fight-move-").filter((id) => f.can(id)), pp = () => /PP (\d+)\/(\d+)/.exec(textOf(f.find("hm-mon-fight-moves"))).slice(1).map(Number);
  f.hover(first);
  const [left, full] = pp();
  f.click(first);
  f.click("hm-mon-skip");
  f.click("hm-mon-fight-fight");
  assert.deepEqual([left, pp()], [full, [full - 1, full]], "still on the move used last");
  battleOn(f);
  assert.match(f.text(), /打贏了 藤樹.*徽章 2 \/ 8/);
  assert.equal(Object.keys(f.state.own.gym.badges).length, 2);
  assert.notEqual(f.state.own, saved);
});

test("the 道館 tab lists the next one to challenge first, then rematches, then the rest", () => {
  const order = (won) => {
    const own = fixture().state.own, f = fixture({ tab: "gym", own: { ...own, gym: { ...own.gym, badges: Object.fromEntries(League.LEAGUE.slice(0, won).map(({ key }) => [key, NOON])) } } });
    return f.ids("hm-mon-gym-").map((id) => id.slice(11)).filter((id) => League.LEAGUE.some(({ key }) => key === id));
  };
  const keys = League.LEAGUE.map(({ key }) => key);
  assert.deepEqual(order(0), keys);
  assert.deepEqual(order(2), [keys[2], ...keys.slice(0, 2), ...keys.slice(3)]);
  assert.deepEqual(order(12), [keys[12], ...keys.slice(8, 12), ...keys.slice(0, 8)], "the Champion, the Elite Four, the Gyms");
  assert.deepEqual(order(13), [...keys.slice(8), ...keys.slice(0, 8)]);
});

test("without animations a battle tells each turn, and a loss says when to come back", () => {
  const f = fixture({ own: strong(5) });
  f.click("hm-mon-tab-gym");
  challenge(f, "roxanne");
  battleOn(f);
  assert.match(f.text(), /挑戰 杜娟 輸了.*完成任一個任務後才能再挑戰/);
  assert.ok(!f.can("hm-mon-challenge-roxanne"));
  const demo = fixture({ demo: true, own: strong(60) });
  demo.click("hm-mon-tab-gym");
  demo.click("hm-mon-challenge-roxanne");
  assert.deepEqual(demo.state.own.gym.badges, {});
  assert.ok(!demo.find("hm-mon-meet"));
});

test("you can switch Pokémon; leaving keeps the battle, and giving up is a loss", () => {
  const own = strong(60), second = Growth.makeMon({ id: "2", species: "gengar", level: 60, how: "wild", at: 0 }, lcg(5));
  const f = fixture({ own: { ...own, team: ["1", "2"], mons: { ...own.mons, 2: { ...second, item: "leftovers" } } } });
  f.click("hm-mon-tab-gym");
  challenge(f, "roxanne");
  f.click("hm-mon-fight-party");
  assert.ok(!f.can("hm-mon-fight-to-0") && f.can("hm-mon-fight-to-1"), "not the one that is out");
  assert.deepEqual(f.view.orders().options.slice(0, 2).map(({ tip }) => /^攜帶：吃剩的東西\n/.test(tip)).join(), "false,true", "what it holds");
  f.click("hm-mon-fight-to-1");
  assert.match(f.text(), /耿鬼 要做什麼？.*巨沼怪，回來吧！ 去吧！耿鬼！ /);
  f.click("hm-mon-tab-team");
  f.click("hm-mon-tab-gym");
  assert.match(f.text(), /耿鬼 要做什麼？/);
  f.view.close();
  f.view.closed = false;
  f.view.init({}, f.X, { notify() {}, focus_handle: () => ({ focus() {} }), timer: { after() {} } });
  assert.match(f.text(), /耿鬼 要做什麼？/, "a new window opens on it");
  f.click("hm-mon-fight-quit");
  assert.match(f.text(), /要認輸嗎？/);
  f.click("hm-mon-fight-no");
  assert.ok(!f.state.own.gym.rest, "asks first");
  f.click("hm-mon-fight-quit");
  f.click("hm-mon-fight-yes");
  assert.ok(f.state.own.gym.rest);
  assert.match(f.text(), /挑戰 杜娟 輸了/);
});

test("status moves show their story with and without animations, and the HP box shows the status", () => {
  const own = strong(60), move = (key) => MOVES.indexOf(key), moves = ["toxic", "swords_dance", "disable"].map(move);
  for (const animate of [true, false]) {
    const f = fixture({ own: { ...own, mons: { 1: { ...own.mons[1], moves } } }, animate }), seen = new Set();
    const go = (key) => { f.click("hm-mon-fight-fight"); f.click(`hm-mon-fight-move-${move(key)}`); if (animate) play(f, 100, () => seen.add(f.text())); else seen.add(f.text()); };
    f.state.random = 0;
    f.click("hm-mon-tab-gym");
    challenge(f, "roxanne");
    play(f, 100);
    f.click("hm-mon-fight-fight");
    f.view.fight.battle.mine.team[0].now.taunt = { turns: 1 };
    assert.ok(!f.can(`hm-mon-fight-move-${move("disable")}`));
    assert.match(f.tip(`hm-mon-fight-move-${move("disable")}`), /中了挑釁，只能用攻擊招式$/);
    f.view.fight.battle.mine.team[0].now = {};
    f.key("escape");
    go("swords_dance");
    go("toxic");
    const said = [...seen].join("\n");
    for (const line of ["巨沼怪 的攻擊大幅提高了！", "對手的 小拳石 中了劇毒！", "對手的 小拳石 受到了毒的傷害！"]) assert.ok(said.includes(line), `${line} ${animate}`);
    assert.equal(textOf(f.find("hm-mon-hp-foe-status")), "劇毒");
    assert.ok(!f.find("hm-mon-hp-mine-status"));
  }
});

test("one that is bound can't be called back, and one that is on a rampage can't do anything else", () => {
  const own = strong(60), [thrash, splash] = ["thrash", "splash"].map((key) => MOVES.indexOf(key)), f = fixture({ own: { ...own, mons: { 1: { ...own.mons[1], moves: [thrash, splash] } } }, animate: false });
  f.state.random = 0;
  f.click("hm-mon-tab-gym");
  challenge(f, "roxanne");
  const { battle } = f.view.fight, me = battle.mine.team[0], can = () => ["hm-mon-fight-party", "hm-mon-fight-items"].map((id) => f.can(id));
  assert.deepEqual(can(), [true, true]);
  me.now.trap = { move: MOVES.indexOf("wrap"), turns: 3 };
  assert.deepEqual(can(), [false, true]);
  f.hover("hm-mon-fight-party");
  assert.match(f.text(), /被緊束困住了，不能替換/);
  f.click("hm-mon-fight-fight");
  f.click(`hm-mon-fight-move-${thrash}`);
  assert.deepEqual(can(), [false, false]);
  f.hover("hm-mon-fight-items");
  assert.match(f.text(), /招式還沒有結束，不能用道具/);
  const before = battle.rounds.length;
  f.click("hm-mon-fight-fight");
  assert.ok(battle.rounds.slice(before).some(({ by, move }) => by === "mine" && move === thrash), "戰鬥 goes on with it, without asking");
});

test("Baton Pass asks whom to, and a move that another one called goes on by itself", () => {
  const own = strong(60), [pass, thrash, splash] = ["baton_pass", "thrash", "splash"].map((key) => MOVES.indexOf(key)), lead = { ...own.mons[1], moves: [pass, splash] };
  const f = fixture({ own: { ...own, team: ["1", "2"], mons: { 1: lead, 2: { ...lead, id: "2" } } }, animate: false });
  f.state.random = 0;
  f.click("hm-mon-tab-gym");
  challenge(f, "roxanne");
  const { battle, battle: { mine } } = f.view.fight;
  mine.team[0].stages[1] = 3;
  f.click("hm-mon-fight-fight");
  f.click(`hm-mon-fight-move-${pass}`);
  assert.match(f.text(), /要接棒給哪隻？/);
  f.key("escape");
  assert.ok(f.find("hm-mon-fight-moves"), "back to the moves");
  assert.equal(mine.out, 0);
  f.click(`hm-mon-fight-move-${pass}`);
  f.click("hm-mon-fight-to-1");
  assert.deepEqual([mine.out, mine.team[1].stages[1]], [1, 3]);
  assert.match(f.text(), /使出了 接棒！/);
  mine.team[1].now.lock = { move: thrash, turns: 2 };
  const before = battle.rounds.length;
  f.click("hm-mon-fight-fight");
  assert.ok(battle.rounds.slice(before).some(({ by, move }) => by === "mine" && move === thrash));
});

test("the 道具 menu in a battle takes the item from the newest save first, and only then uses it", () => {
  const own = { ...strong(20), items: { super_potion: 2, full_heal: 1, rare_candy: 3 } }, f = fixture({ own });
  f.state.random = 0;
  f.click("hm-mon-tab-items");
  assert.ok(!f.can("hm-mon-use-super_potion") && f.can("hm-mon-use-rare_candy"));
  f.click("hm-mon-tab-gym");
  challenge(f, "roxanne");
  f.click("hm-mon-fight-items");
  assert.deepEqual(f.ids("hm-mon-fight-item-"), ["hm-mon-fight-item-super_potion", "hm-mon-fight-item-full_heal"]);
  assert.ok(!f.can("hm-mon-fight-item-super_potion"), "nobody is hurt");
  const me = f.view.fight.battle.mine.team[0];
  me.hp = 5;
  f.click("hm-mon-fight-item-super_potion");
  assert.match(f.text(), /好傷藥要用在哪隻身上/);
  f.click("hm-mon-fight-back");
  f.click("hm-mon-fight-item-super_potion");
  const { saveRoster } = f.globals;
  f.globals.saveRoster = () => { throw new Error("no room"); };
  assert.throws(() => f.click("hm-mon-fight-to-0"), /no room/);
  assert.equal(me.hp, 5, "not saved, not used");
  f.globals.saveRoster = saveRoster;
  f.state.own = { ...f.state.own, log: [...f.state.own.log, { n: 99, text: "meanwhile", at: 0 }] };
  f.click("hm-mon-fight-to-0");
  assert.match(f.text(), /對 巨沼怪 使用了 好傷藥！體力回復了 \d+ 點！ 對手的 /);
  assert.deepEqual([f.state.own.items.super_potion, f.state.own.log.at(-1).text], [1, "meanwhile"]);
  assert.ok(f.can("hm-mon-fight-fight"), "back to what to do");
  f.click("hm-mon-fight-items");
  me.hp = 5;
  f.click("hm-mon-fight-item-super_potion");
  const { super_potion, ...rest } = f.state.own.items, turns = f.view.fight.battle.rounds.length;
  f.find("hm-mon-fight-to-0");
  const node = f.find("hm-mon-fight-to-0");
  f.state.own = { ...f.state.own, items: rest };
  node.props.on_click({}, { notify() {} });
  assert.deepEqual([me.hp, f.view.fight.battle.rounds.length], [5, turns], "gone from the save meanwhile: refused");
  assert.match(f.text(), /好傷藥已經用完了/);
});

test("a battle's menus are Emerald's, by mouse or by keys", () => {
  const own = strong(60), second = Growth.makeMon({ id: "2", species: "gengar", level: 60, how: "wild", at: 0 }, lcg(5));
  const f = fixture({ own: { ...own, team: ["1", "2"], mons: { ...own.mons, 2: second }, items: { super_potion: 1 } } });
  const keys = (...list) => list.forEach((key) => f.key(key));
  f.click("hm-mon-tab-gym");
  challenge(f, "roxanne");
  assert.match(textOf(f.find("hm-mon-fight-actions")), /巨沼怪 要做什麼？ 戰鬥 背包 寶可夢 逃走/);
  keys("enter");
  const [, , ...moves] = own.mons[1].moves, { type } = { type: textOf(f.find("hm-mon-fight-moves")) };
  assert.match(type, /PP \d+\/\d+ 屬性\//);
  keys("right", "down");
  const { hands } = f.view.fight, last = own.mons[1].moves[3];
  assert.equal(hands.moves, moves.length === 2 ? 3 : 1);
  assert.match(textOf(f.find("hm-mon-fight-moves")), new RegExp(`PP ${MOVE_STATS[last][3]}/${MOVE_STATS[last][3]}`), "of the move pointed at");
  f.click("hm-mon-fight-return");
  assert.ok(f.find("hm-mon-fight-actions") && !f.find("hm-mon-fight-return"), "a button goes back too, and there is nothing before this");
  keys("enter", "escape", "right", "enter");
  assert.match(textOf(f.find("hm-mon-fight-bag")), /回復 50 點體力.*好傷藥 ×1.*關閉背包/);
  keys("enter");
  assert.ok(f.find("hm-mon-fight-bag"), "nobody is hurt, so it can't be picked");
  keys("down", "enter", "left", "down", "enter");
  assert.match(textOf(f.find("hm-mon-fight-team")), /要換哪隻上場？/);
  assert.deepEqual(f.ids("hm-mon-fight-to-").filter((id) => /-\d$/.test(id)), ["hm-mon-fight-to-0", "hm-mon-fight-to-1"]);
  keys("enter");
  assert.ok(f.find("hm-mon-fight-team"), "the one out can't come in");
  keys("right", "enter");
  assert.match(f.text(), /去吧！耿鬼！/);
  f.click("hm-mon-fight-party");
  assert.deepEqual(f.ids("hm-mon-fight-to-").filter((id) => /-\d$/.test(id)), ["hm-mon-fight-to-1", "hm-mon-fight-to-0"], "the one out comes first");
});

test("throwing at everyone leaves a legendary alone; it can be tried again until its throws run out", () => {
  const foe = (id, species, extra) => ({ id, species, level: 50, shiny: false, ball: "poke", at: 0, ...extra });
  const f = fixture({ own: { ...withBox([]), wild: [foe("8", "zigzagoon"), foe("9", "mewtwo", { balls: 2 })] } });
  f.state.random = 0.99999;
  f.click("hm-mon-tab-wild");
  f.click("hm-mon-throw-all");
  assert.deepEqual(f.state.own.wild.map(({ id }) => id), ["9"]);
  assert.match(f.text(), /傳說 · 還能丟 2 次/);
  assert.ok(!f.can("hm-mon-throw-all"));
  f.click("hm-mon-throw-9");
  assert.match(f.text(), /掙脫了，還能丟 1 次/);
  f.click("hm-mon-throw-9");
  assert.match(f.text(), /掙脫跑掉了/);
  assert.equal(f.state.own.wild.length, 0);
});

test("the 道館 tab says whom to look for and where, and takes the space there, or whom to beat first, until the story is over", () => {
  const f = fixture(), line = () => { const node = f.find("hm-mon-story"); return node ? textOf(node) : null; };
  f.click("hm-mon-tab-gym");
  assert.equal(line(), "序章：小田卷博士在 101 號道路 等你說話。");
  f.state.town = f.X.towns.find(({ key }) => key === "fortree");
  f.click("hm-mon-story-go");
  assert.deepEqual({ ...f.state.store.get(Scenes.ROADS_KEY) }, { s: "route101" });
  assert.ok(!f.can("hm-mon-story-go") && textOf(f.find("hm-mon-story-go")) === "已經在那裡");
  f.state.own = { ...f.state.own, story: 2 };
  assert.equal(line(), "第 2 章：要先打贏 杜娟，故事才會繼續。");
  assert.ok(!f.find("hm-mon-story-go"), "nowhere to go yet");
  f.state.own = { ...f.state.own, gym: { badges: { roxanne: 1 }, rest: false } };
  f.state.own = before("3-1");
  assert.equal(line(), "第 3 章：水梧桐在 凱那市 等你說話。");
  f.click("hm-mon-story-go");
  assert.deepEqual({ ...f.state.store.get(Scenes.ROADS_KEY) }, { s: "slateport" }, "a town too");
  f.state.own = before("final-1");
  assert.equal(line(), "終章：滿充在 彩悠市 等你說話。");
  assert.ok(!f.find("hm-mon-story-go"), "not before the map is baked");
  f.X.art.locations.ever_grande = {};
  f.click("hm-mon-story-go");
  assert.deepEqual({ ...f.state.store.get(Scenes.ROADS_KEY) }, { s: "ever_grande" });
  f.state.own = { ...f.state.own, story: Story.STORY.length };
  assert.equal(line(), null);
  const demo = fixture({ demo: true });
  demo.click("hm-mon-tab-gym");
  assert.ok(!demo.find("hm-mon-story"));
});

/** The League up to `key` beaten, with a party that wins; a turn at a time, without animations. */
const upTo = (key, more = {}) => {
  const own = strong(100), before = League.LEAGUE.slice(0, League.LEAGUE.findIndex((leader) => leader.key === key));
  const f = fixture({ own: { ...own, gym: { badges: Object.fromEntries(before.map((leader) => [leader.key, 1])), rest: false } }, ...more });
  f.click("hm-mon-tab-gym");
  return f;
};
const win = (f) => { for (const foe of f.view.fight.battle.foe.team) foe.hp = 1; battleOn(f); };
const says = (f, lines) => lines.split("\n").every((line) => f.text().includes(line));

test("each of the 13 speaks before the battle, and once you have won, above the prize", () => {
  for (const { key, name } of League.LEAGUE) {
    const f = upTo(key), { before, after } = Story.LEAGUE_LINES[key], { own } = f.state;
    Object.assign(f.X, { dir: "emerald" }).art.trainers = { [key]: `trainers/${key}.png` };
    f.click(`hm-mon-challenge-${key}`);
    assert.ok(says(f, before) && textOf(f.find("hm-mon-meet")).includes(name), key);
    assert.ok(f.find(`emerald/trainers/${key}.png`), `${key}'s portrait`);
    assert.ok(!f.find("hm-mon-fight") && !f.find(`hm-mon-gym-${key}`), "no battle and no list yet");
    assert.equal(f.state.own, own);
    f.click("hm-mon-meet-start");
    assert.ok(f.find("hm-mon-fight") && !f.find("hm-mon-meet"));
    win(f);
    const over = textOf(f.find("hm-mon-fight-over")), at = [name, ...after.split("\n"), `打贏了 ${name}！得到`].map((line) => over.indexOf(line));
    assert.ok(at.every((n, i) => n >= 0 && (!i || n > at[i - 1])), `${key}: ${over}`);
    assert.ok(f.state.own.gym.badges[key]);
  }
});

test("going back from a leader is no challenge, by mouse, by keys or by another tab", () => {
  let closed = 0;
  const f = upTo("roxanne"), { own } = f.state, meet = () => f.click("hm-mon-challenge-roxanne");
  f.globals.closeOverlay = () => closed++;
  const listed = (how) => { assert.ok(!f.find("hm-mon-meet") && f.can("hm-mon-challenge-roxanne"), how); assert.equal(f.state.own, own, how); };
  meet();
  f.click("hm-mon-meet-back");
  listed("the button");
  for (const keys of [["escape"], ["x"], ["backspace"], ["right", "enter"], ["down", "space"]]) {
    meet();
    keys.forEach((key) => f.key(key));
    listed(keys.join());
  }
  meet();
  f.click("hm-mon-tab-team");
  f.click("hm-mon-tab-gym");
  listed("another tab");
  assert.equal(closed, 0);
  f.key("escape");
  assert.equal(closed, 1, "on the list Esc closes the window, as before");
  meet();
  for (const key of ["right", "left", "enter"]) f.key(key);
  assert.ok(f.find("hm-mon-fight"), "Enter starts");
});

test("a loss says nothing more, and the leader speaks again next time", () => {
  const f = upTo("roxanne"), { before, after } = Story.LEAGUE_LINES.roxanne;
  challenge(f, "roxanne");
  f.click("hm-mon-fight-quit");
  f.click("hm-mon-fight-yes");
  assert.match(f.text(), /挑戰 杜娟 輸了/);
  assert.ok(!after.split("\n").some((line) => f.text().includes(line)));
  f.state.own = { ...f.state.own, gym: { ...f.state.own.gym, rest: false } };
  f.click("hm-mon-challenge-roxanne");
  assert.ok(says(f, before));
});

test("a rematch starts at once and ends without words", () => {
  const f = upTo("wallace"), { own } = f.state, { after } = Story.LEAGUE_LINES.sidney;
  f.click("hm-mon-challenge-sidney");
  assert.ok(f.find("hm-mon-fight") && !f.find("hm-mon-meet"));
  win(f);
  assert.match(textOf(f.find("hm-mon-fight-over")), /^再次打贏了 花月！/);
  assert.ok(!after.split("\n").some((line) => f.text().includes(line)));
  assert.deepEqual(f.state.own.gym, own.gym);
});

/** Just before the story event `id`, with a party that wins. */
const before = (id) => {
  const at = Story.STORY.findIndex((event) => event.id === id), won = League.LEAGUE.findIndex(({ key }) => key === Story.STORY[at].after) + 1;
  return { ...strong(100), story: at, gym: { badges: Object.fromEntries(League.LEAGUE.slice(0, won).map(({ key }) => [key, 1])), rest: false } };
};
const TITLES = { "3-2": "滿充", 4: "熔岩隊老大 赤焰松", "8-1": "海洋隊老大 水梧桐", "final-1": "滿充" };

test("the window opened for a story battle starts it at once, and winning it is saved without a Badge or a prize", () => {
  for (const [id, title] of Object.entries(TITLES)) for (const drawn of [true, false]) {
    const { look, name } = Story.STORY.find((event) => event.id === id), own = before(id), f = fixture({ own, story: id, tab: "gym", animate: true });
    if (drawn) Object.assign(f.X, { dir: "emerald" }).art.trainers = { [look]: `trainers/${look}.png` };
    assert.ok(f.find("hm-mon-fight") && !f.find("hm-mon-meet"), "they have spoken already");
    assert.ok(f.text().includes(`${title} 要求對戰！`));
    assert.equal(!!f.find(`emerald/trainers/${look}.png`), drawn);
    play(f, 100);
    f.state.animate = false;
    win(f);
    assert.equal(f.state.own.storyWon, id);
    assert.deepEqual([f.state.own.story, f.state.own.gym, f.state.own.items], [own.story, own.gym, own.items]);
    assert.match(textOf(f.find("hm-mon-fight-over")), new RegExp(`^打贏了 ${name}！隊伍得到了經驗值。.*關掉視窗`));
    assert.equal(f.ids("hm-mon-gym-").filter((key) => !/-\d$/.test(key)).length, 13, "the list is the League's alone");
  }
});

test("giving up a story battle costs nothing and it can be tried again; closing the window is no way out", () => {
  const own = { ...before("4"), gym: { ...before("4").gym, rest: true } }, f = fixture({ own, story: "4", tab: "gym" });
  f.click("hm-mon-fight-fight");
  const { battle } = f.view.fight;
  battle.foe.team[0].hp = 1;
  for (const props of [{ story: "4", tab: "gym" }, {}]) { // from the story again, and from anywhere else
    f.view.close();
    f.open(props);
    assert.ok(f.find("hm-mon-fight"), "still on");
    assert.equal(f.view.fight.battle.foe.team[0].hp, 1);
  }
  if (f.can("hm-mon-fight-return")) f.click("hm-mon-fight-return");
  f.click("hm-mon-fight-quit");
  f.click("hm-mon-fight-yes");
  assert.match(textOf(f.find("hm-mon-fight-over")), /輸給了 赤焰松。.*馬上/);
  assert.deepEqual([f.state.own.gym, f.state.own.storyWon, f.state.own.items, f.state.own.mons], [own.gym, own.storyWon, own.items, own.mons]);
  f.view.close();
  f.open({ story: "4", tab: "gym" });
  assert.ok(f.find("hm-mon-fight"), "at once");
  assert.ok(f.view.fight.battle.foe.team[0].hp > 1, "a new battle");
});

test("a Gym battle still going on comes before one of the story, and the window says so", () => {
  const f = fixture({ own: { ...before("4"), team: ["1"] } });
  f.click("hm-mon-tab-gym");
  challenge(f, "flannery");
  f.view.close();
  f.open({ story: "4", tab: "gym" });
  assert.match(f.text(), /先打完和館主 亞莎的對戰，才能和熔岩隊老大 赤焰松對戰/);
  f.click("hm-mon-fight-quit");
  f.click("hm-mon-fight-yes");
  assert.match(f.text(), /挑戰 亞莎 輸了/);
  f.view.close();
  f.open({ story: "4", tab: "gym" });
  assert.ok(f.find("hm-mon-fight") && !f.text().includes("先打完"));
  assert.match(f.text(), /大狼犬/, "Maxie's first");
});

test("a story battle that is won, not reached yet or shown in a demo doesn't start", () => {
  for (const props of [{ own: { ...before("4"), storyWon: "4" } }, { own: { ...before("4"), story: 0 } }, { own: before("4"), demo: true }]) {
    const f = fixture({ ...props, story: "4", tab: "gym" });
    assert.ok(!f.find("hm-mon-fight") && f.find("hm-mon-gym-roxanne"));
  }
});

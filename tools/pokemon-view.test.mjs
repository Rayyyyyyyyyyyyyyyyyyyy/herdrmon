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
import * as Scenes from "../mods/herdrmon/scenes.js";
import * as Dex from "../mods/herdrmon/editions/pokedex.js";
import * as Names from "../mods/herdrmon/editions/names.js";
import { MOVE_STATS } from "../mods/herdrmon/editions/battle-data.js";
import { MOVES } from "../mods/herdrmon/editions/growth-data.js";
import { MOVE_TEXT } from "../mods/herdrmon/editions/move-text.js";
import emerald from "../mods/herdrmon/editions/emerald.js";

const code = ["battle-scene.js", "pokemon.js"].map((file) => readFileSync(new URL(`../mods/herdrmon/${file}`, import.meta.url), "utf8")).join("\n")
  .replace(/^import [\s\S]*?;\n/gm, "").replace("export default class", "globalThis.Pokemon = class").replace(/^export /gm, "");
const NOON = new Date(2026, 11, 24, 12).getTime();
const lcg = (seed = 1) => () => (seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0) >>> 16;

function div() {
  const data = { kids: [], props: {} };
  const node = new Proxy(data, { get(target, key) {
    if (key in target) return target[key];
    if (key === "when") return (ok, fn) => ok ? fn(node) : node;
    if (key === "child" || key === "children") return (...args) => { data.kids.push(...args.flat(Infinity)); return node; };
    return (...args) => { data.props[key] = args.at(-1); return node; };
  } });
  return node;
}
const flatten = (node) => !node?.kids ? [] : [node, ...node.kids.flatMap(flatten)];
const textOf = (node) => typeof node === "string" ? node : (node?.kids ?? []).map(textOf).join(" ");

function fixture({ demo = false, own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: lcg(3) }), animate = false } = {}) {
  const state = { now: NOON, own, animate, random: null, timers: [], store: new Map(), sounds: [], town: emerald.towns[0] };
  const spaces = [{ id: "s", active: true }];
  const X = { ...emerald, art: { towns: {}, locations: Object.fromEntries(emerald.towns.map(({ route }) => [route, {}])), mons: {} } };
  const globals = {
    ...Attacks, ...Films, image: (file) => div().id(file), battleBox: () => [], customSprite: () => div(), renderAttack: () => [], ...Balls, ...Battle, ...League, ...Growth, ...Scenes, ...Roster, ...Dex, ...Names, MOVE_STATS, MOVES, MOVE_TEXT, div, P: {}, ScrollHandle: { new: () => ({ release() {} }) }, checking: () => false, closeOverlay() {}, props: () => ({}),
    focused: () => ({ space: "s" }), spaces: () => spaces, shared: (key) => state.store.get(key), setShared: (key, value) => state.store.set(key, value),
    towns: () => ({ s: state.town }), animPref: () => state.animate, icon: (_X, species, _hop, id) => div().id(id).child(species), front: (_X, species) => div().child(species),
    renderBallFx: () => div(), txt: (value) => div().child(value), uiFont: () => "", uiSz: (n) => n, upper: (v) => v.toUpperCase(),
    roster: () => state.own, saveRoster: (next) => { state.own = next; }, shinyOdds: () => 0,
    music: { loadIndex: async () => null, sfx: (name) => state.sounds.push(name) },
    Date: class extends Date { constructor(...args) { super(...(args.length ? args : [state.now])); } static now() { return state.now; } },
    Math: Object.assign(Object.create(Math), { random: () => state.random ?? 0.5 }),
  };
  runInNewContext(code, globals);
  const view = new globals.Pokemon();
  const cx = { notify() {}, stop_propagation() {}, focus_handle: () => ({ focus() {} }), timer: { after: (ms, fn) => state.timers.push(fn) } };
  view.init({ demo }, X, cx);
  let root;
  const draw = () => { root = view.render(cx); return flatten(root); };
  const find = (id) => draw().find((n) => n.props.id === id);
  return { state, view, X, find, text: () => { draw(); return textOf(root); }, tip: (id) => find(id).props.tooltip,
    ids: (prefix) => draw().map((n) => n.props.id).filter((id) => id?.startsWith(prefix)),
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
  f.click("hm-mon-sort-level");
  assert.match(f.text(), /1 \/ 2/);
  assert.equal(shown("hm-mon-b-")[0], "hm-mon-b-36", "the highest level");
  f.click("hm-mon-types");
  f.click("hm-mon-type-psychic");
  assert.match(f.text(), /屬性：超能力/);
  f.click("hm-mon-tab-daycare");
  assert.deepEqual(shown("hm-mon-cp-"), ["hm-mon-cp-36"]);
  f.click("hm-mon-shiny");
  assert.match(f.text(), /符合 0 隻.*沒有符合條件的寶可夢/);
  f.click("hm-mon-shiny");
  f.click("hm-mon-type-all");
  assert.match(f.text(), /符合 35 隻/, "an egg can't board");
});

test("a move's tooltip has its type, power, accuracy and text, also when one has to go", () => {
  assert.deepEqual(MOVES.filter((key) => !MOVE_TEXT[key]), []);
  const own = fixture().state.own, id = own.team[0], move = (key) => MOVES.indexOf(key);
  const withMoves = (extra) => fixture({ own: { ...own, mons: { [id]: { ...own.mons[id], moves: ["slam", "thunder_wave", "swift", "pound"].map(move), learn: [], ...extra } } } });
  const f = withMoves();
  assert.match(f.tip("hm-mon-move-0"), /^摔打 · 一般\n威力 80 · 命中 75\n將長長的尾巴/);
  assert.match(f.tip("hm-mon-move-1"), /威力 — · 命中 100[\s\S]*麻痺[\s\S]*不會用到這招/);
  assert.match(f.tip("hm-mon-move-2"), /命中 必中/);
  const full = withMoves({ learn: [move("twister")] });
  assert.match(full.tip("hm-mon-learn"), /^龍捲風 · 龍/);
  assert.match(full.tip("hm-mon-a-mv-0"), /^摔打/);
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

test("a Gym battle is saved on the press, plays back the way the game shows it, and can be skipped", () => {
  const f = fixture({ own: strong(60), animate: true });
  f.click("hm-mon-tab-gym");
  assert.match(f.text(), /徽章 0 \/ 8.*杜娟 卡那茲市 · 第 1 枚徽章.*要先打贏 杜娟.*米可利 彩幽市 · 冠軍/);
  assert.ok(f.can("hm-mon-challenge-roxanne") && !f.find("hm-mon-challenge-brawly"));
  f.click("hm-mon-challenge-roxanne");
  assert.ok(f.state.own.gym.badges.roxanne, "saved already");
  assert.match(f.text(), /館主 杜娟 要求對戰！/);
  assert.ok(f.find("hm-mon-fight") && !f.find("hm-mon-hp-mine") && !f.find("hm-mon-gym-roxanne"));
  const seen = new Set();
  play(f, 100, () => { if (f.find("hm-mon-fight")) seen.add(f.text()); if (f.find("hm-mon-hp-foe") && f.find("hm-mon-hp-mine")) seen.add("both"); });
  const said = [...seen].join("\n");
  assert.ok(seen.has("both"));
  for (const sound of ["cry_geodude", "cry_swampert", "faint_geodude", "badge"]) assert.ok(f.state.sounds.includes(sound), sound);
  assert.equal(f.state.sounds.filter((sound) => sound === "badge").length, 1);
  assert.ok(f.state.sounds.some((sound) => sound.startsWith("move_")), "a move is heard");
  for (const line of ["派出了 小拳石！", "去吧！巨沼怪！", "巨沼怪 使出了 ", "對手的 小拳石 倒下了！", "打贏了 館主 杜娟！"]) assert.ok(said.includes(line), line);
  assert.match(f.text(), /打贏了 杜娟！得到.*徽章 1 \/ 8.*已取得徽章/);
  const saved = f.state.own;
  f.click("hm-mon-challenge-brawly");
  f.click("hm-mon-skip");
  assert.match(f.text(), /打贏了 藤樹.*徽章 2 \/ 8/);
  play(f, 500);
  assert.equal(Object.keys(f.state.own.gym.badges).length, 2);
  assert.notEqual(f.state.own, saved);
});

test("without animations a Gym battle shows its result at once, and a loss says when to come back", () => {
  const f = fixture({ own: strong(5) });
  f.click("hm-mon-tab-gym");
  f.click("hm-mon-challenge-roxanne");
  assert.match(f.text(), /挑戰 杜娟 輸了.*完成任一個任務後才能再挑戰/);
  assert.ok(!f.can("hm-mon-challenge-roxanne"));
  const demo = fixture({ demo: true, own: strong(60) });
  demo.click("hm-mon-tab-gym");
  demo.click("hm-mon-challenge-roxanne");
  assert.deepEqual(demo.state.own.gym.badges, {});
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

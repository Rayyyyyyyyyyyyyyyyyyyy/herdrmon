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
    ...Attacks, ...Films, image: (file) => div().id(file), battleBox: () => [], customSprite: () => div(), renderAttack: () => [], ...Balls, ...Battle, ...League, ...Story, ...Growth, ...Scenes, ...Roster, ...Dex, ...Names, MOVE_STATS, MOVES, MOVE_TEXT, div, P: {}, ScrollHandle: { new: () => ({ release() {} }) }, checking: () => false, closeOverlay() {}, props: () => ({}),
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
  return { state, view, X, globals, find, text: () => { draw(); return textOf(root); }, tip: (id) => find(id).props.tooltip,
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
  assert.match(f.text(), /已選 2 隻.*✓ 拉魯拉絲/);
  f.click("hm-mon-free-picks");
  assert.equal(Object.keys(f.state.own.mons).length, 34, "asks first");
  assert.match(f.text(), /確定野放 2 隻.*要野放的：拉魯拉絲 Lv 60、超音蝠 Lv 2|確定野放 2 隻.*要野放的：超音蝠 Lv 2、拉魯拉絲 Lv 60/);
  f.click("hm-mon-free-picks");
  assert.ok(!f.state.own.mons[34] && !f.state.own.mons[2] && f.state.own.mons[33]);
  assert.equal(f.state.own.items.exp_share, 1, "what it held comes back");
  assert.match(f.text(), /野放了 2 隻寶可夢.*已選 0 隻/);
  f.click("hm-mon-type-all");
  f.click("hm-mon-b-33");
  f.click("hm-mon-tab-team");
  f.click("hm-mon-tab-bag");
  assert.doesNotMatch(f.text(), /已選/, "another tab ends it");
});

test("a move's tooltip has its type, power, accuracy and text, also when one has to go", () => {
  assert.deepEqual(MOVES.filter((key) => !MOVE_TEXT[key]), []);
  const own = fixture().state.own, id = own.team[0], move = (key) => MOVES.indexOf(key);
  const withMoves = (extra) => fixture({ own: { ...own, mons: { [id]: { ...own.mons[id], moves: ["slam", "disable", "swift", "swords_dance"].map(move), learn: [], ...extra } } } });
  const f = withMoves();
  assert.match(f.tip("hm-mon-move-0"), /^摔打 · 一般\n威力 80 · 命中 75 · PP 20\n將長長的尾巴/);
  assert.match(f.tip("hm-mon-move-1"), /威力 — · 命中 55 · PP 20\n/);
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

/** Take turns with the first thing that can be done until the battle is over. */
const battleOn = (f, seen, ms = 100) => {
  for (let i = 0; i < 200; i++) {
    play(f, ms, seen);
    const [next] = [...f.ids("hm-mon-fight-move-"), ...f.ids("hm-mon-fight-struggle"), ...f.ids("hm-mon-fight-to-")].filter((id) => f.can(id));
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
  f.click("hm-mon-challenge-roxanne");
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
  const saved = f.state.own;
  f.click("hm-mon-challenge-brawly");
  f.click("hm-mon-skip");
  assert.match(f.text(), /要求對戰.*巨沼怪 要做什麼？/);
  assert.equal(f.state.own, saved, "nothing is decided yet");
  const [first] = f.ids("hm-mon-fight-move-").filter((id) => f.can(id)), pp = () => /PP (\d+)\/(\d+)/.exec(textOf(f.find(first))).slice(1).map(Number);
  const [left, full] = pp();
  f.click(first);
  f.click("hm-mon-skip");
  assert.deepEqual([left, pp()], [full, [full - 1, full]]);
  battleOn(f);
  assert.match(f.text(), /打贏了 藤樹.*徽章 2 \/ 8/);
  assert.equal(Object.keys(f.state.own.gym.badges).length, 2);
  assert.notEqual(f.state.own, saved);
});

test("without animations a battle tells each turn, and a loss says when to come back", () => {
  const f = fixture({ own: strong(5) });
  f.click("hm-mon-tab-gym");
  f.click("hm-mon-challenge-roxanne");
  battleOn(f);
  assert.match(f.text(), /挑戰 杜娟 輸了.*完成任一個任務後才能再挑戰/);
  assert.ok(!f.can("hm-mon-challenge-roxanne"));
  const demo = fixture({ demo: true, own: strong(60) });
  demo.click("hm-mon-tab-gym");
  demo.click("hm-mon-challenge-roxanne");
  assert.deepEqual(demo.state.own.gym.badges, {});
});

test("you can switch Pokémon; leaving keeps the battle, and giving up is a loss", () => {
  const own = strong(60), second = Growth.makeMon({ id: "2", species: "gengar", level: 60, how: "wild", at: 0 }, lcg(5));
  const f = fixture({ own: { ...own, team: ["1", "2"], mons: { ...own.mons, 2: second } } });
  f.click("hm-mon-tab-gym");
  f.click("hm-mon-challenge-roxanne");
  f.click("hm-mon-fight-party");
  assert.ok(!f.can("hm-mon-fight-to-0") && f.can("hm-mon-fight-to-1"), "not the one that is out");
  f.click("hm-mon-fight-to-1");
  assert.match(f.text(), /巨沼怪，回來吧！ 去吧！耿鬼！ .*耿鬼 要做什麼？/);
  f.click("hm-mon-tab-team");
  f.click("hm-mon-tab-gym");
  assert.match(f.text(), /耿鬼 要做什麼？/);
  f.view.close();
  f.view.closed = false;
  f.view.init({}, f.X, { notify() {}, focus_handle: () => ({ focus() {} }), timer: { after() {} } });
  assert.match(f.text(), /耿鬼 要做什麼？/, "a new window opens on it");
  f.click("hm-mon-fight-quit");
  assert.ok(!f.state.own.gym.rest, "asks first");
  f.click("hm-mon-fight-quit");
  assert.ok(f.state.own.gym.rest);
  assert.match(f.text(), /挑戰 杜娟 輸了/);
});

test("status moves show their story with and without animations, and the HP box shows the status", () => {
  const own = strong(60), move = (key) => MOVES.indexOf(key), moves = ["toxic", "swords_dance", "disable"].map(move);
  for (const animate of [true, false]) {
    const f = fixture({ own: { ...own, mons: { 1: { ...own.mons[1], moves } } }, animate }), seen = new Set();
    const go = (key) => { f.click(`hm-mon-fight-move-${move(key)}`); if (animate) play(f, 100, () => seen.add(f.text())); else seen.add(f.text()); };
    f.state.random = 0;
    f.click("hm-mon-tab-gym");
    f.click("hm-mon-challenge-roxanne");
    play(f, 100);
    f.view.fight.battle.mine.team[0].now.taunt = { turns: 1 };
    assert.ok(!f.can(`hm-mon-fight-move-${move("disable")}`));
    assert.match(f.tip(`hm-mon-fight-move-${move("disable")}`), /中了挑釁，只能用攻擊招式$/);
    f.view.fight.battle.mine.team[0].now = {};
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
  f.click("hm-mon-challenge-roxanne");
  const me = f.view.fight.battle.mine.team[0], can = () => ["hm-mon-fight-party", "hm-mon-fight-items", `hm-mon-fight-move-${splash}`].map((id) => f.can(id));
  assert.deepEqual(can(), [true, true, true]);
  me.now.trap = { move: MOVES.indexOf("wrap"), turns: 3 };
  assert.deepEqual([can(), f.tip("hm-mon-fight-party")], [[false, true, true], "被緊束困住了，不能替換"]);
  f.click(`hm-mon-fight-move-${thrash}`);
  assert.deepEqual([can(), f.tip("hm-mon-fight-items")], [[false, false, false], "招式還沒有結束，不能用道具"]);
});

test("Baton Pass asks whom to, and a move that another one called goes on by itself", () => {
  const own = strong(60), [pass, thrash, splash] = ["baton_pass", "thrash", "splash"].map((key) => MOVES.indexOf(key)), lead = { ...own.mons[1], moves: [pass, splash] };
  const f = fixture({ own: { ...own, team: ["1", "2"], mons: { 1: lead, 2: { ...lead, id: "2" } } }, animate: false });
  f.state.random = 0;
  f.click("hm-mon-tab-gym");
  f.click("hm-mon-challenge-roxanne");
  const { mine } = f.view.fight.battle;
  mine.team[0].stages[1] = 3;
  f.click(`hm-mon-fight-move-${pass}`);
  assert.match(f.text(), /要接棒給哪隻？/);
  f.click("hm-mon-fight-back");
  assert.equal(mine.out, 0);
  f.click(`hm-mon-fight-move-${pass}`);
  f.click("hm-mon-fight-to-1");
  assert.deepEqual([mine.out, mine.team[1].stages[1]], [1, 3]);
  assert.match(f.text(), /使出了 接棒！/);
  mine.team[1].now.lock = { move: thrash, turns: 2 };
  assert.deepEqual(f.ids("hm-mon-fight-move-"), [`hm-mon-fight-move-${thrash}`]);
});

test("the 道具 menu in a battle takes the item from the newest save first, and only then uses it", () => {
  const own = { ...strong(20), items: { super_potion: 2, full_heal: 1, rare_candy: 3 } }, f = fixture({ own });
  f.state.random = 0;
  f.click("hm-mon-tab-items");
  assert.ok(!f.can("hm-mon-use-super_potion") && f.can("hm-mon-use-rare_candy"));
  f.click("hm-mon-tab-gym");
  f.click("hm-mon-challenge-roxanne");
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
  assert.ok(f.can(f.ids("hm-mon-fight-move-")[0]), "back to the moves");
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

test("the 道館 tab says whom to look for on the road, or whom to beat first, until the story is over", () => {
  const f = fixture(), line = () => { const node = f.find("hm-mon-story"); return node ? textOf(node) : null; };
  f.click("hm-mon-tab-gym");
  assert.equal(line(), "序章：小田卷博士在路上等你說話。");
  f.state.own = { ...f.state.own, story: 2 };
  assert.equal(line(), "第 2 章：要先打贏 杜娟，故事才會繼續。");
  f.state.own = { ...f.state.own, gym: { badges: { roxanne: 1 }, rest: false } };
  assert.equal(line(), "第 2 章：大吾在路上等你說話。");
  f.state.own = { ...f.state.own, story: Story.STORY.length };
  assert.equal(line(), null);
  const demo = fixture({ demo: true });
  demo.click("hm-mon-tab-gym");
  assert.ok(!demo.find("hm-mon-story"));
});

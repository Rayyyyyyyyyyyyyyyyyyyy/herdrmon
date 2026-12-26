import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { playedBattle } from "../mods/herdrmon/battle.js";
import * as Balls from "../mods/herdrmon/balls.js";
import * as Field from "../mods/herdrmon/field.js";
import * as Ix from "../mods/herdrmon/interactions.js";
import * as Scenes from "../mods/herdrmon/scenes.js";
import * as Stage from "../mods/herdrmon/scene-choreography.js";
import * as Evo from "../mods/herdrmon/evolution.js";
import * as Dialogue from "../mods/herdrmon/dialogue.js";
import * as Pasture from "../mods/herdrmon/sanctuary-model.js";
import * as PcModel from "../mods/herdrmon/pc-model.js";
import * as Roster from "../mods/herdrmon/roster.js";
import * as Growth from "../mods/herdrmon/growth.js";
import * as League from "../mods/herdrmon/league.js";
import * as Story from "../mods/herdrmon/story.js";
import { ROAD_RATE, ROAD_WILD } from "../mods/herdrmon/editions/battle-data.js";
import emerald from "../mods/herdrmon/editions/emerald.js";
import { FILM_MS } from "../mods/herdrmon/move-films.js";
import { createOverlayTracker } from "../mods/herdrmon/overlay-toggle.js";
import { kidsOf } from "./lib/fake-div.mjs";

const source = (name) => readFileSync(new URL(`../mods/herdrmon/${name}.js`, import.meta.url), "utf8");
const role = (name, globals) => runInNewContext(source(name)
  .replace(/^import [\s\S]*?;\n/gm, "").replace("export default class", "(class").replace(/^export /gm, "") + ")", { ...globals });
const person = (address, extra = {}) => ({ address, kind: "agent", status: "working", species: "treecko",
  name: address, space: "s", subs: [], ball: "great", ...extra });
const send = (from, to, at = 100) => ({ kind: "talk", version: 2, from, to, at });
function map(spec) {
  const map = { town: [0, 0, 12, 12], walk: Array.from({ length: 144 }, (_, i) => [i % 12, Math.floor(i / 12)]),
    w: 12, h: 12, file: "map.png" };
  if (spec) map.scene = Stage.compileSceneGeometry(map, { choreography: true, ...spec });
  return map;
}
const arena = () => map({ kind: "arena", anchors: { entrance: [5, 11] },
  zones: { focused: { rect: [2, 4, 1, 2] }, opposing: { rect: [9, 4, 1, 2] },
    player: { rect: [0, 4, 1, 2] }, neutral: { rect: [6, 4, 1, 2] } } });

// Keep the returned GPUI tree: constructing a node that never reaches the map is
// not evidence of a sprite, clickable hit target, link, ball frame or visible control.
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
function flatten(node) {
  return !node?.kids ? [] : [node, ...node.kids.flatMap(flatten)];
}
const textOf = (node) => typeof node === "string" ? node : (node?.kids ?? []).map(textOf).join("\n");
const noop = () => {};
function fieldFixture({ demo = false, check = false } = {}) {
  const sharedState = new Map(), after = [], every = new Set();
  const state = { now: 100, anim: true, cast: [], focus: "a", edges: [], ready: true, windows: [], songs: [] };
  const X = { dir: ".", trainers: ["lass", "camper"], towns: [{ key: "town" }], locations: [{ key: "arena", name: "Arena", interior: true },
    { key: "gym", name: "Gym", interior: true }], frameN: () => 1,
  art: { towns: { town: map() }, locations: { arena: arena(), gym: map({ kind: "gym",
    anchors: { entrance: [6, 11], leader: [6, 4], player: [5, 7], partner: [6, 7] } }) },
  mons: { treecko: { iconWhite: "white.png" } }, walkers: {}, effects: { exclamation: { fw: 8 } },
  balls: Object.fromEntries(Object.keys(Balls.BALL_WEIGHTS).map((ball) => [ball, `${ball}.png`])),
  ballFrame: { w: 16, h: 16, closed: 0, half: 1, open: 2 } } };
  const cx = { notify: noop, stop_propagation: noop, spawn: noop, focus_handle: () => ({ focus: () => { state.keyboard = "dialogue"; } }),
    timer: { after: (ms, fn) => { after.push({ ms, fn }); return { cancel: noop }; },
      every: (ms, fn) => { const task = { ms, fn, cancel: () => every.delete(task) }; every.add(task); return task; } } };
  // Windows as the app has them: closing one tells the tracker, as main.js does.
  const openOverlay = (spec) => { state.windows.push({ id: `w${after.length}-${state.windows.length}`, ...spec }); return state.windows.at(-1).id; };
  const closeOverlay = (id) => { const at = state.windows.findIndex((w) => w.id === id), [{ props }] = state.windows.splice(at, 1); tracker.unregister(props.role, id); };
  const tracker = createOverlayTracker({ now: () => state.now, openOverlay, closeOverlay });
  let walkSet = new Set();
  const spots = (people) => ({ out: Object.fromEntries(people.map((p, i) => [p.address, {
    x: p.x ?? 2 + i * 3, y: p.y ?? 7, trainerSpot: { x: 2 + i * 3, y: 8 },
    subSpots: p.subs.map((_, j) => ({ x: 2 + j * 2, y: 5 })) }])), walkSet, entityTiles: new Set(), reservedTiles: new Set() });
  const globals = {
    sfx: () => {}, tune: (_edition, num) => state.songs.push(num), openOverlay, closeOverlay, registerOverlay: tracker.register, armOverlayToggle: tracker.arm, isOverlayOpen: tracker.isOpen,
    ROAD_RATE, ...Balls, ...Roster, ...League, ...Story, ...Field, ...Ix, ...Stage, ...Scenes, ...Evo, ...Dialogue, ...Pasture, ...PcModel,
    renderPC: () => ({ info: "", body: null }), pcKey: () => {}, D: 2, P: {}, STATE: { working: {} },
    div, image: (file) => div().child(file), txt: (value) => div().child(value), effect: (_x, _key, id) => div().id(id),
    cell: (_x, file, _w, _h, _n, col, id) => div().id(id).child(`${file}:${col}`),
    icon: (_x, species, _hop, id, _scale, _shiny, face) => div().id(id).child(`${species}:${face}`),
    partnerIcon: (_x, p, _hop, id, _scale, face) => div().id(id).child(`${p.species}:${face}`),
    fieldPartner: (_x, p, _spot, face, { id }) => div().id(id).child(`${p.species}:${face}`),
    walker: (_x, sprite, face, _anim, id) => div().id(id).child(`${sprite}:${face}`), walkerSize: () => ({ w: 32, h: 48 }),
    koStars: () => [], shouldHop: () => false, pick: (list) => list[0], shinySparkle: () => null, swimmerKey: () => null,
    shortSubId: (s) => s.address, isHookSubagent: (s) => s.kind === "hook", subagentSourceLabel: () => "Hook",
    upper: (v) => String(v ?? "").toUpperCase(), clip: (s) => s, uiFont: () => "", uiSz: (n) => n, pxSz: (n) => n,
    frameT: () => 16, textWindow: (_x, _n, content) => div().child(content),
    shared: (k) => sharedState.get(k), setShared: (k, v) => { assert.equal(demo || check, false); sharedState.set(k, v); },
    checking: () => check, animOn: () => state.anim && !state.hidden, animPref: () => state.anim, blockShown: (id) => !state.hidden && !(state.alone && id === "middle"), FILM_MS, readAhead: (_x, files) => files.map((file) => div().id("ahead").child(file)),
    window: () => ({ visible: true }), focused: () => ({ space: state.space ?? "s", terminal: state.focus }), settings: () => ({}),
    props: () => ({}), spaces: () => [{ id: state.space ?? "s", active: true }], terminals: () => [], panes: () => [],
    machines: () => [{ name: "remote", layout: state.ready ? "ready" : "loading" }], setAgentOrder: noop,
    gitStore: { subscribe: noop, snapshot: noop }, subagentsStore: { subscribe: noop, talk: () => state.edges },
    sanctuaryTabShown: () => true, sanctuarySpace: () => null, syncEvolutionWake: noop,
    cast: () => state.cast, placeCast: (...args) => (state.placeCast ?? spots)(...args), placePastures: (people) => [spots(people)], weather: () => ({ kind: state.weather ?? "clear" }),
    demoSpaces: () => ({ all: [] }), towns: () => ({ s: X.towns[0], other: X.towns[0] }), demoTown: () => X.towns[0],
    ROLLS_KEY: "rolls", readRolls: noop, shinyOdds: () => 0, colorway: () => ({ key: "green" }),
    normalizeDemoScene: noop, run: noop, monLabel: (species) => species, foePlate: (label) => div().id("foe-plate").child(label), pickAttack: () => null, turnAt: () => 0, redrawEachTurn: noop, playedBattle, BATTLES_KEY: "herdrmon.battles",
    roster: () => state.roster ?? Roster.readRoster(null), saveRoster: (next) => { state.roster = next; }, wildFoe: () => null,
    Math: Object.assign(Object.create(Math), { random: () => state.random ?? 0.5 }), waterRipple: () => div(), SOOTOPOLIS_DEMO_KEY: "sootopolis", Date: class extends Date { static now() { return state.now; } },
  };
  const kit = source("kit");
  globals.renderBallFx = runInNewContext(kit.slice(kit.indexOf("export function silhouette"), kit.indexOf("/** Render declarative type attack"))
    .replace(/^export /gm, "") + "\nrenderBallFx", globals);
  const make = (name) => {
    const Type = role(name, globals), view = new Type();
    view.init({ demo }, X, cx);
    // Choreography, interaction facing, field lifecycle and the actor renderers are real.
    // No clock-driven traveler, weather, speech reads or side effects from other features.
    for (const fn of ["observe", "syncPlayer", "syncGreetings", "syncDialogue", "syncShellStatus", "syncEvolutionDemo",
      "showRngReport", "syncSootopolisDemo", "observeSky", "evolutionBox", "ensureAnimTicker", "ensureTicker",
      "trainerPosition", "pollSpeech"]) view[fn] = noop;
    view.syncTownsfolkFlies = () => [];
    view.renderSceneEffects = () => [];
    return view;
  };
  let nodes = [];
  return { state, sharedState, cx, make, X, closeOverlay, register: tracker.register, walk(set) { walkSet = set; }, /** Timers that repeat this often go off. */ tick(ms, at) {
    state.now = at;
    const due = [...every].filter((task) => task.ms === ms);
    for (const task of due) task.fn(cx);
    return due.length;
  }, render(view, at = state.now) {
    state.now = at;
    nodes = flatten(view.render(cx));
  }, id: (id) => nodes.find((n) => n.props.id === id), paint: (color) => nodes.some((n) => n.props.bg === color),
  has: (id) => nodes.some((n) => n.props.id === id), scene(view, at) {
    state.now = at;
    const job = after.filter((t) => t.ms === 300).at(-1);
    assert.ok(job, "a scene transition was scheduled");
    job.fn(cx);
    nodes = flatten(view.render(cx));
  } };
}

test("turns keep their partners on the field; background, return and exit animate once at the drawn spot", () => {
  const f = fieldFixture(), world = f.make("world");
  const sub = person("child", { kind: "terminal", subagentId: "child" });
  const hook = person("a:hook", { kind: "hook", subagentId: "hook" });
  const root = person("a", { subs: [sub, hook], labels: { "herdrmon.interaction": "challenge:g" } });
  const peer = person("b", { labels: { "herdrmon.interaction": "challenge:g" } });
  f.state.cast = [root, peer];
  f.render(world);
  assert.ok(f.has("hm-a-p") && f.has("hm-a-s0") && f.has("hm-ix-link-0"));
  f.state.cast = [{ ...root, rawStatus: "blocked", status: "idle" }, peer];
  f.render(world, 101);
  assert.ok(f.has("hm-a-p"), "acknowledging a blocked prompt is not completion");
  f.state.cast = [root, peer];
  f.render(world, 102);
  world.selectedSub = { parent: "a", address: "a:hook" };
  const done = { ...root, status: "idle", subs: [{ ...sub, status: "done" }, { ...hook, status: "blocked", finishedAt: 103 }] };
  f.state.cast = [done, peer];
  f.render(world, 103);
  assert.ok(f.has("hm-a-p") && f.has("hm-a-s0") && f.has("hm-ix-link-0"));
  assert.ok(!f.has("hm-ball-mon:a-sheet") && f.has("hm-ball-sub:a:a:hook-sheet") && !f.has("hm-sub-bubble-hook"));
  f.state.cast = [{ ...done, tabSettled: true, x: 9 }, peer];
  f.render(world, 104);
  assert.ok(f.paint("#F83018") && f.has("hm-ball-mon:a-sheet"));
  assert.equal(world.ballState.fx.get("mon:a").spot.x, 2, "recall is at the previous sprite, not the reallocated tile");
  assert.ok(!f.has("hm-a-p") && !f.has("hm-a-s1") && !f.has("hm-sub-bubble-hook") && !f.has("hm-a-emote"));
  assert.ok(f.has("hm-a-s0") && f.has("hm-b-p") && !f.has("hm-ix-link-0"));
  assert.equal(f.id("hm-ball-mon:a-sheet").kids[0], "great.png:2");
  f.state.cast = [{ ...root, subs: [sub] }, peer];
  f.render(world, 105);
  assert.ok(!f.has("hm-a-p") && f.has("hm-ball-mon:a-sheet") && f.has("hm-a-s0"));
  assert.equal(world.ballState.fx.get("mon:a").kind, "in");
  assert.equal(world.ballState.prev.get("mon:a").gen, 1);
  assert.equal(world.ballState.fx.get("sub:a:a:hook").at, 103, "hook TTL removal does not reset its recall");
  f.render(world, 606);
  assert.ok(f.has("hm-a-p") && !f.has("hm-ball-mon:a-sheet"));
  f.state.cast = [{ ...root, subs: [] }, peer];
  f.render(world, 608);
  assert.ok(f.has("hm-ball-sub:a:child-sheet") && !f.has("hm-a-s0"), "an exited terminal child is recalled");
});

test("World, Gym and Sanctuary keep open partners across task turns and respect explicit backgrounding", () => {
  const f = fieldFixture(), world = f.make("world"), sanctuary = f.make("sanctuary");
  const sub = person("kid", { kind: "terminal", subagentId: "kid" }), root = person("a", { subs: [sub] });
  const idle = person("b", { status: "idle" });
  f.state.anim = false;
  f.state.cast = [root, idle];
  f.render(world);
  f.state.cast = [{ ...root, status: "idle" }, idle];
  f.render(world, 101);
  assert.ok(f.has("hm-a-p") && !f.has("hm-ball-mon:a-sheet") && f.has("hm-a-s0") && f.has("hm-b-p"));
  f.state.anim = true;
  f.render(sanctuary, 102);
  assert.ok(f.has("hm-sanc-a-mon") && !f.has("hm-sanc-ball-mon:a-sheet"));
  assert.ok(f.has("hm-sanc-a-sub-0") && f.has("hm-sanc-b-mon"));
  f.sharedState.set("herdrmon.sanctuaryFilter", "working");
  f.render(sanctuary, 103);
  f.sharedState.delete("herdrmon.sanctuaryFilter");
  f.render(sanctuary, 104);
  assert.ok(f.has("hm-sanc-a-mon") && !f.has("hm-sanc-ball-mon:a-sheet"));
  f.state.cast = [{ ...root, status: "idle", labels: { "herdrmon.scene": "gym" } }, idle];
  const next = f.make("world");
  f.render(next, 200);
  f.scene(next, 500);
  assert.ok(f.has("gym-leader") && f.has("sub-kid") && f.has("focused-partner"));
  f.state.cast = [{ ...f.state.cast[0], status: "working" }, idle];
  f.render(next, 501);
  assert.ok(!f.has("hm-ball-mon:a-sheet") && f.has("focused-partner") && f.has("sub-kid"));
  f.render(next, 1002);
  assert.ok(f.has("focused-partner") && !f.has("hm-ball-mon:a-sheet"));
  f.render(sanctuary, 1002);
  f.state.cast = [{ ...f.state.cast[0], status: "done" }, idle];
  f.render(sanctuary, 1003);
  assert.ok(f.has("hm-sanc-a-mon") && !f.has("hm-sanc-ball-mon:a-sheet"));
  f.state.cast = [{ ...f.state.cast[0], tabSettled: true }, idle];
  f.render(sanctuary, 1004);
  assert.ok(f.paint("#F83018") && f.has("hm-sanc-ball-mon:a-sheet") && !f.has("hm-sanc-a-mon"));
});

test("static demo resolves done without FX, and check never subscribes or writes field history", () => {
  for (const name of ["world", "sanctuary"]) {
    const f = fieldFixture({ demo: true }), view = f.make(name);
    f.state.cast = [person("a", { status: "done", subs: [person("kid", { kind: "hook" })] })];
    f.render(view);
    assert.ok(!f.paint("#F83018") && f.has(name === "world" ? "hm-a-p" : "hm-sanc-a-mon"));
    assert.ok(f.has(name === "world" ? "hm-a-s0" : "hm-sanc-a-sub-0"));
    assert.equal(f.sharedState.size, 0);
    const check = fieldFixture({ check: true }), checkView = check.make(name);
    check.render(checkView);
    assert.equal(check.sharedState.size, 0);
    assert.equal(checkView.ballState.field.size, 0);
  }
});

test("reconnection baselines a backgrounded remote actor; foregrounding advances one generation", () => {
  const f = fieldFixture(), world = f.make("world");
  const remote = person("remote/worker");
  f.state.cast = [remote];
  f.render(world);
  f.state.cast = [{ ...remote, status: "done", tabSettled: true }];
  f.render(world, 101);
  assert.ok(f.has("hm-ball-mon:remote/worker-sheet") && !f.has("hm-remote/worker-p"));
  f.state.ready = false;
  f.state.cast = [];
  f.render(world, 120);
  assert.ok(!f.has("hm-ball-mon:remote/worker-sheet"));
  f.state.ready = true;
  f.state.cast = [{ ...remote, status: "idle", tabSettled: true }];
  f.render(world, 130);
  assert.ok(!f.has("hm-ball-mon:remote/worker-sheet") && !f.has("hm-remote/worker-p"));
  f.state.cast = [remote];
  f.render(world, 200);
  const ball = f.id("hm-ball-mon:remote/worker-sheet").kids[0];
  assert.equal(world.ballState.prev.get("mon:remote/worker").gen, 1);
  f.render(world, 220);
  assert.equal(f.id("hm-ball-mon:remote/worker-sheet").kids[0], ball);
  f.render(world, 705);
  assert.ok(!f.has("hm-ball-mon:remote/worker-sheet") && f.has("hm-remote/worker-p"));
});

test("a stale Sanctuary hook snapshot cannot revive a finished child or replay its completion over a restart", () => {
  const f = fieldFixture(), world = f.make("world"), sanctuary = f.make("sanctuary");
  const child = person("a:job", { kind: "hook", startedAt: 50, updatedAt: 60 });
  const show = (sub) => { f.state.cast = [person("a", { subs: [sub] })]; };
  show(child);
  f.render(world);
  f.render(sanctuary);
  const done = { ...child, status: "done", updatedAt: 101, finishedAt: 101 };
  show(done);
  f.render(world, 101);
  show(child);
  f.render(sanctuary, 102);
  assert.ok(!f.has("hm-sanc-a-sub-0") && !f.has("hm-sanc-ball-sub:a:a:job-flash"));
  const key = "sub:a:a:job";
  assert.equal(sanctuary.ballState.field.get(key).gen, 0);
  show({ ...child, updatedAt: 201 });
  f.render(sanctuary, 201);
  assert.equal(sanctuary.ballState.fx.get(key).kind, "in");
  show(done);
  f.render(world, 202);
  assert.equal(world.ballState.field.get(key).status, "present");
  assert.equal(world.ballState.fx.get(key).kind, "in");
  assert.equal(world.ballState.field.get(key).gen, 1);
});

test("a background hook stays present until it finishes, whatever the tab focus or reporting delay", () => {
  const f = fieldFixture(), w = f.make("world"), s = f.make("sanctuary");
  const hook = person("a:h", { kind: "hook", status: "working", updatedAt: 50 });
  const show = (child) => { f.state.cast = [person("a", { subs: [child] }), person("b")]; };
  const id = "sub:a:a:h";
  show(hook);
  f.render(w);
  f.render(s);
  f.state.focus = "b";
  f.render(w, 105);
  assert.ok(f.has("hm-a-p") && f.has("hm-a-s0") && !w.ballState.fx.size);
  show({ ...hook, background: true, updatedAt: 110 });
  f.render(w, 110);
  assert.ok(f.has("hm-a-s0") && !w.ballState.fx.size, "a background job stays on the field while it works");
  show({ ...hook, background: true, updatedAt: 112, finishedAt: 112, status: "done" });
  f.render(w, 112);
  assert.equal(w.ballState.fx.get(id).kind, "out");
  show(hook);
  f.render(s, 113);
  assert.ok(!f.has("hm-sanc-a-sub-0"), "a stale record does not bring a finished job back");
});

test("a terminal child is visible without a pane from birth; explicitly parking a kept child recalls it", () => {
  const f = fieldFixture(), w = f.make("world");
  const child = person("kid", { kind: "terminal", pane: null, status: "idle" });
  const id = "sub:a:kid";
  const show = (sub) => { f.state.cast = [person("a", { subs: [sub] })]; };
  show(child);
  f.render(w);
  assert.ok(f.has("hm-a-s0"));
  show({ ...child, pane: "p1", status: "done" });
  f.render(w, 101);
  assert.ok(f.has("hm-a-s0") && !w.ballState.fx.size);
  show(child);
  f.render(w, 102);
  assert.equal(w.ballState.fx.get(id).kind, "out");
  f.render(w, 605);
  assert.ok(!f.has("hm-a-s0") && !w.ballState.fx.size);
  show({ ...child, pane: "p2" });
  f.render(w, 606);
  assert.equal(w.ballState.fx.get(id).kind, "in");
  f.render(w, 1110);
  show({ ...child, pane: "p2", exited: true });
  f.render(w, 1111);
  assert.equal(w.ballState.fx.get(id).kind, "out");
  f.state.cast = [person("a")];
  f.render(w, 1112);
  assert.equal(w.ballState.fx.get(id).at, 1111);
});

test("same-column partners visibly stagger toward one another; expiring the newer edge restores normal placement", () => {
  const f = fieldFixture(), world = f.make("world");
  f.state.anim = false;
  f.state.cast = [person("a", { x: 4, y: 3 }), person("b", { x: 4, y: 5 })];
  f.state.edges = [send("a", "b")];
  f.render(world);
  assert.ok(f.id("hm-a-p").props.left < f.id("hm-b-p").props.left);
  assert.deepEqual([f.id("hm-a-pi").kids[0], f.id("hm-b-pi").kids[0]], ["treecko:right", "treecko:left"]);
  f.render(world, 100 + Ix.TALK_TTL_MS);
  assert.equal(f.id("hm-a-p").props.left, f.id("hm-b-p").props.left);
  assert.ok(!f.has("hm-ix-link-0"));
});

test("triangle, skewed and reordered components stage all real links; declared Legends wins", () => {
  const cast = ["a", "b", "c", "d"].map((id) => person(id));
  const stage = (talk, actors = cast) => {
    const resolved = Scenes.resolveScene(actors, { talk, focusedAddress: "a", now: 150 });
    assert.equal(resolved.id, "arena");
    return Stage.planScene({ resolved, map: arena(), focusedPerson: actors[0] });
  };
  for (const edges of [[send("a", "b"), send("b", "c"), send("c", "a", 120)],
    [send("a", "d"), send("a", "c"), send("a", "b")]]) {
    const plan = stage(edges), shuffled = stage([...edges].reverse(), [...cast].reverse());
    const staging = (plan) => plan.actors.map(({ person, anchor, side }) => [person.address, anchor.x, anchor.y, side]);
    assert.deepEqual(staging(plan), staging(shuffled));
    assert.ok(plan.actors.find((p) => p.person.address === "a" && p.side === "focused"));
    assert.equal(plan.actors.length, new Set(edges.flatMap(({ from, to }) => [from, to])).size);
    assert.deepEqual(plan.links.map(({ a, b }) => [a, b]), edges.map(({ from, to }) => [from, to].sort()).sort());
    assert.equal(plan.pages, 1);
    assert.ok(plan.links.some(({ a, b }) =>
      plan.actors.find((p) => p.person.address === a).side === plan.actors.find((p) => p.person.address === b).side));
  }
  const roles = cast.map((p, i) => ({ ...p, labels: i > 2 ? {} : { "herdrmon.interaction": `${["propose", "challenge", "arbitrate"][i]}:g` } }));
  assert.equal(Scenes.resolveScene(roles, { talk: [send("a", "d"), send("c", "d")], focusedAddress: "a", now: 151 }).id, "legends");
});

test("oversized declared fleets preserve roles and put the focused member on the initial page", () => {
  const actors = [..."abcdefg"].map((id) => person(id, { labels: { "herdrmon.interaction": `${id === "a" ? "challenge" : "propose"}:g` } }));
  const focus = actors.at(-1), resolved = Scenes.resolveScene(actors, { focusedAddress: focus.address });
  const seen = new Set();
  for (let page = 0; page < 3; page++) {
    const plan = Stage.planScene({ resolved, map: arena(), focusedPerson: focus, page });
    assert.equal(plan.pages, 3);
    if (!page) assert.ok(plan.actors.some((a) => a.person.address === focus.address));
    for (const actor of plan.actors) {
      seen.add(actor.person.address);
      assert.equal(actor.side, actor.role === "propose" ? "focused" : "opposing");
    }
  }
  assert.equal(seen.size, actors.length);
});

test("Arena pagination works without motion, marks real crossing edges, and expires straight back to the prior map", () => {
  const f = fieldFixture(), world = f.make("world");
  f.state.anim = false;
  f.state.cast = [..."abcdefg"].map((v) => person(v));
  f.state.edges = [..."bcdefg"].map((v) => send("a", v));
  f.render(world);
  f.scene(world, 400);
  const seen = new Set();
  for (let page = 0; page < 2; page++) {
    assert.ok(f.has("hm-arena-pages") && f.has("hm-arena-next") && f.has("hm-arena-prev"));
    for (const p of f.state.cast) if (f.has(`talk-${p.address}`)) seen.add(p.address);
    const text = flatten(f.id("hm-arena-pages")).find((n) => n.props.tooltip);
    assert.ok(text.kids[0].includes(`${page + 1}/2`) && text.props.tooltip.includes("a ↔ "));
    assert.ok(f.has("hm-ix-link-0"), "later pages retain an actual peer, even on a star");
    f.id("hm-arena-next").props.on_click({}, f.cx);
    f.render(world, 401 + page);
  }
  assert.deepEqual([...seen].sort(), [..."abcdefg"]);
  f.render(world, 100 + Ix.TALK_TTL_MS);
  assert.equal(world.sceneResolved.id, "town");
  assert.ok(!f.has("hm-arena-pages") && !f.has("hm-ix-link-0") && f.has("hm-a-p"));
});

test("resting Pokémon stroll one free tile at a time, apart from each other, and come home", () => {
  const field = map(), walkSet = Field.walkSetOf(field), homes = [{ x: 5, y: 5 }, { x: 7, y: 5 }, { x: 5, y: 7 }];
  const blocked = new Set(["4,5"]), addresses = ["a", "b", "c"], seen = new Set();
  let last = null;
  for (let step = 0; step < 600; step++) {
    const now = step * Field.STROLL_STEP_MS;
    const at = homes.map((home, i) => Field.strollAt(addresses[i], home, now, { walkSet, blocked, homes: homes.filter((h) => h !== home) }));
    const keys = at.map(({ x, y }) => `${x},${y}`);
    assert.equal(new Set(keys).size, 3, "never on one tile");
    for (const [i, { x, y, moving, out, until }] of at.entries()) {
      assert.ok(walkSet.has(keys[i]) && !blocked.has(keys[i]) && until > now);
      assert.equal(out, x !== homes[i].x || y !== homes[i].y);
      if (last) assert.equal(Math.abs(x - last[i].x) + Math.abs(y - last[i].y), moving ? 1 : 0, "one step at a time");
      if (out) seen.add(i);
    }
    last = at;
  }
  assert.equal(seen.size, 3);
  assert.equal(Field.strollAt("a", { x: 0, y: 0 }, 0, { walkSet: new Set(["0,0"]) }).until, Infinity, "nowhere to go: no timer");
  assert.deepEqual(Field.nearestWalkable(field, 30, 5), { x: 11, y: 5 });
  assert.deepEqual(Field.nearestWalkable(field, 5.1, 5, new Set(["5,5"])), { x: 6, y: 5 });
});

test("a press on the ground sends the player there; the Pokémon left behind strolls until you return", () => {
  const f = fieldFixture(), world = f.make("world");
  delete world.syncPlayer; // the real traveler
  const walkSet = Field.walkSetOf(map());
  f.walk(walkSet);
  const a = person("a", { status: "idle", focused: true }), press = (x, y) => f.id("hm-map").props.on_mouse_down(
    { local_position: { x: (x + 0.5) * 10, y: (y + 0.5) * 10 }, bounds: { width: 120, height: 120 } }, f.cx);
  f.state.cast = [a];
  f.render(world, 0);
  const home = () => f.id("hm-a-p").props.left;
  const start = home();
  for (let at = 0; at < 20000; at += Field.STROLL_STEP_MS) { f.render(world, at); assert.equal(home(), start, "stays beside you"); }
  press(10, 2);
  f.render(world, 20000);
  assert.equal(world.player.mode, "run");
  let moved = false;
  for (let at = 20100; at < 40000; at += Field.STROLL_STEP_MS) { f.render(world, at); moved ||= home() !== start; }
  assert.deepEqual([world.player.x, world.player.y, world.player.mode], [10, 2, "idle"]);
  assert.ok(moved, "strolls while you are away");
  world.onActorClick(a, f.cx, false);
  f.render(world, 40000);
  f.render(world, 60000);
  assert.deepEqual([world.player.x, world.player.y, home()], [2, 8, start], "a click on it calls you back");
  press(10, 2);
  f.state.cast = [{ ...a, focused: false }, person("b", { status: "idle", focused: true })];
  f.render(world, 60100);
  assert.equal(world.walkTo, null, "switching agents calls the player too");
});

test("a press on water sends the player surfing and one on the shore brings them back; land stays on land", () => {
  const f = fieldFixture(), world = f.make("world"), field = map();
  delete world.syncPlayer;
  // A channel four tiles wide, with a way round it along the bottom row.
  const wet = ([x, y]) => x > 4 && x < 9 && y < 11;
  field.surf = field.walk.filter(wet).map(([x, y]) => [x, y, x === 5 || x === 8 || y === 10 ? 1 : 0]);
  field.walk = field.walk.filter((tile) => !wet(tile));
  f.X.art.towns.town = field;
  f.state.placeCast = Field.placeCast;
  const a = person("a", { status: "idle", focused: true });
  f.state.cast = [a];
  let now = 0;
  // Every tile the player is drawn on until they stop, and how.
  const go = (x, y) => {
    if (x != null) f.id("hm-map").props.on_mouse_down({ local_position: { x: (x + 0.5) * 10, y: (y + 0.5) * 10 }, bounds: { width: 120, height: 120 } }, f.cx);
    const seen = [];
    do {
      f.render(world, now += 20);
      const at = [Math.round(world.player.x), Math.round(world.player.y)], surfing = f.has("hm-player-surf-rider");
      assert.equal(surfing, wet(at), `drawn as the tile underfoot asks: ${at}`);
      seen.push(surfing);
    } while (world.player.mode === "run");
    assert.notEqual(world.player.mode, "fly");
    return { at: [world.player.x, world.player.y], seen };
  };
  const home = go().at;
  go(2, 5);
  const out = go(6, 5);
  assert.deepEqual(out.at, [6, 5]);
  assert.ok(!out.seen[0] && out.seen.at(-1), "walks to the shore, then surfs");
  let stopped = 0;
  f.id("hm-player").props.on_mouse_down({}, { stop_propagation: () => stopped++ });
  assert.equal(stopped, 1, "a press on the surfing player isn't one on the water");
  assert.deepEqual(go(7, 2).at, [7, 2]);
  const ashore = go(10, 5);
  assert.deepEqual([ashore.at, ashore.seen.at(-1)], [[10, 5], false]);
  const round = go(2, 5);
  assert.deepEqual(round.at, [2, 5]);
  assert.ok(!round.seen.includes(true), "goes the long way round on foot");
  go(6, 5);
  world.onActorClick(a, f.cx, false);
  assert.deepEqual(go().at, home, "an agent calls the player back from the water");
});

test("a way is found across the largest maps, land and water together", () => {
  const open = new Set(Array.from({ length: 160 * 120 }, (_, i) => Field.keyOf(i % 160, Math.floor(i / 160))));
  assert.equal(Field.bfsPath(open, 0, 0, 159, 119)?.length, 279);
});

test("walking through grass meets a wild Pokémon: the player stops, a free Pokémon fights, and the result is saved once", () => {
  const f = fieldFixture(), world = f.make("world"), field = map();
  delete world.syncPlayer;
  field.walk = field.walk.map(([x, y]) => [x, y, x === 5 ? 1 : 0]);
  f.X.art.towns.town = field;
  f.X.wild = ["zigzagoon"];
  f.walk(Field.walkSetOf(field));
  f.state.roster = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 });
  const [lead] = f.state.roster.team;
  f.state.roster = { ...f.state.roster, duty: { "a:a": { mon: lead, working: false } } };
  f.state.roster.mons[lead].foughtAt = 1e6; // no battle on a stroll in between
  f.state.cast = [person("a", { status: "idle", focused: true, monId: lead })];
  const press = (x, y) => f.id("hm-map").props.on_mouse_down(
    { local_position: { x: (x + 0.5) * 10, y: (y + 0.5) * 10 }, bounds: { width: 120, height: 120 } }, f.cx);
  f.render(world, 0);
  f.state.random = 0.5; // 32768 % 9 is not 0: nothing jumps out
  press(8, 8);
  assert.equal(world.walkTo.met, null);
  f.render(world, 1);
  f.render(world, 9000);
  assert.equal(f.state.roster.wild.length, 0);
  f.state.random = 0;
  press(2, 8);
  assert.deepEqual([world.walkTo.x, world.walkTo.y], [5, 8], "stops on the grass");
  f.render(world, 9001);
  assert.equal(f.state.roster.wild.length, 0, "not before the player gets there");
  f.render(world, 12000);
  assert.ok(f.has("hm-grass-mon") && f.has("hm-grass-wild") && f.has("foe-plate"));
  assert.ok(!f.has("hm-a-p"), "the one that fights isn't drawn twice");
  assert.match(world.messageAt(12000).text, /zigzagoon.*跳出來了/);
  const [shown] = f.sharedState.get("herdrmon.battles");
  assert.deepEqual([shown.address, shown.mon.species, shown.foe.species], ["a", "treecko", "zigzagoon"], "the battle screen gets the same battle");
  f.render(world, 13000);
  assert.equal(f.state.roster.wild.length, 1, "paid once");
  f.render(world, 15600);
  assert.ok(!f.has("hm-grass-mon") && f.has("hm-a-p"));
  assert.equal(f.sharedState.get("herdrmon.battles").length, 0, "and its end");
  assert.match(world.messageAt(15600).text, /要不要抓/);
});

test("deep sand and cave floor bring wild Pokémon too, as often as the game has it on that road", () => {
  const f = fieldFixture(), world = f.make("world"), field = map(), own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 });
  delete world.syncPlayer;
  field.walk = field.walk.map(([x, y]) => [x, y, 2]);
  f.X.towns = [{ key: "town", route: "route111" }];
  f.X.links = [[["route111", "up"], ["unbaked", "down"]]];
  f.X.locations.push({ key: "route111", name: "ROUTE 111" });
  f.X.art.locations.route111 = field;
  f.walk(Field.walkSetOf(field));
  f.state.roster = own;
  f.state.cast = [person("a", { status: "idle", focused: true })];
  const press = (draw) => {
    f.state.random = draw / 65536;
    world.walkTo = null;
    f.render(world, 0);
    f.id("hm-map").props.on_mouse_down({ local_position: { x: 95, y: 85 }, bounds: { width: 120, height: 120 } }, f.cx);
    return world.walkTo.met?.foe.species ?? null;
  };
  assert.ok(ROAD_WILD.route111.includes(press(0)));
  assert.equal(press(9), null, "enough on a road with a rate of 20, but the desert has 10: 1 step in 18");
  assert.ok(ROAD_WILD.route111.includes(press(18)));
});

test("surfing meets the Pokémon of that water, as often as grass meets its own, and both fight on the water", () => {
  const shore = (surf, waterWild) => {
    const f = fieldFixture(), world = f.make("world"), field = map(), own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 }), [lead] = own.team;
    delete world.syncPlayer;
    const wet = ([x, y]) => surf.some(([sx, sy]) => sx === x && sy === y);
    Object.assign(field, { surf, waterWild, walk: field.walk.filter((tile) => !wet(tile)).map(([x, y]) => [x, y, x === 4 ? 1 : 0]) });
    f.X.art.towns.town = field;
    f.X.wild = ["zigzagoon"];
    f.state.placeCast = Field.placeCast;
    f.state.roster = { ...own, mons: { [lead]: { ...own.mons[lead], foughtAt: 1e6 } }, duty: { "a:a": { mon: lead, working: false } } }; // no battle on a stroll
    f.state.cast = [person("a", { status: "idle", focused: true, monId: lead })];
    let now = 0;
    f.render(world, now);
    // The draw the walk gets each time it asks for one; 8 brings nobody out.
    const press = (x, y, draw = 8) => {
      f.state.random = draw / 65536;
      f.id("hm-map").props.on_mouse_down({ local_position: { x: (x + 0.5) * 10, y: (y + 0.5) * 10 }, bounds: { width: 120, height: 120 } }, f.cx);
      return world.walkTo.met?.foe.species;
    };
    return { f, world, wet, press, arrive: () => { f.render(world, now += 1); f.render(world, now += 4000); return now; } };
  };
  const slots = [["tentacool", 60], ["wingull", 30], ["wingull", 5], ["luvdisc", 4], ["luvdisc", 1]].map(([species, rate]) => ({ species, min: 5, max: 35, rate }));
  const sea = map().walk.filter(([x]) => x > 4), { f, world, wet, press, arrive } = shore(sea, { slots });
  press(1, 6);
  arrive();
  assert.equal(press(9, 6, 0), "zigzagoon", "the grass comes first on the way out");
  press(9, 6);
  arrive();
  assert.ok(f.has("hm-player-surf-rider"));
  assert.equal(press(1, 6, 9), "tentacool", "as often as in the grass");
  const count = {};
  for (let i = 0; i < 100; i++) {
    let n = 0;
    Object.defineProperty(f.state, "random", { configurable: true, get: () => [0, i][n++] / 65536 || 0, set() {} });
    const species = press(1, 6);
    count[species] = (count[species] ?? 0) + 1;
  }
  assert.deepEqual(count, { tentacool: 60, wingull: 35, luvdisc: 5 });
  delete f.state.random;
  assert.equal(press(1, 6, 0), "tentacool");
  const now = arrive(), { fight } = world.walkTo;
  for (const at of [world.walkTo, fight.spots.mon, fight.spots.foe]) assert.ok(wet([at.x, at.y]));
  assert.ok(now < fight.until && f.has("hm-player-surf-rider") && f.has("hm-grass-wild"));
  const { left, top } = Ix.fieldSpriteBox(fight.spots.mon, { tile: 32, scale: 2, presentation: "surf" });
  assert.deepEqual([f.id("hm-grass-mon").props.left, f.id("hm-grass-mon").props.top], [left, top], "yours rides like any other on the water");
  assert.equal(f.state.roster.wild[0].species, "tentacool", "and the foe waits to be caught");

  for (const [why, still] of [["no Pokémon live there", shore(sea)], ["no room for both on the water", shore([[6, 6], [7, 6]], { slots })]]) {
    still.press(9, 6);
    still.arrive();
    assert.equal(still.press(6, 6, 0), undefined, why);
    assert.ok(still.wet([still.world.walkTo.x, still.world.walkTo.y]));
  }
});

test("party members without a session roam the map; opening one calls its Pokémon away and the others stay put", () => {
  const f = fieldFixture(), world = f.make("world"), field = map();
  f.X.art.towns.town = field;
  f.walk(Field.walkSetOf(field));
  const own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 }), [first] = own.team;
  const copy = (id, extra) => ({ ...own.mons[first], id, ...extra });
  f.state.roster = { ...own, team: [first, "90", "91"], mons: { ...own.mons, 90: copy("90"), 91: copy("91", { egg: 3 }) } };
  f.render(world, 0);
  assert.ok(f.has(`hm-roam-${first}`) && f.has("hm-roam-90") && !f.has("hm-roam-91"), "all but the egg, with no session open");
  const home = world.roam.homes.get("90"), seen = new Set();
  for (let at = 0; at < 30000; at += Field.STROLL_STEP_MS) { f.render(world, at); seen.add(f.id("hm-roam-90").props.left + "," + f.id("hm-roam-90").props.top); }
  assert.ok(seen.size > 1, "it walks");
  f.state.roster = { ...f.state.roster, duty: { "a:a": { mon: first, working: false } } };
  f.state.cast = [person("a", { status: "idle", focused: true, monId: first })];
  f.render(world, 30100);
  assert.ok(!f.has(`hm-roam-${first}`) && f.has("hm-roam-90"));
  assert.deepEqual({ ...world.roam.homes.get("90") }, { ...home });
  f.state.anim = false;
  f.render(world, 40000);
  assert.ok(f.has("hm-roam-90"), "still there without animations");
});

test("a roaming Pokémon meets wild ones too, and its battle reaches the battle screen", () => {
  const f = fieldFixture(), world = f.make("world"), field = map();
  f.X.wild = ["zigzagoon"];
  f.X.art.towns.town = field;
  f.walk(Field.walkSetOf(field));
  const own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 }), [id] = own.team, key = `hm-mon:${id}-stroll-wild`;
  f.state.roster = own;
  let begun = null;
  for (let at = 0; at < 60000; at += Field.STROLL_STEP_MS) {
    f.render(world, at);
    if (f.has(key) && begun == null) {
      begun = at;
      const [shown] = f.sharedState.get("herdrmon.battles");
      assert.deepEqual([shown.mon.species, shown.foe.species], ["treecko", "zigzagoon"]);
      assert.ok(f.has(`hm-roam-${id}`) && f.has("foe-plate"));
    } else if (begun != null && at - begun >= 3600) assert.ok(!f.has(key), "over, and not again within two minutes");
  }
  assert.ok(begun != null && f.state.roster.mons[id].exp > own.mons[id].exp);
  assert.equal(f.sharedState.get("herdrmon.battles").length, 0);
});

test("roaming homes keep apart, off taken tiles, and only as many as there is room for", () => {
  const field = { walk: Array.from({ length: 48 }, (_, i) => [i % 12, Math.floor(i / 12)]) }, blocked = new Set(["3,1", "9,2"]);
  const homes = [...Field.roamHomes(field, [], ["1", "2", "3", "4", "5", "6"], blocked).values()];
  assert.equal(homes.length, 6);
  const road = { walk: Array.from({ length: 1600 }, (_, i) => [i % 40, Math.floor(i / 40)]) }, wide = [...Field.roamHomes(road, [{ x: 20, y: 20 }], ["1", "2", "3", "4", "5", "6"], new Set()).values()];
  for (const half of [(t) => t.x < 20, (t) => t.x >= 20, (t) => t.y < 20, (t) => t.y >= 20]) assert.ok(wide.some(half), "all over the map");
  for (const a of homes) {
    assert.ok(!blocked.has(Field.keyOf(a.x, a.y)));
    for (const b of homes) if (a !== b) assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) >= 3);
  }
  assert.equal(Field.roamHomes({ walk: [[0, 0]] }, [], ["1", "2"], new Set()).size, 1);
});

test("the grass and strolls bring the Pokémon of the road you are on", () => {
  const f = fieldFixture(), world = f.make("world"), field = map(), own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 });
  delete world.syncPlayer;
  field.walk = field.walk.map(([x, y]) => [x, y, 1]);
  f.X.wild = ["mewtwo"];
  f.X.towns = [{ key: "town", route: "route118" }];
  f.X.links = [[["route118", "up"], ["unbaked", "down"]]];
  f.X.locations.push({ key: "route118", name: "ROUTE 118" });
  f.X.art.locations.route118 = field;
  f.walk(Field.walkSetOf(field));
  f.state.roster = { ...own, duty: { "a:b": { mon: own.team[0], working: false } } };
  f.state.cast = [person("a", { status: "idle", focused: true }), person("b", { status: "idle", rollKey: "a:b", monId: own.team[0], x: 8, y: 6 })];
  f.state.random = 0;
  f.render(world, 0);
  f.id("hm-map").props.on_mouse_down({ local_position: { x: 95, y: 85 }, bounds: { width: 120, height: 120 } }, f.cx);
  assert.ok(ROAD_WILD.route118.includes(world.walkTo.met.foe.species));
  world.walkTo = null;
  for (let at = 0; at < 60000 && !world.strollFights.size; at += Field.STROLL_STEP_MS) f.render(world, at);
  assert.ok(ROAD_WILD.route118.includes(world.strollFights.get("b").foe.species));
});

test("a strolling Pokémon meets a wild one, fights where it stands, and walks home", () => {
  const f = fieldFixture(), world = f.make("world"), field = map(), step = Field.STROLL_STEP_MS;
  f.X.wild = ["zigzagoon"];
  f.walk(Field.walkSetOf(field));
  const own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 }), id = own.team[0];
  f.state.roster = { ...own, duty: { "a:b": { mon: id, working: false } } };
  const beside = person("a", { status: "idle", focused: true });
  const free = person("b", { status: "idle", rollKey: "a:b", monId: id, x: 8, y: 6 });
  f.state.cast = [beside, free];
  let begun = null, fights = 0;
  for (let at = 0; at < 60000; at += step) {
    f.render(world, at);
    const on = f.has("hm-b-stroll-wild");
    if (on && begun == null) {
      begun = at; fights++;
      const { at: here, spot } = world.strollFights.get("b");
      assert.ok(here.x !== 8 || here.y !== 6, "away from home");
      assert.ok([1, 2].includes(Math.abs(spot.x - here.x) + Math.abs(spot.y - here.y)));
      assert.ok(f.has("hm-b-p") && f.has("foe-plate") && !f.has("hm-a-stroll-wild"));
      assert.match(world.messageAt(at).text, /閒晃時遇到了野生的 zigzagoon/);
    } else if (begun != null && at - begun >= 3600) assert.ok(!on, "over, and not again within two minutes");
  }
  assert.equal(fights, 1);
  assert.ok(f.state.roster.mons[id].exp > own.mons[id].exp);
  assert.equal(f.state.roster.mons[id].foughtAt, begun);
});

test("the Pokémon you stand beside meets a wild one too, where it is", () => {
  const f = fieldFixture(), world = f.make("world");
  f.X.wild = ["zigzagoon"];
  f.walk(Field.walkSetOf(map()));
  const own = newGame(), id = own.team[0];
  f.state.roster = { ...own, duty: { "a:a": { mon: id, working: false } } };
  f.state.cast = [person("a", { status: "idle", focused: true, rollKey: "a:a", monId: id })];
  f.render(world, 0);
  const place = () => [f.id("hm-a-p").props.left, f.id("hm-a-p").props.top], home = place();
  let fights = 0, on = false;
  for (let at = 0; at < 60000; at += Field.STROLL_STEP_MS) {
    f.render(world, at);
    assert.deepEqual(place(), home, "it stays beside you");
    const now = f.has("hm-a-stroll-wild");
    if (now && !on) fights++;
    on = now;
  }
  assert.equal(fights, 1);
  assert.ok(f.state.roster.mons[id].exp > own.mons[id].exp);
});

test("walking off the edge takes the whole space where that way leads, in at its other end, and the same way leads back", () => {
  const f = fieldFixture(), world = f.make("world");
  delete world.syncPlayer;
  f.walk(Field.walkSetOf(map()));
  f.X.towns = [{ key: "town", name: "TOWN", route: "route118" }];
  f.X.locations.push({ key: "route118", name: "ROUTE 118" }, { key: "route111", name: "ROUTE 111" });
  Object.assign(f.X.art.locations, { route118: map(), route111: map() });
  f.X.links = [[["route118", "right"], ["route111", "left", [3, 5]]], [["route111", "up"], ["town", "down"]], [["route118", "left"], ["route103", "right"]]];
  f.sharedState.set(Scenes.ROADS_KEY, { closed: "route118" });
  f.state.cast = [person("a", { status: "idle", focused: true }), person("b", { status: "idle" })];
  const press = (x, y) => f.id("hm-map").props.on_mouse_down({ local_position: { x, y }, bounds: { width: 120, height: 120 } }, f.cx);
  f.render(world, 0);
  assert.equal(world.player.townKey, "route118");
  assert.ok(f.has("hm-exit-0") && !f.has("hm-exit-1"), "no arrow where nothing is, nor to a map without art");
  press(10, 75);
  assert.equal(world.walkTo.exit, null, "nor a way out");
  press(119, 75);
  f.render(world, 1);
  assert.equal(f.sharedState.get(Scenes.ROADS_KEY).s, undefined, "not before the player gets there");
  f.render(world, 9000);
  assert.deepEqual({ ...f.sharedState.get(Scenes.ROADS_KEY) }, { s: "route111" }, "closed spaces are dropped");
  assert.match(world.messageAt(9000).text, /ROUTE 111/);
  f.render(world, 9020);
  assert.deepEqual([world.player.townKey, world.player.mode, world.player.path[0][0]], ["route111", "run", 3], "in at the one tile it leads to");
  assert.ok(f.has("hm-exit-0") && f.has("hm-exit-1") && !f.has("hm-exit-2"));
  assert.ok(f.has("hm-a-p") && f.has("hm-b-p"));
  f.render(world, 20000);
  assert.deepEqual([world.player.townKey, world.player.x, world.player.y], ["route111", 2, 8]);
  const reloaded = f.make("world");
  delete reloaded.syncPlayer;
  f.render(reloaded, 20001);
  assert.equal(reloaded.player.townKey, "route111");

  const cross = (x, y, at) => { press(x, y); f.render(reloaded, at); f.render(reloaded, at + 9000); f.render(reloaded, at + 9020); f.render(reloaded, at + 18000); return reloaded.player.townKey; };
  f.state.roster = newGame();
  assert.equal(cross(75, 5, 30000), "town", "a town can be walked into");
  assert.match(textOf(f.id("hm-map")), /map\.png/);
  assert.ok(!f.has("hm-rival"), "no trainers there");
  assert.equal(cross(75, 119, 60000), "route111");
  assert.equal(cross(35, 55, 90000), "route118", "back by the same tile");
  assert.ok(f.has("hm-rival"), "but one here");

  for (const options of [{ demo: true }, { check: true }]) {
    const quiet = fieldFixture(options), view = quiet.make("world");
    delete view.syncPlayer;
    quiet.X.locations.push({ key: "route118", name: "ROUTE 118" });
    quiet.X.art.locations.route118 = map();
    quiet.X.links = [[["town", "down"], ["route118", "up"]]];
    quiet.state.cast = [person("a", { status: "idle", focused: true })];
    quiet.render(view, 0);
    assert.equal(quiet.has("hm-map"), !!options.demo);
    assert.ok(!quiet.has("hm-exit-0"), "no way out");
  }
});

test("the water's edge leads out too: off it surfing, in on the water, and on to the agent; whoever walks off comes in on land", () => {
  // Land on the left and water on the right, both up to the top and bottom edges.
  const half = () => { const field = map(), wet = ([x]) => x > 6; return { ...field, surf: field.walk.filter(wet).map(([x, y]) => [x, y, x === 7 ? 1 : 0]), walk: field.walk.filter((tile) => !wet(tile)) }; };
  const f = fieldFixture(), world = f.make("world");
  delete world.syncPlayer;
  f.state.placeCast = Field.placeCast;
  f.X.towns = [{ key: "town", name: "TOWN", route: "route102" }];
  f.X.locations.push({ key: "route102", name: "ROUTE 102" });
  f.X.art.towns.town = half();
  f.X.art.locations.route102 = half();
  f.X.links = [[["route102", "down"], ["town", "up"]]];
  f.state.cast = [person("a", { status: "idle", focused: true })];
  let now = 0;
  const leave = (x, y) => {
    f.id("hm-map").props.on_mouse_down({ local_position: { x: (x + 0.5) * 10, y: (y + 0.5) * 10 }, bounds: { width: 120, height: 120 } }, f.cx);
    f.render(world, now += 20);
    f.render(world, now += 9000);
    f.render(world, now += 20);
    const { townKey, path } = world.player, surfing = f.has("hm-player-surf-rider");
    f.render(world, now += 9000);
    assert.ok(!f.has("hm-player-surf-rider") && world.player.mode === "idle" && world.player.x <= 6, "ends ashore, beside the agent");
    return { townKey, wet: path[0][0] > 6, y: path[0][1], surfing };
  };
  f.render(world, now);
  assert.ok(f.has("hm-exit-0") && !f.has("hm-exit-1"), "one arrow for the shore and the water beside it");
  assert.deepEqual(leave(9, 11), { townKey: "town", wet: true, y: 0, surfing: true });
  assert.deepEqual(leave(10, 0), { townKey: "route102", wet: true, y: 11, surfing: true }, "and back the same way");
  assert.deepEqual(leave(3, 11), { townKey: "town", wet: false, y: 0, surfing: false });
});

test("the player surfs to an agent or a press on the far bank, and walks wherever there is a way by land", () => {
  // Water down the middle, all the way or with a crossing in the top row.
  for (const crossing of [false, true]) {
    const f = fieldFixture(), world = f.make("world"), field = map(), wet = ([x, y]) => (x === 5 || x === 6) && !(crossing && y === 0);
    delete world.syncPlayer;
    field.surf = field.walk.filter(wet).map(([x, y]) => [x, y, 1]);
    field.walk = field.walk.filter((tile) => !wet(tile));
    f.X.art.towns.town = field;
    f.state.placeCast = (list) => ({ out: Object.fromEntries(list.map((p) => [p.address, { x: p.address === "a" ? 1 : 10, y: 8, trainerSpot: { x: p.address === "a" ? 2 : 9, y: 8 } }])),
      walkSet: Field.walkSetOf(field), surfSet: Field.surfSetOf(field), entityTiles: new Set(["1,8", "10,8"]), reservedTiles: new Set() });
    const focus = (address) => { f.state.cast = ["a", "b"].map((name) => person(name, { status: "idle", focused: name === address })); f.state.focus = address; };
    const travels = (now, to) => {
      f.render(world, now);
      assert.equal(world.player.mode, "run", "never flies");
      assert.equal(world.player.path.some(wet), !crossing);
      f.render(world, now + 9000);
      assert.deepEqual([world.player.x, world.player.y], to);
    };
    focus("a");
    f.render(world, 0);
    focus("b");
    travels(100, [9, 8]);
    f.id("hm-map").props.on_mouse_down({ local_position: { x: 35, y: 65 }, bounds: { width: 120, height: 120 } }, f.cx);
    travels(20000, [3, 6]);
  }
});

test("no one is put on water that leads out", () => {
  const all = map().walk, edge = ([x]) => x === 11, wet = ([x]) => x > 9;
  const field = { ...map(), walk: all.filter((tile) => !wet(tile)), surf: all.filter(wet).map(([x, y]) => [x, y, x === 10 ? 1 : 0]), waterWild: { slots: [{ species: "marill", min: 5, max: 9, rate: 60 }] } };
  const exits = Field.roadExits(field), shut = new Set(field.surf.filter(edge).map(([x, y]) => `${x},${y}`));
  assert.deepEqual(exits.filter(({ side }) => side === "right").map(({ x, y }) => `${x},${y}`).sort(), [...shut].sort());
  for (let i = 0; i < 40; i++) {
    const cast = ["a", "b", "c"].map((name) => ({ address: `${name}${i}`, kind: "agent", species: "marill", status: "working", subs: [{ species: "marill", status: "working" }] }));
    for (const spot of Object.values(Field.placeCast(cast, field, `s${i}`, { exits }).out)) {
      for (const at of [spot, spot.wildSpot, ...spot.subSpots, ...spot.subWildSpots]) assert.ok(!at || !shut.has(`${at.x},${at.y}`), `${i}`);
    }
  }
});

test("nobody waits or strolls on the one tile that leads out, so that way is always open", () => {
  const field = { ...map(), walk: Array.from({ length: 15 }, (_, i) => [4 + i % 5, 4 + Math.floor(i / 5)]) };
  const own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 }), [first] = own.team;
  for (let i = 0; i < 40; i++) {
    const f = fieldFixture(), world = f.make("world"), ids = [first, `${i}-90`, `${i}-91`];
    delete world.syncPlayer;
    f.state.placeCast = Field.placeCast;
    f.X.towns = [{ key: "town", name: "TOWN", route: "route102" }];
    f.X.locations.push({ key: "route102", name: "ROUTE 102" });
    f.X.art.locations.route102 = field;
    f.X.links = [[["route102", "up", [6, 5]], ["town", "down"]]];
    f.state.roster = { ...own, team: ids, mons: Object.fromEntries(ids.map((id) => [id, { ...own.mons[first], id }])) };
    f.state.cast = [person("a", { status: "idle", focused: true, address: `a${i}` })];
    f.state.focus = `a${i}`;
    for (let at = 0; at < 12000; at += Field.STROLL_STEP_MS) {
      f.render(world, at);
      for (const id of ids) if (f.has(`hm-roam-${id}`)) {
        const { left, top } = f.id(`hm-roam-${id}`).props, box = Ix.fieldSpriteBox({ x: 6, y: 5 }, { tile: 32, scale: 2, presentation: "land" });
        assert.ok(left !== box.left || top !== box.top, `${id} at ${at}`);
      }
    }
    f.id("hm-map").props.on_mouse_down({ local_position: { x: 65, y: 55 }, bounds: { width: 120, height: 120 } }, f.cx);
    assert.deepEqual([...world.walkTo.exit], ["town", "down"], `a${i}`);
  }
});

test("a trainer stands on the road: a press walks you over, the battle is saved once, and they are gone", () => {
  const start = (busy) => {
    const f = fieldFixture(), world = f.make("world"), own = Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 }), id = own.team[0];
    delete world.syncPlayer;
    f.X.towns = [{ key: "town", route: "route118" }];
    f.X.locations.push({ key: "route118", name: "ROUTE 118" });
    f.X.art.locations.route118 = map();
    f.X.trainers = ["brendan", "may", "lass", "camper"];
    f.X.art.locations.route103 = map();
    f.X.locations.push({ key: "route103", name: "ROUTE 103" });
    f.X.links = ["left", "right"].map((side) => [["route118", side], ["route103", side]]);
    f.walk(Field.walkSetOf(map()));
    f.state.roster = { ...own, mons: { [id]: Growth.makeMon({ id, species: "treecko", level: 15, how: "starter", at: 0 }, () => 65535) }, duty: busy ? { "a:b": { mon: id, working: true } } : {} };
    f.state.cast = [person("a", { status: "idle", focused: true, monId: id })];
    f.render(world, 0);
    return { f, world, own: f.state.roster, id };
  };
  const { f, world, own, id } = start(false), { x, y } = world.rivalSpot;
  assert.ok(x > 2 && x < 9, "clear of the ways out");
  f.render(world, 1000);
  assert.deepEqual([world.rivalSpot.x, world.rivalSpot.y], [x, y], "stays put");
  f.id("hm-rival").props.on_click(null, f.cx);
  assert.ok(world.walkTo.y === y && [3, 4].includes(Math.abs(world.walkTo.x - x)), "in line with the trainer, with room between");
  f.render(world, 1001);
  assert.equal(f.state.roster, own, "not before the player gets there");
  f.render(world, 12000);
  const saved = f.state.roster;
  assert.equal(Object.keys(saved.rivals).length, 1);
  assert.ok(f.has("hm-rival") && f.has("hm-grass-mon") && f.has("hm-grass-wild") && !f.has("hm-a-p"));
  const { spots } = world.walkTo.fight, line = [world.player.x, spots.mon.x, spots.foe.x, x];
  assert.ok(line.every((at, i) => !i || Math.sign(at - line[i - 1]) === Math.sign(x - world.player.x)), `you, yours, theirs, them: ${line}`);
  assert.match(world.messageAt(12000).text, /訓練家派出 .* 來挑戰！去吧，treecko！/);
  f.render(world, 13000);
  assert.equal(f.state.roster, saved, "saved once");
  f.render(world, 15600);
  assert.ok(!f.has("hm-rival") && !f.has("hm-grass-mon") && f.has("hm-a-p"));
  assert.match(world.messageAt(15600).text, /打贏了路上的訓練家！得到|輸給了路上的訓練家/);
  f.render(world, League.RIVAL_MS + 1);
  assert.ok(f.has("hm-rival"), "someone else, the next half hour");

  const busy = start(true);
  busy.f.id("hm-rival").props.on_click(null, busy.f.cx);
  busy.f.render(busy.world, 1);
  busy.f.render(busy.world, 12000);
  assert.match(busy.world.messageAt(12000).text, /你的寶可夢都在忙/);
  assert.equal(busy.f.state.roster, busy.own);
  assert.ok(busy.f.has("hm-rival") && !busy.f.has("hm-grass-mon"));

  for (const options of [{ demo: true }, { check: true }]) {
    const quiet = fieldFixture(options), view = quiet.make("world");
    Object.assign(quiet.X, { trainers: ["lass"] });
    quiet.X.art.towns.town = map();
    quiet.state.roster = own;
    quiet.state.cast = [person("a", { status: "idle", focused: true })];
    quiet.render(view, 0);
    assert.ok(!quiet.has("hm-rival"));
  }
});

test("no weather shows inside a cave", () => {
  const shown = (key) => {
    const f = fieldFixture();
    Object.assign(f.X, { links: [[["route", "up"], ["cave", "down"]]], locations: [{ key: "route", name: "R" }, { key: "cave", name: "C", interior: true }] });
    f.X.art.locations = { route: map(), cave: map() };
    f.sharedState.set(Scenes.ROADS_KEY, { s: key });
    f.state.weather = "rain";
    f.state.cast = [person("a", { focused: true })];
    const world = f.make("world");
    world.rain = () => [f.X.rain = {}];
    f.render(world, 0);
    return !!f.X.rain;
  };
  assert.deepEqual([shown("route"), shown("cave")], [true, false]);
});

/** The road where Wallace stands (or `road`), with room, the player beside agent `a`. The film shows picture 0 twice, then 1, 2 and so on. */
const guideRoad = ({ road = Story.GUIDE.where, own = newGame(), ...options } = {}) => {
  const f = fieldFixture(options), places = [...new Set(["route118", Story.GUIDE.where])];
  Object.assign(f.X, { key: "emerald", towns: [{ key: "town", name: "TOWN", route: road }], trainers: ["lass"], links: places.map((key) => [[key, "up"], ["unbaked", "down"]]),
    locations: places.map((key) => ({ key, name: key.toUpperCase() })), soundtrack: { film: emerald.soundtrack.film } });
  f.X.art.locations = Object.fromEntries(places.map((key) => [key, map()]));
  f.X.art.walkers = { [Story.GUIDE.look]: {} };
  f.X.art.rayScene = { dir: "ray-scene", w: 240, h: 112, frames: [0, ...Array.from({ length: 199 }, (_, i) => i)] };
  f.walk(Field.walkSetOf(map()));
  f.state.roster = own;
  f.state.cast = [person("a", { status: "idle", focused: true }), person("b", { status: "idle", space: "other" })];
  const open = (at) => {
    const world = f.make("world");
    delete world.syncPlayer;
    delete world.syncDialogue;
    f.render(world, at);
    return world;
  };
  /** Press whoever stands there, wait until the player has walked over, and click the box through to its last page. Returns what it said. */
  const hear = (world, at) => {
    f.id("hm-rival").props.on_click(null, f.cx);
    f.render(world, at);
    f.render(world, at + 9000);
    const pages = [];
    for (let i = 0; i < 99; i++) {
      pages.push(textOf(f.id("hm-dialogue-box")).replace("▼", ""));
      if (f.has("hm-dialogue-choices")) return pages.join("");
      f.id("hm-dialogue-box").props.on_click(null, f.cx);
      f.render(world, at + 9001 + i);
    }
    return assert.fail("the last page never comes");
  };
  return { ...f, open, hear, who: () => f.id("hm-rival")?.props.tooltip };
};
const newGame = () => Roster.chooseStarter(Roster.readRoster(null), "treecko", { at: 0, rand16: () => 7 });
const plain = (text) => text.replace(/\s/g, ""), WALLACE = "米可利 · 點一下說話";

test("Wallace stands on his map whatever your Badges, and nowhere else; elsewhere there are only trainers", () => {
  const champion = { ...newGame(), gym: { badges: Object.fromEntries(League.LEAGUE.map(({ key }) => [key, 1])), rest: false } };
  const seen = (options) => { const f = guideRoad(options); f.open(0); return f.who(); };
  for (const own of [Roster.readRoster(null), newGame(), champion]) assert.equal(seen({ own }), WALLACE);
  assert.equal(seen({ road: "route118" }), "路上的訓練家 · 點一下對戰");
  for (const options of [{ demo: true }, { check: true }]) assert.equal(seen(options), undefined);
});

test("what Wallace says fits a narrow and a usual view, takes no keyboard, and saves nothing", () => {
  for (const size of [{ width: 280, height: 160 }, { width: 1200, height: 320 }]) {
    const f = guideRoad(), world = f.open(0), own = f.state.roster;
    world.size = size;
    assert.ok(!f.has("hm-dialogue"), "nobody speaks first");
    assert.equal(plain(f.hear(world, 0)), plain(Story.GUIDE.text));
    assert.equal(Math.abs(world.player.x - world.rivalSpot.x) + Math.abs(world.player.y - world.rivalSpot.y), 1, "face to face");
    f.id("hm-map").props.on_mouse_down({ local_position: { x: 5, y: 5 }, bounds: { width: 120, height: 120 } }, f.cx);
    f.render(world, 9800);
    assert.ok(!f.has("hm-dialogue") && !f.has("hm-film"), "a press on the ground closes it, with no cutscene");
    assert.equal(f.state.roster, own);
    assert.equal(f.state.keyboard, undefined);
  }
});

/** The cutscene, started at 10000 by hearing Wallace out. */
const atFilm = (change = () => {}) => {
  const f = guideRoad();
  change(f);
  const world = f.open(0);
  f.hear(world, 0);
  f.state.now = 10000;
  f.id("hm-dialogue-choice-ok").props.on_click(null, f.cx);
  f.render(world, 10000);
  return { ...f, world, playing: () => f.has("hm-film"), picture: () => textOf(f.id("hm-film")), back: () => {
    assert.ok(!f.has("hm-film") && f.has("hm-map") && f.has("hm-player"), "back on the road");
    assert.equal(f.tick(FILM_MS, f.state.now), 0, "nothing goes on in the background");
    assert.equal(f.state.songs.at(-1), undefined, "the music of before");
    assert.equal(f.who(), WALLACE);
  } };
};

test("the cutscene plays over the World, leads back to the road, and can be seen again and again, after a reload too", () => {
  const f = atFilm(), { x, y } = f.world.player;
  assert.ok(f.playing() && !f.has("hm-map") && !f.has("hm-dialogue"));
  assert.equal(f.picture(), "./ray-scene/0.png");
  f.render(f.world, 10000 + 10 * FILM_MS);
  assert.equal(f.picture(), "./ray-scene/9.png");
  const { left, top, w, h } = f.id("hm-film").props;
  assert.ok(Math.abs(w / h - 240 / 112) < 0.01 && h === 320 && top === 0 && left === (1200 - w) / 2, "as large as fits, in the middle");
  assert.equal(f.id("hm-world").props.bg, "#000000");
  f.world.size = { width: 280, height: 400 };
  f.render(f.world);
  assert.ok(f.id("hm-film").props.w === 280 && f.id("hm-film").props.top > 100, "bars above and below in a narrow World");
  assert.equal(f.state.keyboard, undefined, "the terminal keeps the keyboard");
  assert.equal(f.tick(FILM_MS, 10600), 1, "it goes on by itself");
  f.render(f.world, 10000 + 199 * FILM_MS);
  assert.ok(f.playing(), "to its last picture");
  f.render(f.world, 10000 + 200 * FILM_MS);
  f.back();
  assert.deepEqual([f.world.player.x, f.world.player.y], [x, y]);
  for (const [reloaded, at] of [[false, 30000], [true, 50000]]) {
    const world = reloaded ? f.open(at) : f.world;
    f.hear(world, at);
    f.id("hm-dialogue-choice-ok").props.on_click(null, f.cx);
    f.render(world);
    assert.ok(f.playing(), "again");
    f.render(world, f.state.now + 200 * FILM_MS);
    f.back();
  }
});

test("the cutscene has the flood's song, then Rayquaza's as it takes flight, each started once, then the road's again", () => {
  const f = atFilm(), [[, flood], [flight, rayquaza]] = emerald.soundtrack.film;
  f.render(f.world, 10000 + (flight - 1) * FILM_MS);
  assert.deepEqual(f.state.songs, [flood]);
  f.render(f.world, 10000 + flight * FILM_MS);
  f.render(f.world, 10000 + (flight + 1) * FILM_MS);
  assert.deepEqual(f.state.songs, [flood, rayquaza]);
  f.world.close();
  assert.deepEqual(f.state.songs, [flood, rayquaza, undefined], "a World that closes gives the music back too");
});

test("the cutscene reads its pictures a little ahead, not all at once", () => {
  const f = atFilm(), ahead = flatten(f.world.render(f.cx)).filter((n) => n.props.id === "ahead").map(textOf);
  assert.ok(ahead.includes("ray-scene/1.png"));
  assert.ok(ahead.length >= 10 && ahead.length <= 40, `${ahead.length} pictures`);
});

test("the cutscene ends at a click, in another space, with the World hidden, and when an agent starts to wait", () => {
  for (const id of ["hm-world", "hm-film-skip"]) {
    const f = atFilm();
    f.state.now = 10499;
    f.id(id).props.on_click(null, f.cx);
    f.render(f.world);
    assert.ok(f.playing(), "the second press of a double-click on 好 doesn't end it");
    f.state.now = 10500;
    f.id(id).props.on_click(null, f.cx);
    f.render(f.world);
    f.back();
  }
  const moved = atFilm();
  moved.state.space = "other";
  moved.state.focus = "b";
  moved.render(moved.world, 10050);
  assert.ok(!moved.playing());
  moved.state.space = "s";
  moved.state.focus = "a";
  moved.render(moved.world, 10100);
  moved.back();

  const hidden = atFilm();
  hidden.state.hidden = true;
  hidden.tick(FILM_MS, 10050);
  hidden.state.hidden = false;
  hidden.render(hidden.world, 10100);
  hidden.back();

  const blocked = { status: "blocked", rawStatus: "blocked" }, own = person("a", { status: "idle", focused: true });
  const called = atFilm((f) => { f.state.cast = [own, person("b", { ...blocked, space: "other" })]; });
  called.render(called.world, 10050);
  assert.ok(called.playing(), "one that waited all along doesn't end it");
  called.state.cast = [own, person("b", { status: "idle", space: "other" })];
  called.render(called.world, 10100);
  called.state.cast = [own, person("b", { ...blocked, space: "other" })];
  called.render(called.world, 10150);
  called.back();
});

test("there is no cutscene without animations, its pictures or anybody to show it", () => {
  for (const change of [(f) => { f.state.anim = false; }, (f) => { delete f.X.art.rayScene; }]) {
    const f = atFilm(change);
    f.back();
    assert.deepEqual(f.state.songs, []);
  }
  const old = guideRoad();
  delete old.X.art.walkers[Story.GUIDE.look];
  old.open(0);
  assert.notEqual(old.who(), WALLACE);
});

test("Wallace is there however crowded the map, on a tile of their own, and can be walked up to", () => {
  const file = new URL("../mods/herdrmon/art/emerald/manifest.json", import.meta.url), baked = existsSync(file) && JSON.parse(readFileSync(file, "utf8"));
  const islet = { ...map(), walk: map().walk.filter(([x, y]) => x > 3 && x < 9 && y > 4 && y < 7) };
  const key = Story.GUIDE.where, field = baked && (baked.locations[key] ?? baked.towns[key]);
  const places = [[islet, [[[key, "up"], ["unbaked", "down"]]]], ...(field ? [[field, emerald.links]] : [])];
  const own = newGame(), [first] = own.team;
  for (const [field, links] of places) for (let i = 0; i < 100; i++) {
    const f = fieldFixture(), world = f.make("world"), ids = Array.from({ length: 6 }, (_, n) => `${i}-${n}`);
    let placed;
    f.state.placeCast = (...args) => (placed = Field.placeCast(...args));
    Object.assign(f.X, { towns: [{ key: "town", name: "TOWN", route: key }, ...emerald.towns], locations: [...f.X.locations, ...emerald.locations], links });
    Object.assign(f.X.art.locations, baked.locations, { [key]: field });
    Object.assign(f.X.art.towns, baked.towns);
    f.X.art.walkers = { [Story.GUIDE.look]: {} };
    f.state.roster = { ...own, team: ids, mons: Object.fromEntries(ids.map((id) => [id, { ...own.mons[first], id }])) };
    f.state.cast = Array.from({ length: 8 }, (_, n) => person(`a${n}`, { address: `${i}:${n}`, status: n % 3 ? "idle" : "working", species: n % 2 ? "marill" : "treecko", focused: n === i % 8 }));
    f.state.focus = `${i}:${i % 8}`;
    delete world.syncPlayer;
    world.person = () => div(); // only where they stand counts
    f.render(world, 1000);
    const label = `${key}, ${i}`, at = world.rivalSpot;
    assert.ok(f.has("hm-rival") && at?.key.startsWith(`story:${Story.GUIDE.id}:`), label);
    assert.ok(placed.out[f.state.focus], `${label}: the agent you are with`);
    const others = [...Object.values(placed.out).flatMap((spot) => [spot, spot.trainerSpot, spot.battleTrainerSpot, spot.wildSpot, ...spot.subSpots].filter(Boolean)), ...world.roam.homes.values()];
    assert.ok(others.every(({ x, y }) => x !== at.x || y !== at.y), `${label}: nobody else on that tile`);
    const ground = new Set([...Field.walkSetOf(field), ...Field.surfSetOf(field)]), stood = new Set([...placed.entityTiles, ...[...world.roam.homes.values()].map(({ x, y }) => `${x},${y}`)]);
    const beside = Field.besideTiles(Field.walkSetOf(field), at, stood);
    assert.ok(beside.length, `${label}: room to talk`);
    for (const exit of Scenes.exitsOf(f.X, key)) assert.ok(beside.some(({ x, y }) => Field.bfsPath(ground, exit.x, exit.y, x, y)), `${label}: from ${exit.x},${exit.y}`);
  }
});

test("a battle with a trainer needs three tiles in a line, and takes four", () => {
  const row = (n, extra = []) => new Set([...Array.from({ length: n }, (_, x) => `${x},0`), ...extra]);
  const [line] = Field.trainerLines(row(9), { x: 0, y: 0 });
  assert.deepEqual([line.x, line.spots.foe.x, line.spots.mon.x], [4, 1, 3]);
  assert.deepEqual(Field.trainerLines(row(4), { x: 0, y: 0 }).map(({ x, spots }) => [x, spots.foe.x, spots.mon.x]), [[3, 1, 2]]);
  assert.deepEqual(Field.trainerLines(row(3), { x: 0, y: 0 }), []);
  assert.deepEqual(Field.trainerLines(row(9), { x: 0, y: 0 }, new Set(["2,0"])), []);
});

test("someone standing on a road never shuts it: paths two tiles wide have room, one tile wide has none", () => {
  const road = (rows) => ({ town: [0, 0, rows[0].length, rows.length], walk: rows.flatMap((row, y) => [...row].flatMap((c, x) => c === "." ? [[x, y]] : [])) });
  const narrow = road(["#########", "#########", ".........", "#########", "#########"]);
  assert.equal(Field.standingTile(narrow, new Set(), 4, Field.roadExits(narrow)), null);
  const wide = road(["#########", ".........", ".........", "#########"]), walkSet = Field.walkSetOf(wide);
  for (let roll = 0; roll < 40; roll++) {
    const { x, y } = Field.standingTile(wide, new Set(["4,1"]), roll, Field.roadExits(wide));
    assert.ok(x > 2 && x < 6 && `${x},${y}` !== "4,1", "clear of the exits and of others");
    assert.ok(Field.bfsPath(walkSet, 0, 1, 8, 1, new Set([`${x},${y}`])));
    const inside = Field.standingTile(wide, new Set(), roll, [{ x: 4, y: 1 }]);
    assert.ok(Math.abs(inside.x - 4) > 2, "nor beside a way out in the middle of a map");
  }
});

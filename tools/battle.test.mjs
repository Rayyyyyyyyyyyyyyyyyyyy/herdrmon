import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { GROWTH, MOVES } from "../mods/herdrmon/editions/growth-data.js";
import { LEADERS, MOVE_STATS, ROAD_WILD, STORY_PARTIES, TYPE_CHART, WEIGHTS } from "../mods/herdrmon/editions/battle-data.js";
import { monTypes, POKEDEX } from "../mods/herdrmon/editions/pokedex.js";
import emerald from "../mods/herdrmon/editions/emerald.js";
import { ABILITY_NAMES } from "../mods/herdrmon/editions/names.js";
import * as B from "../mods/herdrmon/battle.js";
import * as G from "../mods/herdrmon/growth.js";
import * as L from "../mods/herdrmon/league.js";
import * as R from "../mods/herdrmon/roster.js";
import * as S from "../mods/herdrmon/story.js";
import { FILM_MS, filmMs, filmOf, stepOf } from "../mods/herdrmon/move-films.js";
import { MOVES_BY_TYPE, TURN_MS, pickAttack } from "../mods/herdrmon/attacks.js";
import source from "./editions/emerald.mjs";
import { readFileSync } from "node:fs";
import { lcg, winRate } from "./battle-balance.mjs";

const stats = (move) => MOVE_STATS[MOVES.indexOf(move)];

test("battle data matches Emerald, and saved move indexes still name the same moves", () => {
  assert.equal(MOVE_STATS.length, MOVES.length);
  assert.equal(createHash("sha1").update(MOVES.slice(0, 347).join()).digest("hex"), "2730ca4e8bc75ca8aa8170e7559d5c61c98a917b", "saves hold these indexes: only append");
  assert.deepEqual(stats("flamethrower"), ["fire", 95, 100, 15, "burn_hit", 10, 0, "PRT"]);
  assert.deepEqual(stats("will_o_wisp"), ["fire", 0, 75, 15, "will_o_wisp", 0, 0, "PMRT"]);
  assert.ok(MOVE_STATS.every(([, , , pp, effect, chance, priority]) => pp > 0 && /^[a-z0-9_]+$/.test(effect) && chance >= 0 && chance <= 100 && Math.abs(priority) <= 6));
  assert.deepEqual(["growl", "fissure", "dragon_rage", "dream_eater", "solar_beam", "hyper_beam", "explosion", "fly"].map((move) => stats(move)[1]),
    [0, 0, 0, 0, 60, 75, 125, 35], "no usable damage, then moves worth half");
  assert.deepEqual([stats("tackle")[7], stats("growl")[7], stats("perish_song")[7]], ["CPRKT", "PMRNT", "T"]);
  assert.deepEqual([stats("recover")[7], WEIGHTS.gastly, WEIGHTS.snorlax, Object.keys(WEIGHTS).length], ["S", 1, 4600, 386]);
  const types = new Set(POKEDEX.flatMap(monTypes));
  assert.deepEqual([...types].filter((type) => !TYPE_CHART[type]), []);
  assert.deepEqual([TYPE_CHART.water.fire, TYPE_CHART.electric.ground, TYPE_CHART.fire.water, TYPE_CHART.fire.normal], [2, 0, 0.5, undefined]);
  assert.deepEqual([TYPE_CHART.normal.ghost, TYPE_CHART.fighting.ghost, TYPE_CHART.foresight], [0, 0, undefined], "also after the Foresight separator");
  assert.deepEqual(LEADERS.map(({ key, party }) => [key, party.at(-1).species, party.at(-1).level]), [
    ["roxanne", "nosepass", 15], ["brawly", "makuhita", 19], ["wattson", "manectric", 24], ["flannery", "torkoal", 29], ["norman", "slaking", 31],
    ["winona", "altaria", 33], ["tate_and_liza", "solrock", 42], ["juan", "kingdra", 46], ["sidney", "absol", 49], ["phoebe", "dusclops", 51],
    ["glacia", "walrein", 53], ["drake", "salamence", 55], ["wallace", "milotic", 58]]);
  assert.deepEqual(LEADERS[0].party.map(({ iv }) => iv), [12, 12, 24]);
  for (const { party } of LEADERS) for (const { species, moves } of party) assert.ok(GROWTH[species] && moves.length && moves.every((move) => MOVES[move]), species);
  assert.deepEqual(Object.keys(ROAD_WILD).sort(), ["granite_cave", "granite_cave_steven", "petalburg_woods", ...emerald.locations.map(({ key }) => key).filter((key) => key.startsWith("safari_") || key.startsWith("route") && ![105, 106, 107, 108, 109, 122, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134].includes(+key.slice(5)))].sort(), "every road, the woods, the cave and the Safari Zone; no one lives on the land of a water route");
  assert.deepEqual([ROAD_WILD.route101, ROAD_WILD.route111, ROAD_WILD.route119, ROAD_WILD.petalburg_woods], [["wurmple", "poochyena", "zigzagoon"], ["sandshrew", "trapinch", "baltoy", "cacnea"], ["zigzagoon", "linoone", "oddish", "tropius", "kecleon"], ["poochyena", "wurmple", "shroomish", "silcoon", "cascoon", "taillow", "slakoth"]]);
  assert.deepEqual(ROAD_WILD.route104_north, ROAD_WILD.route104, "two parts of one road");
});

test("the four battles of the story have Emerald's parties, with the last four moves of their level where the game names none", () => {
  const said = (party) => party.map(({ species, level, iv, moves }) => [species, level, iv, moves.map((move) => MOVES[move]).join(" ")]);
  assert.deepEqual(STORY_PARTIES.map(({ key, party }) => [key, said(party)]), [
    ["3-2", [["ralts", 16, 3, "growl confusion double_team teleport"]]],
    ["4", [["mightyena", 24, 18, "sand_attack bite odor_sleuth roar"], ["zubat", 24, 18, "supersonic astonish bite wing_attack"], ["camerupt", 25, 18, "tackle ember magnitude focus_energy"]]],
    ["8-1", [["mightyena", 41, 18, "roar swagger scary_face take_down"], ["crobat", 41, 18, "bite wing_attack confuse_ray air_cutter"], ["sharpedo", 43, 18, "screech slash taunt swagger"]]],
    ["final-1", [["altaria", 44, 18, "aerial_ace safeguard dragon_breath dragon_dance"], ["delcatty", 43, 18, "sing assist charm faint_attack"], ["roselia", 44, 18, "magical_leaf leech_seed giga_drain toxic"],
      ["magneton", 41, 18, "supersonic thunderbolt tri_attack screech"], ["gardevoir", 45, 30, "double_team calm_mind psychic future_sight"]]]]);
});

const mon = (species, level, moves, extra = {}) => ({ species, level, moves: moves.map((move) => MOVES.indexOf(move)), pid: 0, ivs: Array(6).fill(31), evs: Array(6).fill(0), ...extra });

test("damage, types, speed and accuracy follow Gen 3", () => {
  // Lv 100 Charizard, Sp. Atk 317, on Venusaur, Sp. Def 236 and 301 HP: 109 × 1.5 same type × 2 = 326 at the highest roll.
  const charizard = mon("charizard", 100, ["slash", "flamethrower"], { evs: [0, 0, 0, 0, 252, 0] });
  const venusaur = mon("venusaur", 100, ["razor_leaf"]), [spa, spd] = [G.statsOf(charizard)[4], G.statsOf(venusaur)[5]];
  assert.deepEqual([spa, spd], [317, 236]);
  const roll = (n) => () => n, [hit] = B.fight([charizard], [{ ...venusaur, evs: [252, 0, 0, 0, 0, 0] }], roll(0)).rounds;
  assert.deepEqual([hit.by, MOVES[hit.move], hit.damage, hit.effect, hit.hp, hit.maxHp, hit.fainted], ["mine", "flamethrower", Math.floor(326 * 0.85), 2, 364 - 277, 364, false]);
  const quake = mon("groudon", 50, ["earthquake", "scratch"]), bird = mon("pidgeot", 50, ["growl"]);
  const rounds = B.fight([quake], [bird], roll(0)).rounds, ours = rounds.filter(({ by }) => by === "mine"), theirs = rounds.filter(({ by }) => by === "foe");
  assert.equal(rounds[0].by, "foe", "the faster one goes first");
  assert.ok(ours.every(({ move }) => MOVES[move] === "scratch"), "Ground does nothing to a bird");
  assert.ok(theirs.length && theirs.every(({ move, damage }) => move === null && damage > 0), "Struggle, when it knows nothing useful");
  const wild = B.fight([mon("machamp", 50, ["dynamic_punch"])], [mon("snorlax", 50, ["growl"])], lcg(3)).rounds.filter(({ by }) => by === "mine");
  assert.ok(wild.some(({ missed, damage }) => missed && damage === 0) && wild.some(({ missed }) => !missed));
});

test("a fight goes in order to the last one standing, always ends, and changes nobody", () => {
  const mine = [{ ...mon("zubat", 5, ["leech_life"]), egg: 3 }, mon("magikarp", 5, ["splash"]), mon("mewtwo", 70, ["psychic"])], foes = [mon("geodude", 12, ["tackle"]), mon("nosepass", 15, ["rock_throw"])];
  const before = JSON.stringify([mine, foes]), { won, rounds } = B.fight(mine, foes, lcg(1));
  assert.equal(JSON.stringify([mine, foes]), before);
  assert.ok(won && rounds.every(({ by, species }) => by === "foe" || species !== "zubat"), "eggs stay out");
  assert.deepEqual(rounds.filter(({ fainted }) => fainted).map(({ target }) => target), ["magikarp", "geodude", "nosepass"]);
  const hp = {};
  for (const { by, targetSlot, hp: left, maxHp, damage } of rounds) { const key = `${by}${targetSlot}`; assert.equal(left, (hp[key] ?? maxHp) - damage); hp[key] = left; }
  assert.equal(B.fight([mon("magikarp", 5, ["splash"])], [mon("milotic", 60, ["surf"])], lcg(1)).won, false);
  assert.deepEqual(B.fight([], foes, lcg(1)), { won: false, rounds: [] });
  const stall = B.fight([mon("shuckle", 100, ["growl"])], [mon("shuckle", 100, ["growl"], { evs: [255, 0, 255, 0, 0, 0] })], () => 1);
  assert.ok(stall.rounds.length <= 2 * B.TURN_CAP && !stall.won);
});

test("battles nobody steers stay as they were: attacks alone, and the same seed gives the same rounds", () => {
  const { route111, route119, petalburg_woods, route104_north, granite_cave, granite_cave_steven, route123, route114, route115, safari_south, safari_southwest, safari_southeast, safari_north, safari_northwest, safari_northeast, ...then } = ROAD_WILD; // added since the recording
  const rand16 = lcg(1), seen = createHash("sha1"), pool = [...new Set(Object.values(then).flat())];
  for (let i = 0; i < 60; i++) for (const { party } of L.LEAGUE) {
    const mine = party.map(({ level }) => L.grownMon(pool[rand16() % pool.length], Math.min(100, level + i % 9), rand16));
    seen.update(JSON.stringify(B.fight(mine, party, rand16)));
  }
  assert.equal(seen.digest("hex"), "b7341e8fb20c419b818c9cbb5256494761ce74ae", "recorded before status moves and PP");
});

const START = Date.UTC(2026, 11, 24), env = (seed = 1) => ({ at: START, hour: 15, rand16: lcg(seed) });
const own = (level, extra = {}) => { // an old save, without a gym
  const { gym, ...old } = R.chooseStarter(R.readRoster(null), "mudkip", { at: 0, rand16: lcg(3) });
  const lead = G.makeMon({ id: "1", species: level > 35 ? "swampert" : "mudkip", level, how: "starter", at: 0 }, lcg(4));
  return R.readRoster({ ...old, mons: { 1: lead }, ...extra });
};
const badges = (n) => ({ gym: { badges: Object.fromEntries(L.LEAGUE.slice(0, n).map(({ key }) => [key, 1])), rest: false } });
/** A whole challenge, played with the best move and in order. */
const challenge = (roster, key, env) => {
  const battle = L.startChallenge(roster, key);
  if (!battle) return { roster, battle };
  const foes = L.LEAGUE.find((leader) => leader.key === key).party, { won, rounds } = B.fight(roster.team.map((id) => roster.mons[id]), foes, env.rand16);
  return { ...L.settleChallenge(roster, key, { ...battle, won, rounds }, env), battle: { won, rounds } };
};
const task = (roster) => ["working", "done"].reduce((r, status) => R.settle(r, [{ key: "a:1", role: "main", status, fainted: false,
  foe: () => ({ species: "zigzagoon", shiny: false, ball: "poke" }) }], { ...env(), shiny: () => false, reachable: () => true }).roster, roster);

test("leaders come one after another, each badge is won once, and pays EXP and a prize", () => {
  const start = own(60);
  assert.deepEqual([L.leaderBlock(start, "roxanne"), L.leaderBlock(start, "brawly")], [null, "locked"]);
  assert.equal(challenge(start, "brawly", env()).roster, start);
  const { roster, battle } = challenge(start, "roxanne", env());
  assert.ok(battle.won && battle.rounds.length >= 3);
  assert.deepEqual([roster.gym, R.badgeCount(roster), roster.items], [{ badges: { roxanne: START }, rest: false }, 1, L.LEAGUE[0].items]);
  const gained = L.LEAGUE[0].party.reduce((n, { species, level }) => n + Math.floor(Math.floor(GROWTH[species].exp * level / 7) * 1.5), 0);
  assert.equal(roster.mons[1].exp - start.mons[1].exp, gained, "half as much again as in the wild");
  assert.equal(challenge(roster, "roxanne", env()).roster, roster, "once");
  assert.deepEqual([L.leaderBlock(roster, "roxanne"), L.leaderBlock(roster, "brawly"), L.nextLeader(roster).key], ["won", null, "brawly"]);
  assert.deepEqual(R.readRoster(JSON.parse(JSON.stringify(roster))), roster, "state survives a save");
  const strong = { mons: { 1: { ...own(60).mons[1], level: 100, exp: G.expAt("swampert", 100) } } };
  const balls = (n) => { const r = challenge(own(60, { ...badges(n), ...strong }), L.LEAGUE[n].key, env(9)); return r.battle.won && (r.roster.items.master_ball ?? 0); };
  assert.deepEqual([6, 7, 8].map(balls), [0, 1, 0], "the eighth Badge brings a Master Ball");
  let last;
  for (let seed = 1; !last?.battle.won; seed++) last = challenge(own(60, { ...badges(12), ...strong,
    mons: Object.fromEntries([1, 2, 3, 4, 5, 6].map((id) => [id, { ...strong.mons[1], id: String(id) }])), team: ["1", "2", "3", "4", "5", "6"] }), "wallace", env(seed));
  assert.deepEqual([last.roster.items.master_ball, L.nextLeader(last.roster)], [1, undefined], "so does the Champion");
});

test("after a loss the party rests until a task is done", () => {
  const start = own(5), { roster, battle } = challenge(start, "roxanne", env());
  assert.equal(battle.won, false);
  assert.deepEqual([roster.gym, roster.mons, roster.items], [{ badges: {}, rest: true }, start.mons, {}]);
  assert.equal(L.leaderBlock(roster, "roxanne"), "rest");
  assert.equal(challenge(roster, "roxanne", env()).roster, roster);
  assert.equal(L.leaderBlock(task(roster), "roxanne"), null);
});

test("the Elite Four and the Champion battle again without end, for experience only", () => {
  const ids = ["1", "2", "3", "4", "5", "6"], lead = { ...own(60).mons[1], level: 80, exp: G.expAt("swampert", 80) };
  const champion = own(60, { ...badges(13), team: ids, mons: Object.fromEntries(ids.map((id) => [id, { ...lead, id }])) });
  assert.deepEqual(L.LEAGUE.map(({ key }) => L.leaderBlock(champion, key)), [...Array(8).fill("won"), ...Array(5).fill(null)]);
  let mine = champion, wins = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const { roster, battle } = challenge(mine, "sidney", env(seed));
    assert.ok(battle && !roster.gym.rest, "again at once, won or lost");
    assert.deepEqual([roster.gym.badges, roster.items], [champion.gym.badges, champion.items]);
    if (battle.won) { wins++; assert.ok(Object.values(roster.mons).some(({ id, exp }) => exp > mine.mons[id].exp)); }
    mine = roster;
  }
  assert.ok(wins > 0);
  assert.equal(L.leaderBlock(own(60, badges(8)), "phoebe"), "locked", "the first time still goes in order");
});

/** Just before `event`: everyone up to its `after` beaten, everything before it read. */
const upTo = (event, level = 60) => {
  const { id, after } = event, won = L.LEAGUE.findIndex(({ key }) => key === after) + 1;
  return own(level, { ...badges(won), story: S.STORY.findIndex((other) => other.id === id) });
};
test("a story battle is won once, pays experience alone, and leaves the League as it was", () => {
  const events = S.STORY.filter(({ id }) => STORY_PARTIES.some(({ key }) => key === id));
  assert.deepEqual(events.map(({ id, name }) => [id, name]), [["3-2", "滿充"], ["4", "赤焰松"], ["8-1", "水梧桐"], ["final-1", "滿充"]]);
  for (const event of events) {
    const { id, name } = event, party = STORY_PARTIES.find(({ key }) => key === id).party, start = { ...upTo(event), storyWon: "2" };
    const after = (won, from = start) => {
      const battle = L.startChallenge(from, id);
      assert.deepEqual(battle.foe.team.map(({ mon }) => [mon.species, mon.level, mon.moves]), party.map(({ species, level, moves }) => [species, level, moves]));
      const rounds = party.map(({ species }, targetSlot) => ({ by: "mine", slot: 0, target: species, targetSlot, fainted: true }));
      return L.settleChallenge(from, id, { ...battle, won, rounds: won ? rounds : [] }, env()).roster;
    };
    const lost = after(false);
    assert.deepEqual([lost.gym, lost.items, lost.mons, lost.storyWon], [start.gym, start.items, start.mons, "2"], "a loss costs nothing");
    assert.match(lost.log.at(-1).text, new RegExp(`輸給了 ${name}`));
    assert.ok(party.every(({ species }) => lost.dex.seen[species]));
    const won = after(true, lost), paid = party.reduce((n, { species, level }) => n + Math.floor(Math.floor(GROWTH[species].exp * level / 7) * 1.5), 0);
    assert.equal(won.mons[1].exp - start.mons[1].exp, paid, "as much as a trainer on the road");
    assert.deepEqual([won.gym, won.items, won.rivals, won.story, won.storyWon], [start.gym, start.items, start.rivals, start.story, id]);
    assert.deepEqual(R.readRoster(JSON.parse(JSON.stringify(won))), won, "state survives a save");
    assert.equal(L.startChallenge(won, id), null, "not again");
    const rested = { ...start, gym: { ...start.gym, rest: true } };
    assert.equal(after(false, rested).gym.rest, true);
    for (const other of [{ ...start, story: start.story - 1 }, { ...start, story: start.story + 1 }, { ...start, gym: { badges: {}, rest: false } }]) assert.equal(L.startChallenge(other, id), null, "only when the story is there");
    assert.deepEqual([L.nextLeader(won), L.LEAGUE.length, L.isRematch(won, id)], [L.nextLeader(start), 13, false]);
  }
});

test("a fair party has a real fight with Roxanne; levels decide it", () => {
  const [low, fair, high] = [-5, 0, 15].map((by) => winRate(L.LEAGUE[0], by, 600));
  assert.ok(fair >= 0.4 && fair <= 0.95 && low < fair - 0.3 && high > 0.97, `${low} ${fair} ${high}`);
});

test("the trainer on a road follows the clock, brings that road's Pokémon near your level, and is met once", () => {
  const X = { ...emerald, art: { locations: {} } }, start = own(40), where = { spaceId: "s", road: "route110", now: START };
  assert.equal(L.rivalOn(X, R.readRoster(null), where), null, "nobody before a starter");
  assert.equal(L.rivalOn(X, start, { ...where, road: "rustboro_city" }), null, "only on wild roads");
  const rival = L.rivalOn(X, start, where);
  assert.deepEqual(L.rivalOn(X, start, { ...where, now: START + L.RIVAL_MS - 1 }), rival, "the same all half hour");
  assert.notEqual(L.rivalOn(X, start, { ...where, now: START + L.RIVAL_MS }).key, rival.key);
  assert.notEqual(L.rivalOn(X, start, { ...where, spaceId: "t" }).key, rival.key);
  const sizes = new Set(), levels = new Set();
  for (let i = 0; i < 200; i++) {
    const at = START + i * L.RIVAL_MS, party = L.rivalParty(X, start, L.rivalOn(X, start, { ...where, now: at }), at);
    sizes.add(party.length);
    for (const { species, level } of party) { levels.add(level); assert.ok(GROWTH[species] && G.evolutionOf(L.grownMon(species, level, lcg(1)), { by: "level", hour: 12 }) == null); }
  }
  assert.deepEqual([[...sizes].sort(), [...levels].sort((a, b) => a - b)], [[1, 2, 3], [37, 38, 39, 40, 41]]);
  assert.equal(L.grownMon("zigzagoon", 19, lcg(1)).species, "zigzagoon");
  assert.equal(L.grownMon("zigzagoon", 20, lcg(1)).species, "linoone");

  const stale = { ...start, rivals: { old: START - L.RIVAL_MS, fresh: START - 1 } }, results = {};
  for (let i = 0; i < 60 && !(results.true && results.false); i++) {
    const spot = L.rivalOn(X, stale, { ...where, spaceId: `s${i}` }), result = L.battleRival(stale, X, spot, env(i + 1));
    results[result.battle.won] ??= { ...result, spot };
  }
  const { true: win, false: loss } = results;
  assert.deepEqual(Object.keys(win.roster.rivals).sort(), ["fresh", win.spot.key].sort(), "old ones are cleared");
  assert.equal(Object.values(win.roster.items).reduce((a, b) => a + b, 0), 1, "always an item");
  const exp = win.battle.foes.reduce((n, { species, level }) => n + Math.floor(G.battleExp(species, level) * 1.5), 0);
  assert.equal(win.roster.mons[1].exp - stale.mons[1].exp, exp);
  assert.deepEqual([loss.roster.mons, loss.roster.items, loss.roster.gym], [stale.mons, stale.items, stale.gym], "a loss costs nothing");
  assert.equal(L.rivalOn(X, loss.roster, { ...where, spaceId: loss.spot.key.split(":")[0] }), null, "gone either way");
  assert.equal(L.battleRival(win.roster, X, win.spot, env()).roster, win.roster);

  const busy = { ...start, duty: { "a:1": { mon: "1", working: true } } };
  assert.deepEqual([L.battleRival(busy, X, rival, env()).roster === busy, L.battleRival(busy, X, rival, env()).battle], [true, null]);
});

test("one battle screen for each session in a battle, in any space", () => {
  const person = (address, status, extra) => ({ kind: "agent", address, status, ...extra }), foe = { species: "zigzagoon", level: 4 };
  const people = [person("a", "working"), person("b", "idle"), person("c", "working", { space: "other" }), person("d", "working", { evolving: true }),
    person("e", "blocked"), { kind: "shell", address: "s", status: "working" }];
  const ids = (played, now = 5, foeOf = () => foe) => B.liveBattles(people, played, now, foeOf).map(({ id }) => id);
  assert.deepEqual(ids([]), ["a", "c"]);
  assert.deepEqual(ids(null, 5, () => null), [], "no foe drawn yet");
  const stroll = B.playedBattle("b", { foe, until: 10 }), grass = B.playedBattle("a", { mon: { species: "mudkip", level: 9 }, foe, until: 10 });
  assert.deepEqual(ids([grass, stroll]), ["you-a", "b", "a", "c"], "yours in the grass beside the agent's own");
  assert.deepEqual(ids([grass, stroll], 10), ["a", "c"], "over when its time is up");
  assert.deepEqual(ids([B.playedBattle("a", { foe, until: 10 })]), ["a", "c"], "never two for one agent");
  assert.deepEqual(ids([B.playedBattle("gone", { foe, until: 10 })]), ["a", "c"]);
});

test("every move has the game's animation for both sides, whole, and it fits its turn", () => {
  const { pics, backs, looks, films } = source.battle.films(), room = TURN_MS - 3 * FILM_MS;
  assert.deepEqual(MOVES.filter((move) => !films[move]), []);
  for (const [move, by] of Object.entries(films)) for (const byFoe of [false, true]) {
    const film = { by, pics: looks, backs }, ms = filmMs(film, byFoe, room);
    assert.ok(ms > 200 && ms <= room, `${move}: ${ms}`);
    assert.equal(stepOf(film, byFoe, ms, room), null, "over");
    for (let at = 0; at < ms; at += FILM_MS) {
      const { mine, foe, sprites, dark, back, wave } = stepOf(film, byFoe, at, room);
      assert.ok([mine, foe].every((m) => Object.values(m).every(Number.isFinite) && m.w >= 0 && m.alpha >= 0 && m.alpha <= 1), move);
      assert.ok(Math.abs(dark) <= 1 && back !== undefined && (!wave || wave.file && wave.to > wave.from), move);
      for (const { pic, x, y, scale, alpha } of sprites) assert.ok((pic[0] < 2 || pics[pic[0]]?.[0]) && [x, y].every(Number.isFinite) && scale >= 0 && alpha >= 0 && alpha <= 1, move);
    }
  }
  const shown = pickAttack("treecko", false, "a", [MOVES.indexOf("splash")], 0);
  assert.ok(shown.key === "splash" && shown.layers.length, "on the map too, with an effect of its type");
  assert.ok(Object.values(MOVES_BY_TYPE).flat().every(({ layers }) => layers.length));
});

test("a film is read once, and a move without one says so", async () => {
  let reads = 0;
  const X = { art: { films: "battle/films" }, read: async (file) => { reads++; return file.endsWith("/ember.json") ? '{"by":[[],[]]}' : null; } };
  assert.equal(await new Promise((done) => { assert.equal(filmOf(X, "ember", () => done(filmOf(X, "ember").by.length)), false); filmOf(X, "ember"); }), 2);
  assert.equal(await new Promise((done) => { filmOf(X, "missing", () => done(filmOf(X, "missing"))); }), null);
  assert.equal(reads, 2);
  assert.equal(filmOf({ art: {} }, "tackle"), null, "art baked before there were films");
});

/** Play a battle to its end with `pick(battle)` for each turn: [{ out, rounds, won }], the start included. */
const playOut = (battle, pick, rand16) => {
  const turns = [{ out: null, rounds: B.opening(battle), won: null }];
  while (turns.at(-1).won == null) { const out = B.onField(battle), rounds = B.takeTurn(battle, pick(battle), rand16); turns.push({ out, rounds, won: B.wonBattle(battle) }); }
  return turns;
};

test("a Gym battle plays in the game's order, and its HP and result are the battle's", () => {
  const battle = B.openBattle([mon("swampert", 14, ["water_gun"])], L.LEAGUE[0].party);
  const turns = playOut(battle, (b) => ({ move: B.movesOf(b)[0] }), lcg(5)), plays = turns.map((turn) => B.beatsOf(turn, "館主 Roxanne", () => 1000));
  assert.deepEqual(plays[0].map(({ kind, by }) => [kind, by]), [["intro", undefined], ["send", "foe"], ["send", "mine"]]);
  const beats = plays.flat(), attacks = turns.flatMap(({ rounds }) => rounds).filter(({ move }) => move !== undefined), count = (key) => beats.filter(({ kind }) => kind === key).length;
  assert.deepEqual([count("intro"), count("move"), count("faint"), count("end")], [1, attacks.length, attacks.filter(({ fainted }) => fainted).length, 1]);
  for (const play of plays) play.forEach((beat, i) => assert.equal(beat.at, i ? play[i - 1].at + play[i - 1].len : 0));
  const hits = beats.filter(({ kind }) => kind === "hit"), hurt = (b) => b[b.by === "mine" ? "foe" : "mine"];
  assert.deepEqual(hits.map((b) => hurt(b).hp), attacks.filter(({ missed, damage }) => !missed && damage != null).map(({ hp }) => hp));
  assert.ok(hits.every((b) => hurt(b).was >= hurt(b).hp));
  assert.ok(beats.at(-1).kind === "end" && beats.at(-1).text.includes(turns.at(-1).won ? "打贏了" : "沒有能戰鬥"));
});

test("a turn is yours: the move you pick, a switch that costs it, and a free one after a faint", () => {
  const best = () => 0, mine = [mon("swampert", 50, ["tackle", "growl", "surf"]), { ...mon("zubat", 5, ["leech_life"]), egg: 3 }, mon("magikarp", 5, ["splash"]), mon("gengar", 50, ["shadow_ball"])];
  const battle = B.openBattle(mine, [mon("snorlax", 50, ["body_slam"]), mon("geodude", 5, ["tackle"])]);
  assert.deepEqual(B.movesOf(battle).map((move) => MOVES[move]), ["tackle", "growl", "surf"]);
  let rounds = B.takeTurn(battle, { move: MOVES.indexOf("tackle") }, best);
  assert.deepEqual(rounds.map(({ by, move }) => [by, MOVES[move]]), [["mine", "tackle"], ["foe", "body_slam"]], "not the best move, the one picked");
  const hurt = battle.mine.team[0].hp;
  rounds = B.takeTurn(battle, { to: 1 }, best);
  assert.deepEqual(rounds.map(({ by, sent, targetSlot }) => [by, !!sent, targetSlot]), [["mine", true, undefined], ["foe", false, 2]], "the foe hits the one that came in; slots count the egg");
  assert.ok(B.mustSwitch(battle) && B.wonBattle(battle) === null && B.onField(battle).mine === null);
  assert.deepEqual(B.takeTurn(battle, { to: 0 }, best).map(({ by, sent, hp }) => [by, sent, hp]), [["mine", true, hurt]], "free, and as hurt as it left");
  const [back, send] = B.beatsOf({ rounds: B.takeTurn(battle, { to: 2 }, best), won: null, out: B.onField(battle) }, "", () => 900);
  assert.deepEqual([back.kind, send.kind], ["back", "send"]);
  assert.deepEqual(B.movesOf(battle).map((move) => MOVES[move]), ["shadow_ball"], "yours to try, though a ghost move does nothing to Snorlax");
  const ghost = B.openBattle([mon("snorlax", 50, ["body_slam", "surf"])], [mon("gengar", 50, ["shadow_ball"])]), out = B.onField(ghost);
  const beats = B.beatsOf({ rounds: B.takeTurn(ghost, { move: MOVES.indexOf("body_slam") }, best).filter(({ by, move }) => by === "mine" && move !== undefined), won: null, out }, "", () => 900);
  assert.deepEqual(beats.map(({ kind, text }) => [kind, text.includes("沒有效果")]), [["move", false], ["miss", true]]);
  const last = B.openBattle([mon("mewtwo", 100, ["psychic"])], [mon("zubat", 5, ["leech_life"]), mon("zubat", 6, ["leech_life"])]);
  assert.deepEqual(B.takeTurn(last, { move: MOVES.indexOf("psychic") }, best).map(({ by, sent }) => [by, !!sent]), [["mine", false], ["foe", true]], "its next one comes in");
  B.takeTurn(last, { move: MOVES.indexOf("psychic") }, best);
  assert.equal(B.wonBattle(last), true);
});

test("a move costs a PP, hit or miss, and Struggle comes when all are gone", () => {
  const known = mon("shuckle", 50, ["dynamic_punch", "tackle"]), battle = B.openBattle([known], [mon("shuckle", 100, ["splash"])]);
  const [punch, tackle] = known.moves, pp = () => battle.mine.team[0].pp, before = JSON.stringify(known), missed = new Set();
  assert.deepEqual(pp(), [5, 35]);
  for (let left = 4; left >= 0; left--) {
    missed.add(B.takeTurn(battle, { move: punch }, lcg(left + 1)).find(({ by, move }) => by === "mine" && move !== undefined).missed);
    assert.deepEqual(pp(), [left, 35]);
  }
  assert.deepEqual([...missed].sort(), [false, true]);
  assert.deepEqual(B.movesOf(battle), [tackle]);
  pp()[1] = 0;
  assert.deepEqual(B.movesOf(battle), [null]);
  const [{ move, damage }] = B.takeTurn(battle, { move: null }, lcg(1)).filter(({ by, move }) => by === "mine" && move !== undefined);
  assert.ok(move === null && damage > 0);
  assert.deepEqual([pp(), JSON.stringify(known)], [[0, 0], before]);
});

const ALWAYS = () => 0; // hits, the lowest damage
const id = (move) => MOVES.indexOf(move);
/** Two that can't hurt each other much, without abilities but those given, and `turn(move)`: yours uses it, the foe what it knows. */
const duel = (moves, { mine = "snorlax", foe = "snorlax", foeMoves = ["tackle"], level = 50, mineHas = null, foeHas = null } = {}) => {
  const battle = B.openBattle([mon(mine, level, moves)], [mon(foe, 50, foeMoves)]), [me] = battle.mine.team, [it] = battle.foe.team;
  me.ability = mineHas; it.ability = foeHas;
  return { battle, me, it, turn: (move, rand16 = ALWAYS) => B.takeTurn(battle, { move: move && id(move) }, rand16) };
};
/** What a turn says without animations. */
const told = (battle, act) => { const out = B.onField(battle), rounds = act(); return B.beatsOf({ rounds, won: B.wonBattle(battle), out }, "館主", () => 900).map(({ text }) => text).join("\n"); };

// Every status move about stats: whose, then steps for attack, defense, speed, sp. attack, sp. defense, accuracy and evasion.
const STAGES = {
  me: { swords_dance: [2], meditate: [1], sharpen: [1], howl: [1], growth: [0, 0, 0, 1], tail_glow: [0, 0, 0, 2], agility: [0, 0, 2], harden: [0, 1], withdraw: [0, 1],
    defense_curl: [0, 1], barrier: [0, 2], acid_armor: [0, 2], iron_defense: [0, 2], amnesia: [0, 0, 0, 0, 2], double_team: [0, 0, 0, 0, 0, 0, 1], minimize: [0, 0, 0, 0, 0, 0, 1],
    cosmic_power: [0, 1, 0, 0, 1], bulk_up: [1, 1], calm_mind: [0, 0, 0, 1, 1], dragon_dance: [1, 0, 1], curse: [1, 1, -1], belly_drum: [6] },
  it: { growl: [-1], charm: [-2], feather_dance: [-2], tail_whip: [0, -1], leer: [0, -1], screech: [0, -2], string_shot: [0, 0, -1], cotton_spore: [0, 0, -2], scary_face: [0, 0, -2],
    fake_tears: [0, 0, 0, 0, -2], metal_sound: [0, 0, 0, 0, -2], sand_attack: [0, 0, 0, 0, 0, -1], smokescreen: [0, 0, 0, 0, 0, -1], kinesis: [0, 0, 0, 0, 0, -1],
    sweet_scent: [0, 0, 0, 0, 0, 0, -1], tickle: [-1, -1] },
};
const stagesOf = (steps) => [0, ...steps, ...Array(7 - steps.length).fill(0)];

test("every stat move changes what Emerald's does, says so, and says when it can go no further", () => {
  const names = ["攻擊", "防禦", "速度", "特攻", "特防", "命中率", "閃避率"];
  assert.equal(Object.values(STAGES).flatMap(Object.keys).length + ["haze", "psych_up"].length, 40);
  for (const [whose, moves] of Object.entries(STAGES)) for (const [move, steps] of Object.entries(moves)) {
    const d = duel([move]), other = whose === "me" ? "it" : "me", says = told(d.battle, () => d.turn(move));
    assert.deepEqual([d[whose].stages, d[other].stages], [stagesOf(steps), stagesOf([])], move);
    steps.forEach((n, i) => { if (n) assert.match(says, new RegExp(`${whose === "me" ? "\n" : "對手的 "}卡比獸 的${names[i]}${["", "", "大幅"][Math.abs(n)] ?? "極大幅"}${n > 0 ? "提高" : "降低"}了！`), move); });
    if (move === "belly_drum") continue;
    for (let i = 0; i < 6; i++) { d.me.hp = d.me.stats[0]; d.me.pp.fill(9); d.turn(move); }
    assert.deepEqual(d[whose].stages, stagesOf(steps.map((n) => 6 * Math.sign(n))), move);
    d.me.hp = d.me.stats[0];
    assert.match(told(d.battle, () => d.turn(move)), new RegExp(`已經無法再${steps.find(Boolean) > 0 ? "提高" : "降低"}了！`), move);
  }
  const reset = duel(["haze"]);
  Object.assign(reset.me, { stages: stagesOf([2, 0, -1]) }); Object.assign(reset.it, { stages: stagesOf([0, 3]) });
  assert.match(told(reset.battle, () => reset.turn("haze")), /能力變化都消失了/);
  assert.deepEqual([reset.me.stages, reset.it.stages], [stagesOf([]), stagesOf([])]);
  const copy = duel(["psych_up"]);
  copy.it.stages = stagesOf([1, -2]);
  assert.match(told(copy.battle, () => copy.turn("psych_up")), /複製了對手的能力變化/);
  assert.deepEqual([copy.me.stages, copy.it.stages], [stagesOf([1, -2]), stagesOf([1, -2])]);
  copy.me.stages[1] = -1;
  assert.equal(copy.it.stages[1], 1, "a copy, not the same one");
});

test("Belly Drum costs half the HP and fails without it", () => {
  const d = duel(["belly_drum"], { foeMoves: ["splash"] }), full = d.me.stats[0];
  d.turn("belly_drum");
  assert.ok(d.me.hp <= full - Math.floor(full / 2) && d.me.hp > 0);
  const weak = duel(["belly_drum"]);
  weak.me.hp = Math.floor(full / 2);
  assert.match(told(weak.battle, () => weak.turn("belly_drum")), /但是失敗了/);
  assert.deepEqual([weak.me.stages[1], weak.me.pp[0]], [0, 9], "the PP is gone all the same");
});

test("stages count for damage, for who goes first and for hitting, and are gone after a switch", () => {
  const hitBy = (stages, theirs, move = "tackle") => { const d = duel([move]); d.me.stages = stagesOf(stages); d.it.stages = stagesOf(theirs); return d.turn(move).find(({ by }) => by === "mine").damage; };
  const plain = hitBy([], []), near = (n, times) => assert.ok(Math.abs(n - plain * times) <= 2, `${n} against ${plain} × ${times}`);
  near(hitBy([2], []), 2); near(hitBy([-2], []), 0.5); near(hitBy([], [0, 2]), 0.5); near(hitBy([], [0, -2]), 2);
  assert.equal(hitBy([0, 0, 0, 6], [0, 0, 0, 0, -6]), plain, "Tackle is physical");
  assert.ok(hitBy([0, 0, 0, 2], [], "surf") > 1.8 * hitBy([], [], "surf"));
  const race = duel(["tackle"], { mine: "pidgeot" });
  assert.equal(race.turn("tackle")[0].by, "mine");
  race.me.stages[3] = -6;
  assert.equal(race.turn("tackle")[0].by, "foe");
  const hits = (accuracy, evasion, roll) => { const d = duel(["body_slam"]); d.me.stages[6] = accuracy; d.it.stages[7] = evasion; return !d.turn("body_slam", () => roll).find(({ by }) => by === "mine").missed; };
  assert.deepEqual([hits(0, 0, 99), hits(-1, 0, 74), hits(-1, 0, 75), hits(0, 1, 75), hits(-6, 6, 32), hits(-6, 6, 33), hits(6, 6, 99)], [true, true, false, false, true, false, true]);
  const pair = B.openBattle([mon("snorlax", 50, ["swords_dance"]), mon("snorlax", 50, ["tackle"])], [mon("snorlax", 50, ["growl"])]);
  B.takeTurn(pair, { move: id("swords_dance") }, ALWAYS);
  B.takeTurn(pair, { to: 1 }, ALWAYS);
  assert.deepEqual(pair.mine.team[0].stages, stagesOf([]));
  assert.equal(pair.mine.team[0].pp[0], 29, "its PP stays spent");
});

const AILING = { sleep: ["sing", "sleep_powder", "hypnosis", "lovely_kiss", "spore", "grass_whistle"], paralysis: ["stun_spore", "thunder_wave", "glare"],
  poison: ["poison_powder", "poison_gas"], toxic: ["toxic"], burn: ["will_o_wisp"], confusion: ["supersonic", "confuse_ray", "sweet_kiss", "swagger", "flatter", "teeter_dance"] };
const HEALING = ["recover", "slack_off", "soft_boiled", "milk_drink", "morning_sun", "synthesis", "moonlight", "rest"];
/** Its status set as if a move had done it. */
const ail = (who, kind, turns = 0) => { who.status = { kind, turns }; };

test("every move that brings a status does, says so, and one at a time", () => {
  const says = { sleep: "睡著了", paralysis: "麻痺了", poison: "中毒了", toxic: "中了劇毒", burn: "灼傷了", confusion: "混亂了" };
  for (const [kind, moves] of Object.entries(AILING)) for (const move of moves) {
    const d = duel([move], { mine: "ninjask" }), text = told(d.battle, () => d.turn(move));
    assert.match(text, new RegExp(`對手的 卡比獸 ${says[kind]}`), move);
    assert.ok(kind === "confusion" ? d.it.confused > 0 && !d.it.status : d.it.status.kind === kind, move);
    assert.deepEqual(d.it.stages, stagesOf({ swagger: [2], flatter: [0, 0, 0, 1] }[move] ?? []), move);
    const pp = d.me.pp[0];
    if (kind !== "confusion") { d.it.status = { kind: "burn", turns: 0 }; assert.match(told(d.battle, () => d.turn(move)), /但是失敗了/, move); assert.deepEqual([d.it.status.kind, d.me.pp[0]], ["burn", pp - 1]); }
  }
  const twice = duel(["swagger", "confuse_ray"], { mine: "ninjask" });
  twice.it.confused = 5;
  assert.match(told(twice.battle, () => twice.turn("confuse_ray")), /但是失敗了/);
  twice.turn("swagger");
  assert.equal(twice.it.stages[1], 2, "Swagger still raises Attack");
});

test("types keep some statuses away, a miss says so, and both cost the PP", () => {
  const tries = (move, foe) => { const d = duel([move], { foe }), text = told(d.battle, () => d.turn(move)); return [/沒有效果/.test(text), d.it.status?.kind ?? null, d.me.pp[0] < MOVE_STATS[id(move)][3]]; };
  for (const [move, foe] of [["toxic", "steelix"], ["poison_powder", "muk"], ["will_o_wisp", "charizard"], ["thunder_wave", "sandslash"], ["glare", "gengar"]]) assert.deepEqual(tries(move, foe), [true, null, true], `${move} on ${foe}`);
  for (const [move, foe, kind] of [["stun_spore", "sandslash", "paralysis"], ["thunder_wave", "raichu", "paralysis"], ["sleep_powder", "vileplume", "sleep"]]) assert.deepEqual(tries(move, foe), [false, kind, true], `${move} on ${foe}`);
  const d = duel(["sing"]);
  assert.match(told(d.battle, () => d.turn("sing", () => 99)), /使出了 唱歌！\n沒有打中！/);
  assert.deepEqual([d.it.status, d.me.pp[0]], [null, 14]);
});

test("sleep, paralysis and confusion may cost a turn but no PP, and sleep and confusion end", () => {
  const d = duel(["tackle"], { mine: "ninjask" }), mine = (rounds) => rounds.filter(({ by, on }) => by === "mine" || on === "mine").map(({ what, move }) => what ?? MOVES[move]);
  ail(d.me, "sleep", 3);
  assert.match(told(d.battle, () => d.turn("tackle")), /鐵面忍者 正在呼呼大睡！/);
  assert.deepEqual(mine(d.turn("tackle")), ["stops"]);
  assert.equal(d.me.pp[0], 35);
  d.me.hp = d.me.stats[0];
  assert.deepEqual(mine(d.turn("tackle")), ["ends", "tackle"], "it acts as it wakes up");
  assert.equal(d.me.status, null);
  const slept = new Set();
  for (let seed = 1; seed < 80; seed++) { const s = duel(["spore"], { mine: "ninjask" }); s.turn("spore", lcg(seed)); slept.add(s.it.status.turns); }
  assert.deepEqual([...slept].sort(), [1, 2, 3, 4], "turns still to sleep after the first lost one is counted");

  const p = duel(["tackle"]);
  ail(p.me, "paralysis");
  p.battle.foe.team[0].stages[6] = -6;
  assert.deepEqual([mine(p.turn("tackle", () => 0)), p.me.pp[0]], [["stops"], 35]);
  assert.ok(mine(p.turn("tackle", () => 1)).includes("tackle"));
  const quick = duel(["tackle"], { mine: "pidgeot" });
  assert.equal(quick.turn("tackle", () => 1)[0].by, "mine");
  ail(quick.me, "paralysis");
  assert.equal(quick.turn("tackle", () => 1)[0].by, "foe", "a quarter of the speed");

  const c = duel(["tackle"], { mine: "ninjask" }), hp = c.me.hp;
  c.me.confused = 3;
  const text = told(c.battle, () => c.turn("tackle", () => 0));
  assert.match(text, /正在混亂中！\n鐵面忍者 在混亂中攻擊了自己！/);
  assert.ok(c.me.hp < hp && c.me.pp[0] === 35);
  assert.deepEqual(mine(c.turn("tackle", () => 1)), ["lingers", "tackle"]);
  c.me.hp = c.me.stats[0];
  assert.deepEqual(mine(c.turn("tackle", () => 0)), ["ends", "tackle"]);
});

test("poison and burns hurt at the end of the turn, toxic more each time, and a burn halves physical damage", () => {
  const loss = (kind, turns = 1) => { const d = duel(["growl"], { foeMoves: ["growl"] }), full = d.it.stats[0], out = []; ail(d.it, kind); d.me.stages[1] = d.it.stages[1] = -6;
    for (let i = 0; i < turns; i++) { d.it.hp = full; const [last] = d.turn("growl").filter(({ what, on, ailment }) => what === "hurts" && on === "foe" && ailment === kind); out.push(last.damage); } return [out, full]; };
  const [poison, full] = loss("poison", 2);
  assert.deepEqual(poison, [Math.floor(full / 8), Math.floor(full / 8)]);
  assert.deepEqual(loss("burn")[0], [Math.floor(full / 8)]);
  assert.deepEqual(loss("toxic", 17)[0].map((n) => n / Math.floor(full / 16)), [...Array.from({ length: 15 }, (_, i) => i + 1), 15, 15]);
  const hit = (move, burnt) => { const d = duel([move]); if (burnt) ail(d.me, "burn"); return d.turn(move).find(({ by, damage, move: used }) => by === "mine" && used != null && damage).damage; };
  assert.ok(Math.abs(hit("body_slam", true) - hit("body_slam") / 2) <= 2);
  assert.equal(hit("surf", true), hit("surf"));

  const pair = B.openBattle([mon("snorlax", 50, ["growl"]), mon("snorlax", 50, ["growl"])], [mon("snorlax", 50, ["tackle"])]), [first] = pair.mine.team;
  first.ability = null; // Immunity
  ail(first, "toxic"); first.confused = 4;
  B.takeTurn(pair, { move: id("growl") }, () => 1);
  B.takeTurn(pair, { to: 1 }, () => 1);
  assert.deepEqual([first.status, first.confused], [{ kind: "toxic", turns: 0 }, 0], "a switch ends confusion and starts toxic over, but doesn't cure it");
  assert.equal(B.takeTurn(pair, { to: 0 }, () => 1)[0].status, "toxic", "shown as it comes back");
});

test("healing moves give half the HP back, Rest all of it asleep, and none at full HP", () => {
  for (const move of HEALING) {
    const d = duel([move], { foeMoves: ["growl"] }), full = d.me.stats[0];
    d.me.stages[3] = 6; // before the foe struggles
    assert.match(told(d.battle, () => d.turn(move)), /體力是滿的/, move);
    d.it.stages[1] = -6; d.me.stages[3] = -6;
    d.me.hp = 5 + Math.floor(full / 4);
    ail(d.me, "paralysis");
    const text = told(d.battle, () => d.turn(move, () => 1));
    assert.match(text, /卡比獸 的體力回復了！/, move);
    if (move === "rest") assert.deepEqual([d.me.hp, d.me.status], [full, { kind: "sleep", turns: 3 }]);
    else assert.ok(d.me.hp > full / 2 && d.me.hp <= 5 + Math.floor(full / 4) + Math.floor(full / 2) && d.me.status.kind === "paralysis", move);
  }
});

test("an item works on anyone in the party, costs the turn, and isn't offered where it does nothing", () => {
  const open = () => { const battle = B.openBattle([mon("snorlax", 50, ["tackle", "growl"]), mon("snorlax", 50, ["tackle"])], [mon("shuckle", 50, ["tackle"])]); return { battle, me: battle.mine.team[0], other: battle.mine.team[1] }; };
  const use = ({ battle }, item, to) => { assert.ok(B.helps(battle, item, to), item); return told(battle, () => B.takeTurn(battle, { item, to }, ALWAYS)); };
  const fresh = open(), full = fresh.me.stats[0];
  for (const item of Object.keys(R.ITEMS).filter(R.forBattle)) assert.ok(!B.helps(fresh.battle, item, 0) && !B.helps(fresh.battle, item, 1), item);
  const heal = (item, hp) => { const d = open(); d.other.hp = hp; const text = use(d, item, 1); assert.match(text, /對手的 壺壺 使出了 撞擊/); assert.ok(d.me.hp < full && d.battle.mine.out === 0); return [d.other.hp, /體力回復了 (\d+) 點/.exec(text)[1]]; };
  assert.deepEqual([heal("super_potion", 10), heal("hyper_potion", 10), heal("hyper_potion", full - 20)], [[60, "50"], [210, "200"], [full, "20"]]);
  const down = open();
  down.other.hp = 0;
  assert.ok(!B.helps(down.battle, "super_potion", 1) && !B.helps(down.battle, "revive", 0));
  use(down, "revive", 1);
  assert.equal(down.other.hp, Math.floor(full / 2));
  const sick = open();
  ail(sick.me, "sleep", 4); sick.me.confused = 4;
  const out = B.onField(sick.battle), before = out.mine.status, beats = B.beatsOf({ rounds: B.takeTurn(sick.battle, { item: "full_heal", to: 0 }, ALWAYS), won: null, out }, "", () => 900);
  assert.match(beats[0].text, /^對 卡比獸 使用了 萬靈藥！狀態恢復正常了！$/);
  assert.deepEqual([before, beats[0].mine.status, sick.me.status, sick.me.confused], ["sleep", null, null, 0]);
  const spent = open();
  spent.me.pp = [0, 35];
  use(spent, "elixir", 0);
  assert.deepEqual(spent.me.pp, [10, 40], "ten each, up to the most it has");
});

test("whatever makes a foe faint pays the one who was out, and both may faint in one turn", () => {
  const start = own(60), leader = L.LEAGUE[0], play = (prepare, rand16) => {
    const battle = L.startChallenge(start, "roxanne"), it = battle.foe.team[0];
    prepare(battle, it);
    const rounds = B.takeTurn(battle, { move: battle.mine.team[0].mon.moves[0] }, rand16);
    assert.equal(it.hp, 0);
    assert.ok(rounds.at(-1).sent && rounds.at(-1).by === "foe", "its next one comes in");
    return L.settleChallenge(start, "roxanne", { ...battle, won: true, rounds }, env()).roster.mons[1].exp - start.mons[1].exp;
  };
  const { species, level } = leader.party[0], one = Math.floor(G.battleExp(species, level) * 1.5);
  assert.equal(play((battle, it) => { battle.mine.team[0].confused = 9; it.hp = 1; ail(it, "poison"); battle.mine.team[0].stages[3] = 6; it.stages[6] = -6; }, () => 98), one, "poison");
  assert.equal(play((battle, it) => { it.hp = 1; it.confused = 5; it.stages[3] = 6; battle.mine.team[0].stages[3] = -6; }, () => 0), one, "its own confusion");

  const both = (mine, foes) => { const battle = B.openBattle(mine, foes); for (const { team } of [battle.mine, battle.foe]) { team[0].hp = 1; ail(team[0], "burn"); team[0].stages[6] = -6; } return battle; };
  const two = () => [mon("snorlax", 50, ["tackle"]), mon("snorlax", 50, ["tackle"])], miss = () => 97;
  const on = both(two(), two()), text = told(on, () => B.takeTurn(on, { move: id("tackle") }, miss));
  assert.match(text, /受到了灼傷的傷害！\n.*倒下了！\n.*受到了灼傷的傷害！\n.*倒下了！\n館主 派出了 卡比獸！$/);
  assert.ok(B.mustSwitch(on) && B.wonBattle(on) === null);
  assert.equal(B.takeTurn(on, { to: 1 }, miss).length, 1);
  assert.notEqual(B.onField(on).mine, null);
  const last = both(two().slice(1), two().slice(1));
  B.takeTurn(last, { move: id("tackle") }, miss);
  assert.notEqual(B.wonBattle(last), null, "decided by who fainted first");
});

test("the foe may use a status move it hasn't, but only one that does something, and not when it can win at once", () => {
  const picks = (foeMoves, prepare = () => {}) => { const seen = new Set(); for (let seed = 1; seed < 60; seed++) { const d = duel(["splash"], { foeMoves }); d.it.stages[3] = 6; prepare(d); d.me.pp.fill(0);
    seen.add(MOVES[d.turn(null, lcg(seed)).find(({ by, move }) => by === "foe" && move !== undefined).move]); } return [...seen].sort(); };
  assert.deepEqual(picks(["tackle", "growl", "toxic", "teleport"]), ["growl", "tackle", "toxic"], "never one that would fail");
  assert.deepEqual(picks(["tackle", "toxic"], ({ me }) => ail(me, "burn")), ["tackle"]);
  assert.deepEqual(picks(["tackle", "recover"]), ["tackle"], "nothing to heal");
  assert.deepEqual(picks(["tackle", "recover"], ({ it }) => { it.hp = 90; }), ["recover", "tackle"]);
  assert.deepEqual(picks(["tackle", "growl"], ({ me }) => { me.hp = 1; }), ["tackle"], "it can win now");
  const d = duel(["growl"], { foeMoves: ["tackle", "swords_dance"], level: 100 }), used = [];
  for (let i = 0, rand16 = lcg(4); i < 25; i++) { d.me.hp = d.me.stats[0]; d.me.pp.fill(9); used.push(...d.turn("growl", rand16).filter(({ by }) => by === "foe").map(({ move }) => MOVES[move])); }
  assert.equal(used.filter((move) => move === "swords_dance").length, 1, "once while it is out");
});

/** One that lives through anything. */
const tank = (d) => { d.it.stats = [9999, ...d.it.stats.slice(1)]; d.it.hp = 9999; return d; };
/** The attack in some rounds. */
const hitOf = (rounds, side = "mine") => rounds.find(({ by, move }) => by === side && move !== undefined);
const chanceOf = (move) => MOVE_STATS[id(move)][5];
// Every attack with a side effect that comes by chance: what it does to the target, or with `me` to its user.
const SIDE = {
  burn: ["ember", "flamethrower", "fire_blast", "fire_punch", "heat_wave", "flame_wheel", "sacred_fire", "blaze_kick"], freeze: ["ice_beam", "ice_punch", "blizzard", "powder_snow"],
  paralysis: ["body_slam", "thunderbolt", "thunder_punch", "thunder_shock", "lick", "zap_cannon", "spark", "dragon_breath", "thunder", "bounce"],
  poison: ["sludge", "sludge_bomb", "smog", "poison_sting", "poison_tail", "twineedle"], toxic: ["poison_fang"], confusion: ["psybeam", "confusion", "dizzy_punch", "dynamic_punch", "signal_beam", "water_pulse"],
  flinch: ["bite", "headbutt", "bone_club", "rock_slide", "hyper_fang", "twister", "sky_attack", "stomp", "astonish", "extrasensory", "needle_arm", "fake_out"],
};

test("each attack's side effect comes as often as Emerald has it, and says so", () => {
  const says = { burn: "灼傷了", freeze: "凍住了", paralysis: "麻痺了", poison: "中毒了", toxic: "中了劇毒", confusion: "混亂了", flinch: "畏縮了" };
  const rand16 = lcg(5);
  for (const [kind, moves] of Object.entries(SIDE)) for (const move of moves) {
    let hits = 0, came = 0;
    for (let i = 0; i < 500; i++) {
      const d = duel([move], { mine: "ninjask", foe: "shuckle", foeMoves: ["splash"] });
      d.me.stages[6] = 6;
      const text = told(d.battle, () => d.turn(move, rand16));
      if (/沒有打中/.test(text)) continue;
      hits++;
      if (new RegExp(`對手的 壺壺 ${says[kind]}`).test(text)) came++;
    }
    const chance = move === "fake_out" ? 100 : chanceOf(move);
    assert.ok(chance > 0 && Math.abs(came / hits * 100 - chance) <= 7, `${move}: ${came} of ${hits}, not ${chance}%`);
  }
  const tri = new Set(Array.from({ length: 200 }, (_, seed) => { const d = duel(["tri_attack"]); d.turn("tri_attack", lcg(seed)); return d.it.status?.kind; }));
  assert.deepEqual([...tri].sort(), ["burn", "freeze", "paralysis", undefined]);
});

/** Hits at the lowest damage, and every side effect comes. */
const LUCKY = () => 99;
test("attacks move stats, too: the target's by chance, and their user's own", () => {
  const FOE = { aurora_beam: [-1], acid: [0, -1], iron_tail: [0, -1], crush_claw: [0, -1], bubble: [0, 0, -1], bubble_beam: [0, 0, -1], constrict: [0, 0, -1], icy_wind: [0, 0, -1], rock_tomb: [0, 0, -1], mud_shot: [0, 0, -1],
    mist_ball: [0, 0, 0, -1], psychic: [0, 0, 0, 0, -1], shadow_ball: [0, 0, 0, 0, -1], crunch: [0, 0, 0, 0, -1], luster_purge: [0, 0, 0, 0, -1], mud_slap: [0, 0, 0, 0, 0, -1], octazooka: [0, 0, 0, 0, 0, -1], muddy_water: [0, 0, 0, 0, 0, -1] };
  const ME = { metal_claw: [1], meteor_mash: [1], steel_wing: [0, 1], ancient_power: [1, 1, 1, 1, 1], silver_wind: [1, 1, 1, 1, 1], overheat: [0, 0, 0, -2], psycho_boost: [0, 0, 0, -2], superpower: [-1, -1], skull_bash: [0, 1] };
  for (const [whose, moves] of [["it", FOE], ["me", ME]]) for (const [move, steps] of Object.entries(moves)) {
    const foe = move === "shadow_ball" ? "steelix" : "swampert", d = duel([move], { foe, foeMoves: ["splash"] }), text = (d.me.stages[6] = 6, told(d.battle, () => d.turn(move, LUCKY)));
    d.me.stages[6] = 0;
    assert.deepEqual([d.me.stages, d.it.stages], whose === "it" ? [stagesOf([]), stagesOf(steps)] : [stagesOf(steps), stagesOf([])], move);
    assert.match(text, steps.find(Boolean) > 0 ? /提高了！/ : /降低了！/, move);
  }
});

test("draining, recoil, a missed Jump Kick, critical hits and more than one hit", () => {
  const d = duel(["giga_drain"], { foeMoves: ["splash"] });
  d.me.hp = 50;
  const drained = d.turn("giga_drain"), { damage } = hitOf(drained);
  assert.equal(d.me.hp, 50 + Math.floor(damage / 2));
  for (const [move, by] of [["take_down", 4], ["submission", 4], ["double_edge", 3], [null, 4]]) {
    const r = duel(["take_down", "submission", "double_edge"], { foe: "blissey", foeMoves: ["splash"] }), full = r.me.hp;
    const text = told(r.battle, () => { const rounds = r.turn(move); assert.equal(full - r.me.hp, Math.floor(hitOf(rounds).damage / by), move); return rounds; });
    assert.match(text, /卡比獸 受到了反作用力造成的傷害！/);
  }
  const crash = duel(["jump_kick"], { foeMoves: ["splash"] }), full = crash.me.hp;
  assert.match(told(crash.battle, () => crash.turn("jump_kick", () => 99)), /沒有打中！\n卡比獸 勁頭過猛，撞到了地面！/);
  assert.ok(crash.me.hp < full);
  const ghost = duel(["jump_kick"], { foe: "gengar", foeMoves: ["splash"] });
  ghost.turn("jump_kick", () => 99);
  assert.equal(ghost.me.hp, full, "not off a ghost");

  const crits = (move) => { let n = 0; for (let seed = 0; seed < 1600; seed++) { const c = duel([move], { foeMoves: ["splash"] }); if (hitOf(c.turn(move, lcg(seed * 31))).crit) n++; } return n / 1600; };
  assert.ok(Math.abs(crits("tackle") - 1 / 16) < 0.02 && Math.abs(crits("slash") - 1 / 8) < 0.03);
  const hitWith = (stages, theirs, crit) => { const c = duel(["swift"], { foeMoves: ["splash"] }); c.me.stages = stagesOf(stages); c.it.stages = stagesOf(theirs); return hitOf(c.turn("swift", () => crit ? 15 : 14)); };
  const base = hitWith([], [], false), crit = hitWith([], [], true);
  assert.ok(crit.crit && Math.abs(crit.damage - 2 * base.damage) <= 3);
  assert.equal(hitWith([-6], [0, 6], true).damage, crit.damage, "stages that would weaken it don't count");

  const times = new Map();
  for (let seed = 0; seed < 800; seed++) { const m = duel(["fury_attack"], { foe: "blissey", foeMoves: ["splash"] }), rounds = m.turn("fury_attack", lcg(seed * 13)); const n = rounds.find(({ what }) => what === "times")?.n; if (n) times.set(n, (times.get(n) ?? 0) + 1); }
  assert.deepEqual([...times.keys()].sort(), [2, 3, 4, 5]);
  assert.ok(times.get(2) > 2 * times.get(5) && times.get(3) > 2 * times.get(4));
  for (const [move, n] of [["double_kick", 2], ["bonemerang", 2], ["twineedle", 2], ["triple_kick", 3]]) {
    const m = duel([move], { foeMoves: ["splash"] }), hp = m.it.hp, rounds = m.turn(move), all = rounds.filter(({ damage }) => damage != null && damage > 0);
    assert.deepEqual([all.length, all.reduce((sum, { damage }) => sum + damage, 0)], [n, hp - m.it.hp], move);
    assert.match(B.beatsOf({ rounds, won: null, out: B.onField(m.battle) }, "", () => 1).map(({ text }) => text).join(), new RegExp(`擊中了 ${n} 次！`));
  }
  const kicks = duel(["triple_kick"], { foeMoves: ["splash"] }).turn("triple_kick").filter(({ damage }) => damage > 0).map(({ damage }) => damage);
  assert.ok(kicks[1] > 1.6 * kicks[0] && kicks[2] > 2.3 * kicks[0], "stronger each time");
  const gang = B.openBattle([mon("snorlax", 50, ["beat_up"]), mon("mewtwo", 50, ["psychic"]), mon("magikarp", 5, ["splash"])], [mon("blissey", 50, ["splash"])]);
  ail(gang.mine.team[1], "burn");
  assert.equal(B.takeTurn(gang, { move: id("beat_up") }, ALWAYS).find(({ what }) => what === "times").n, 2, "one for each that is well");
});

test("a bind hurts and keeps one in, and a rampage goes on by itself until it ends in confusion", () => {
  for (const move of ["wrap", "bind", "fire_spin", "clamp", "whirlpool", "sand_tomb"]) {
    const d = duel(["splash"], { foe: "shuckle", foeMoves: [move] }), first = told(d.battle, () => d.turn("splash", (() => { const rolls = [0, 0, 0, 0, 0]; return () => rolls.shift() ?? 1; })()));
    assert.match(first, /卡比獸 被 .* 困住了！[^]*卡比獸 受到了 .* 的傷害！/, move);
    assert.match(B.heldBy(d.battle), /不能替換/);
    const ends = Array.from({ length: 6 }, () => { d.me.hp = d.me.stats[0]; return told(d.battle, () => d.turn("splash", () => 99)); }).join("\n");
    assert.match(ends, /卡比獸 從 .* 中解脫了！/, move);
    assert.equal(B.heldBy(d.battle), null);
  }
  const free = duel(["rapid_spin"], { foeMoves: ["splash"] });
  free.me.now.trap = { move: id("wrap"), turns: 4 };
  assert.match(told(free.battle, () => free.turn("rapid_spin")), /從 緊束 中解脫了/);
  const two = B.openBattle([mon("snorlax", 50, ["wrap"]), mon("snorlax", 50, ["splash"])], [mon("shuckle", 50, ["splash"])]);
  B.takeTurn(two, { move: id("wrap") }, ALWAYS);
  assert.ok(two.foe.team[0].now.trap);
  B.takeTurn(two, { to: 1 }, ALWAYS);
  assert.ok(!two.foe.team[0].now.trap, "over once the one who did it leaves");

  for (const move of ["thrash", "petal_dance", "outrage"]) {
    const d = tank(duel([move, "splash"], { foe: "blissey", foeMoves: ["splash"] }));
    d.turn(move);
    assert.deepEqual([B.movesOf(d.battle), !!B.heldBy(d.battle), B.lockedIn(d.battle)], [[id(move)], true, id(move)], move);
    const text = told(d.battle, () => d.turn(move));
    assert.match(text, /卡比獸 混亂了！/, move);
    assert.deepEqual([B.movesOf(d.battle).length, B.heldBy(d.battle), d.me.pp[0]], [2, null, MOVE_STATS[id(move)][3] - 1], "one PP for all of it");
  }
  const loud = duel(["uproar", "splash"], { mine: "ninjask", foe: "blissey", foeMoves: ["spore"] });
  assert.match(told(loud.battle, () => loud.turn("uproar")), /鐵面忍者 開始吵鬧了！[^]*使出了 蘑菇孢子！\n但是失敗了！[^]*鐵面忍者 正在吵鬧！/);
  assert.match(told(loud.battle, () => loud.turn("uproar")), /鐵面忍者 變安靜了！/);
  const roll = tank(duel(["rollout", "defense_curl"], { foe: "blissey", foeMoves: ["splash"] })), hits = [];
  for (let i = 0; i < 6; i++) hits.push(hitOf(roll.turn("rollout")).damage);
  assert.ok(hits.slice(1, 5).every((n, i) => Math.abs(n - 2 * hits[i]) <= 4) && hits[5] === hits[0], `${hits}: twice as much each time, five times`);
  roll.battle.mine.team[0].now = { fresh: 0 };
  roll.turn("defense_curl");
  assert.ok(hitOf(roll.turn("rollout")).damage > 1.8 * hits[0], "more after Defense Curl");
  const cut = duel(["fury_cutter"], { foe: "blissey", foeMoves: ["splash"] }), cuts = Array.from({ length: 7 }, () => { cut.it.hp = cut.it.stats[0]; return hitOf(cut.turn("fury_cutter")).damage; });
  assert.ok(cuts[4] > 10 * cuts[0] && cuts[6] === cuts[5] && cuts[5] === cuts[4]);
});

test("some moves go before or after all others, whatever the speed; a switch and an item come before them", () => {
  const first = (mine, foe, move, theirs) => duel([move], { mine, foe, foeMoves: [theirs] }).turn(move).find(({ move }) => move !== undefined).by;
  const slow = "shuckle", fast = "ninjask";
  assert.equal(first(slow, fast, "tackle", "tackle"), "foe");
  for (const move of ["quick_attack", "mach_punch", "extreme_speed", "fake_out"]) {
    assert.equal(first(slow, fast, move, "tackle"), "mine", move);
    assert.deepEqual([first(slow, fast, move, "quick_attack"), first(fast, slow, move, "quick_attack")], ["foe", "mine"], "speed decides between two of them");
  }
  for (const move of ["vital_throw", "revenge", "focus_punch"]) assert.equal(first(fast, slow, move, "tackle"), "foe", move);
  const open = () => B.openBattle([mon(slow, 50, ["tackle"]), mon(slow, 50, ["tackle"])], [mon("swampert", 50, ["extreme_speed"])]), swap = open(), heal = open();
  assert.deepEqual(B.takeTurn(swap, { to: 1 }, ALWAYS).map(({ sent, targetSlot }) => sent ? "in" : targetSlot), ["in", 1]);
  heal.mine.team[0].hp = 9;
  assert.equal(B.takeTurn(heal, { item: "super_potion", to: 0 }, ALWAYS)[0].what, "item");
});

test("attacks that depend on how things are", () => {
  const power = (move, prepare = () => {}, more = {}) => { const d = tank(duel([move], { foe: "blissey", foeMoves: ["splash"], ...more })); prepare(d); return hitOf(d.turn(move, () => 1)).damage; };
  const twice = (move, prepare) => { const plain = power(move), more = power(move, prepare); assert.ok(Math.abs(more - 2 * plain) <= 2, `${move}: ${plain} then ${more}`); };
  twice("smelling_salt", ({ it }) => ail(it, "paralysis")); twice("facade", ({ me }) => ail(me, "poison")); twice("stomp", ({ it }) => { it.now.small = true; });
  assert.ok(power("eruption", ({ me }) => { me.hp = Math.floor(me.stats[0] / 2); }) < 0.6 * power("eruption"));
  const salt = duel(["smelling_salt"], { foeMoves: ["splash"] });
  ail(salt.it, "paralysis");
  assert.match(told(salt.battle, () => salt.turn("smelling_salt", () => 1)), /對手的 卡比獸 的麻痺治好了！/);
  const revenge = (foeMove) => hitOf(duel(["revenge"], { mine: "shuckle", foe: "ninjask", foeMoves: [foeMove] }).turn("revenge")).damage;
  assert.ok(Math.abs(revenge("tackle") - 2 * revenge("splash")) <= 2);
  const spare = duel(["false_swipe"], { foe: "zubat", level: 100, foeMoves: ["splash"] });
  spare.turn("false_swipe");
  assert.equal(spare.it.hp, 1);
  const swipes = ["swift", "faint_attack", "aerial_ace", "magical_leaf", "shadow_punch", "shock_wave", "vital_throw"];
  for (const move of swipes) { const d = duel([move], { foe: "blissey", foeMoves: ["splash"] }); d.me.stages[6] = -6; assert.equal(hitOf(d.turn(move, () => 99)).missed, false, move); }
  const fake = duel(["fake_out"], { foeMoves: ["tackle"] });
  assert.match(told(fake.battle, () => fake.turn("fake_out", () => 1)), /對手的 卡比獸 畏縮了，無法使出招式！/);
  assert.match(told(fake.battle, () => fake.turn("fake_out", () => 1)), /但是失敗了！/);
  const snore = duel(["snore"], { foeMoves: ["splash"] });
  assert.match(told(snore.battle, () => snore.turn("snore")), /但是失敗了！/);
  ail(snore.me, "sleep", 3);
  assert.ok(hitOf(snore.turn("snore")).damage > 0);
  const rage = duel(["rage", "splash"], { foeMoves: ["tackle"] });
  rage.turn("rage"); rage.turn("rage");
  assert.ok(rage.me.stages[1] >= 1);
  const ice = duel(["flame_wheel", "tackle"], { foeMoves: ["splash"] });
  ail(ice.me, "freeze");
  assert.match(told(ice.battle, () => ice.turn("tackle", () => 1)), /卡比獸 因為凍住了而無法行動！/);
  assert.match(told(ice.battle, () => ice.turn("flame_wheel", () => 1)), /卡比獸 的冰融化了！[^]*使出了 火焰輪/);
  const thaw = duel(["ember"], { foeMoves: ["splash"] });
  ail(thaw.it, "freeze");
  thaw.turn("ember");
  assert.equal(thaw.it.status, null);
  const pair = B.openBattle([mon("snorlax", 50, ["splash"]), mon("blissey", 50, ["splash"])], [mon("swampert", 50, ["pursuit"])]), rounds = B.takeTurn(pair, { to: 1 }, ALWAYS);
  assert.deepEqual(rounds.map(({ sent, targetSlot }) => sent ? "sent" : targetSlot), [0, "sent"], "Pursuit catches the one that leaves");
  for (const move of ["future_sight", "doom_desire"]) {
    const d = duel([move, "splash"], { foeMoves: ["splash"] }), full = d.it.hp;
    assert.match(told(d.battle, () => d.turn(move)), /送往了未來！/);
    assert.match(told(d.battle, () => d.turn(move)), /但是失敗了！/);
    assert.equal(d.it.hp, full);
    assert.match(told(d.battle, () => d.turn("splash")), /對手的 卡比獸 受到了 .* 的攻擊！/, move);
    assert.ok(d.it.hp < full);
  }
});

const WEATHERS = { rain: ["rain_dance", "開始下雨了", "雨停了"], sun: ["sunny_day", "陽光變強了", "陽光恢復原樣"], sand: ["sandstorm", "颳起了沙暴", "沙暴平息了"], hail: ["hail", "開始下冰雹", "冰雹停了"] };

test("the weather lasts five turns, changes damage, accuracy and healing, and storms hurt all but their own types", () => {
  for (const [kind, [move, starts, ends]] of Object.entries(WEATHERS)) {
    const d = duel([move, "splash"], { foeMoves: ["splash"] }), says = [told(d.battle, () => d.turn(move))];
    assert.match(told(d.battle, () => d.turn(move)), /但是失敗了/, move);
    for (let i = 0; i < 3; i++) says.push(told(d.battle, () => d.turn("splash")));
    assert.match(says[0], new RegExp(starts), move); assert.match(says.at(-1), new RegExp(ends), move);
    assert.equal(d.battle.weather, null);
    assert.equal(d.me.hp, d.me.stats[0] - (["sand", "hail"].includes(kind) ? 4 * Math.floor(d.me.stats[0] / 16) : 0), move);
  }
  const lost = (kind, foe) => { const d = duel([WEATHERS[kind][0]], { foe, foeMoves: ["splash"] }); d.turn(WEATHERS[kind][0]); return d.it.stats[0] - d.it.hp; };
  for (const [kind, foes] of [["sand", ["golem", "sandslash", "steelix"]], ["hail", ["walrein", "regice"]]]) for (const foe of foes) assert.equal(lost(kind, foe), 0, foe);
  assert.ok(lost("sand", "walrein") > 0 && lost("hail", "steelix") > 0);

  const damage = (move, kind) => { const d = tank(duel([move], { foe: "blissey", foeMoves: ["splash"] })); d.battle.weather = kind && { kind, turns: 3 }; return hitOf(d.turn(move, () => 14)).damage; };
  const near = (move, kind, times) => { const plain = damage(move), n = damage(move, kind); assert.ok(Math.abs(n - times * plain) <= 2, `${move} in ${kind}: ${plain} then ${n}`); };
  near("surf", "rain", 1.5); near("surf", "sun", 0.5); near("ember", "sun", 1.5); near("ember", "rain", 0.5); near("thunderbolt", "rain", 1);
  near("solar_beam", "sun", 2); near("solar_beam", "rain", 0.5); near("solar_beam", "hail", 0.5);
  const ball = (kind, foe) => { const d = duel(["weather_ball"], { mine: "mew", foe, foeMoves: ["splash"] }); d.battle.weather = kind && { kind, turns: 3 }; return hitOf(d.turn("weather_ball")); };
  assert.deepEqual([[null, "gengar"], ["rain", "charizard"], ["sun", "scizor"], ["sand", "charizard"], ["hail", "salamence"]].map((of) => ball(...of).effect), [0, 2, 4, 4, 4], "normal, then the weather's type");
  assert.ok(Math.abs(ball("hail", "mew").damage - 2 * ball(null, "mew").damage) <= 1, "and twice the power");
  const thunder = (kind, roll) => { const d = duel(["thunder"], { foeMoves: ["splash"] }); d.battle.weather = kind && { kind, turns: 3 }; return !hitOf(d.turn("thunder", () => roll)).missed; };
  assert.deepEqual([thunder(null, 69), thunder(null, 70), thunder("rain", 99), thunder("sun", 49), thunder("sun", 50)], [true, false, true, true, false]);
  for (const move of ["morning_sun", "synthesis", "moonlight"]) {
    const healed = (kind) => { const d = duel([move], { foeMoves: ["splash"] }); d.me.hp = 1; d.battle.weather = kind && { kind, turns: 3 }; const { hp } = d.turn(move).find(({ what }) => what === "heals"); return (hp - 1) / d.me.stats[0]; };
    assert.deepEqual([null, "sun", "rain"].map((kind) => healed(kind).toFixed(1)), ["0.5", "0.7", "0.2"], move);
  }
  const ice = duel(["ice_beam"], { foeMoves: ["splash"] });
  ice.battle.weather = { kind: "sun", turns: 3 };
  ice.turn("ice_beam", LUCKY);
  assert.equal(ice.it.status, null, "nothing freezes in the sun");
});

/** Two where one does `move` and the other nothing much; what it says, whoever is quicker. */
const says = (d, move, rand16) => told(d.battle, () => d.turn(move, rand16));
const FAILED = /但是失敗了！/;
/** Three a side, the first against the first. */
const teams = (moves, foeMoves = ["splash"], { mine = "snorlax", foe = "snorlax" } = {}) => {
  const battle = B.openBattle([mon(mine, 50, moves), mon("blissey", 50, moves), mon("swampert", 50, moves)], [mon(foe, 50, foeMoves), mon("blissey", 50, foeMoves), mon("swampert", 50, foeMoves)]);
  for (const { team } of [battle.mine, battle.foe]) team[0].ability = null;
  return { battle, me: battle.mine.team[0], it: battle.foe.team[0], turn: (move, rand16 = ALWAYS) => B.takeTurn(battle, { move: move && id(move) }, rand16) };
};

test("attacks with a damage of their own", () => {
  const full = duel(["splash"]).it.stats[0], lost = (move, { prepare = () => {}, rand16 = ALWAYS, ...more } = {}) => { const d = duel([move], { foeMoves: ["splash"], ...more }), { hp } = (prepare(d), d.it); d.turn(move, rand16); return hp - d.it.hp; };
  assert.deepEqual([lost("dragon_rage"), lost("sonic_boom"), lost("seismic_toss"), lost("night_shade", { foe: "gengar", level: 31 }), lost("super_fang")], [40, 20, 50, 31, Math.floor(full / 2)]);
  assert.deepEqual([lost("night_shade"), lost("seismic_toss", { foe: "gengar" }), lost("sonic_boom", { foe: "gengar" })], [0, 0, 0], "types still count");
  assert.deepEqual([0, 10].map((n) => lost("psywave", { rand16: () => n * 11 + n })), [25, 25 + 50], "half to one and a half times its level");
  assert.equal(lost("endeavor", { prepare: ({ me }) => { me.hp = 30; } }), full - 30);
  assert.match(says(duel(["endeavor"], { foeMoves: ["splash"] }), "endeavor"), FAILED);
  for (const [move, theirs, wrong] of [["counter", "tackle", "swift"], ["mirror_coat", "ember", "tackle"]]) {
    const d = duel([move], { foeMoves: [theirs] }), rounds = d.turn(move);
    assert.equal(hitOf(rounds).damage, 2 * hitOf(rounds, "foe").damage, move);
    if (move === "mirror_coat") assert.match(says(duel([move], { foeMoves: [wrong] }), move), FAILED);
  }
  for (const move of ["horn_drill", "fissure", "guillotine", "sheer_cold"]) {
    assert.match(says(duel([move], { foeMoves: ["splash"] }), move), /一擊必殺！\n對手的 卡比獸 倒下了！/, move);
    assert.match(says(duel([move], { foeMoves: ["splash"] }), move, () => 30), /沒有打中！/, "30% at the same level");
    assert.match(says(duel([move], { foeMoves: ["splash"], level: 49 }), move), FAILED);
    assert.doesNotMatch(says(duel([move], { foeMoves: ["splash"], level: 60 }), move, () => 39), /沒有打中/, "1% more for each level");
  }
  const power = (move, prepare, more = {}) => lost(move, { prepare: (d) => { tank(d); prepare?.(d); }, foe: "blissey", ...more });
  const fond = (move, friendship) => power(move, (d) => { d.me.mon = { ...d.me.mon, friendship }; });
  assert.deepEqual(["return", "frustration"].map((move) => [255, 100, 0].map((n) => fond(move, n))), [[255, 100, 0], [0, 155, 255]].map((row) => row.map((n) => fond("return", n))), "one by friendship, the other by the lack of it");
  assert.ok(fond("return", 255) > 2 * fond("return", 100) && fond("return", 0) > 0);
  const heavy = (foe) => power("low_kick", (d) => { d.it.stats = [...tank(duel(["splash"])).it.stats]; }, { foe });
  assert.ok(heavy("snorlax") > 4 * heavy("rattata"), "Low Kick by weight");
  for (const move of ["flail", "reversal"]) assert.ok(power(move, ({ me }) => { me.hp = 1; }) > 7 * power(move), move);
  const sizes = new Set(Array.from({ length: 100 }, (_, n) => /震級 (\d+)！/.exec(says(tank(duel(["magnitude"], { foeMoves: ["splash"] })), "magnitude", () => n))[1]));
  assert.deepEqual([...sizes], ["4", "5", "6", "7", "8", "9", "10"]);
  const gifts = new Set(Array.from({ length: 300 }, (_, seed) => { const d = duel(["present"], { foeMoves: ["splash"] }); d.it.hp = 100; const rand16 = lcg(seed); says(d, "present", rand16); return Math.sign(d.it.hp - 100); }));
  assert.deepEqual([...gifts].sort(), [-1, 0, 1], "Present hurts, misses or heals");
  const hidden = (ivs) => { const d = duel(["hidden_power"], { foe: "gengar", foeMoves: ["splash"] }); d.me.mon = { ...d.me.mon, ivs }; return hitOf(d.turn("hidden_power")).effect; };
  assert.deepEqual([hidden([31, 31, 31, 31, 31, 31]), hidden([30, 30, 30, 30, 30, 30]), hidden([31, 31, 30, 30, 30, 31])], [2, 0, 1], "dark, fighting and electric");
  const eat = duel(["dream_eater"], { foeMoves: ["splash"] });
  eat.me.hp = 50;
  assert.match(says(eat, "dream_eater"), FAILED);
  ail(eat.it, "sleep", 9);
  assert.match(says(eat, "dream_eater"), /吸取了對手的體力！/);
  assert.ok(eat.me.hp > 50);
  const wall = duel(["brick_break"], { foeMoves: ["splash"] });
  wall.battle.foe.fx.reflect = { turns: 5 };
  assert.match(says(wall, "brick_break"), /對手的反射壁消失了！/);
});

test("Stockpile, Swallow, Spit Up and Bide", () => {
  const d = tank(duel(["stockpile", "swallow", "spit_up", "splash"], { foeMoves: ["splash"] })), full = d.me.stats[0];
  assert.match(says(d, "swallow"), FAILED); assert.match(says(d, "spit_up"), FAILED);
  for (let n = 1; n <= 3; n++) assert.match(says(d, "stockpile"), new RegExp(`蓄力了 ${n} 次`));
  assert.match(says(d, "stockpile"), FAILED);
  const three = hitOf(d.turn("spit_up")).damage;
  d.turn("stockpile");
  assert.ok(Math.abs(three - 3 * hitOf(d.turn("spit_up")).damage) <= 8);
  for (const [n, part] of [[1, 4], [2, 2], [3, 1]]) {
    d.me.hp = 1; d.me.now.stock = n;
    d.turn("swallow");
    assert.equal(d.me.hp, Math.min(full, 1 + Math.floor(full / part)));
  }
  const bide = tank(duel(["bide", "splash"], { foeMoves: ["tackle"] })), hits = [];
  assert.match(says(bide, "bide"), /使出了 忍耐！\n卡比獸 正在忍耐！/);
  hits.push(bide.me.hp);
  assert.deepEqual(B.movesOf(bide.battle), [id("bide")]);
  assert.match(says(bide, "bide"), /正在忍耐！/);
  const before = bide.it.hp, text = says(bide, "bide");
  assert.match(text, /釋放了忍耐的力量！/);
  assert.ok(before - bide.it.hp >= 2 * 2 * (full - hits[0]), "twice what it took");
  assert.deepEqual([bide.me.pp[0], B.lockedIn(bide.battle)], [9, undefined]);
  const calm = duel(["bide"], { foeMoves: ["splash"] });
  calm.turn("bide"); calm.turn("bide");
  assert.match(says(calm, "bide"), FAILED, "nothing to give back");
});

test("Protect, Detect and Endure hold for one turn, less often in a row, and not against everything", () => {
  for (const move of ["protect", "detect"]) {
    const d = duel([move], { foeMoves: ["tackle"] });
    assert.match(says(d, move), /對手的 卡比獸 使出了 撞擊！\n卡比獸 保護了自己！/, move);
    assert.equal(d.me.hp, d.me.stats[0]);
    assert.match(says(d, move, () => 0xFFFF), FAILED, "half as likely the second time");
    assert.match(says(d, move, () => 0xFFFF), /擺出了保護自己的架勢/, "and new after that");
  }
  const own = duel(["protect"], { foeMoves: ["swords_dance"] });
  own.turn("protect");
  assert.equal(own.it.stages[1], 2);
  const kick = duel(["jump_kick"], { mine: "shuckle", foe: "ninjask", foeMoves: ["protect"] });
  assert.match(says(kick, "jump_kick"), /保護了自己！\n壺壺 勁頭過猛，撞到了地面！/);
  const hold = duel(["endure"], { mine: "zubat", level: 5, foeMoves: ["earthquake", "tackle"] });
  assert.match(says(hold, "endure"), /超音蝠 挺住了攻擊！/);
  assert.equal(hold.me.hp, 1);
});

test("walls, Safeguard and Mist stand for five turns", () => {
  const taken = (theirs, wall) => { const d = duel(["splash"], { foeMoves: [theirs] }); if (wall) d.battle.mine.fx[wall] = { turns: 5 }; return hitOf(d.turn("splash"), "foe").damage; };
  for (const [move, theirs, other] of [["reflect", "body_slam", "surf"], ["light_screen", "surf", "body_slam"]]) {
    assert.ok(Math.abs(taken(theirs, move) - taken(theirs) / 2) <= 2 && taken(other, move) === taken(other), move);
  }
  for (const [move, starts, ends] of [["reflect", "物理攻擊", "反射壁消失"], ["light_screen", "特殊攻擊", "光牆消失"], ["safeguard", "神秘之幕", "神秘守護消失"], ["mist", "白霧包圍", "白霧散去"]]) {
    const d = duel([move, "splash"], { foeMoves: ["splash"] });
    assert.match(says(d, move), new RegExp(starts), move);
    assert.match(says(d, move), FAILED);
    d.turn("splash"); d.turn("splash");
    assert.match(says(d, "splash"), new RegExp(ends), move);
    assert.deepEqual(d.battle.mine.fx, {});
  }
  const held = (move, theirs) => { const d = duel([move], { mine: "ninjask", foeMoves: [theirs] }); return [says(d, move, LUCKY), d.me]; };
  let [text, me] = held("safeguard", "stun_spore");
  assert.ok(/神秘守護的保護/.test(held("safeguard", "toxic")[0]) || me.status === null, text);
  assert.equal(held("safeguard", "thunder")[1].status, null, "nor by an attack");
  [text, me] = held("mist", "growl");
  assert.match(text, /白霧的保護/);
  assert.deepEqual([me.stages, held("mist", "icy_wind")[1].stages], [stagesOf([]), stagesOf([])]);
});

test("a substitute takes the hits and keeps most moves away", () => {
  const d = duel(["substitute", "splash"], { mine: "mewtwo", foeMoves: ["tackle"] }), full = d.me.stats[0];
  assert.match(says(d, "substitute"), /製造了替身！[^]*的替身承受了攻擊！/);
  assert.equal(d.me.hp, full - Math.floor(full / 4));
  assert.match(says(d, "substitute"), FAILED);
  d.me.now.sub = { hp: 1 };
  assert.match(says(d, "splash"), /的替身消失了！/);
  assert.equal(d.me.hp, full - Math.floor(full / 4), "nothing gets past it");
  const behind = (move, prepare = () => {}) => { const s = duel([move], { foeMoves: ["splash"] }); s.turn(null); s.it.now.sub = { hp: 50 }; prepare(s); return says(s, move, LUCKY); };
  for (const move of ["growl", "toxic", "leech_seed", "confuse_ray", "mean_look", "yawn", "pain_split", "mimic", "lock_on"]) assert.match(behind(move), FAILED, move);
  for (const move of ["taunt", "torment", "disable", "encore", "spite", "foresight", "role_play"]) assert.doesNotMatch(behind(move, ({ it }) => { it.ability = "sturdy"; }), FAILED, move);
  const weak = duel(["substitute"], { foeMoves: ["splash"] });
  weak.me.hp = Math.floor(weak.me.stats[0] / 4);
  assert.match(says(weak, "substitute"), FAILED);
});

test("what drains, waits or counts down", () => {
  const seed = duel(["leech_seed"], { foeMoves: ["splash"] }), eighth = Math.floor(seed.it.stats[0] / 8);
  seed.me.hp = 10;
  assert.match(says(seed, "leech_seed"), /對手的 卡比獸 被種下了種子！\n對手的 卡比獸 的體力被寄生種子奪走了！/);
  assert.deepEqual([seed.it.hp, seed.me.hp], [seed.it.stats[0] - eighth, 10 + eighth]);
  assert.match(says(seed, "leech_seed"), FAILED);
  assert.match(says(duel(["leech_seed"], { foe: "vileplume" }), "leech_seed"), /沒有效果/);
  const spin = duel(["rapid_spin"], { foeMoves: ["splash"] });
  spin.me.now.seed = {}; spin.battle.mine.fx.spikes = 2;
  assert.match(says(spin, "rapid_spin"), /擺脫了寄生種子！\n我方腳下的撒菱消失了！/);
  const yawn = duel(["yawn", "splash"], { foeMoves: ["splash"] });
  assert.match(says(yawn, "yawn"), /開始想睡了/);
  assert.match(says(yawn, "splash"), /對手的 卡比獸 睡著了！/);
  const wish = duel(["wish", "splash"], { foeMoves: ["splash"] });
  wish.me.hp = 1;
  assert.match(says(wish, "wish"), /許下了願望/);
  assert.match(says(wish, "wish"), /失敗了！[^]*體力回復了！/);
  assert.equal(wish.me.hp, 1 + Math.floor(wish.me.stats[0] / 2));
  const root = duel(["ingrain", "splash"], { foeMoves: ["splash"] });
  root.me.hp = 1;
  root.turn("ingrain");
  assert.equal(root.me.hp, 1 + Math.floor(root.me.stats[0] / 16));
  assert.match(B.heldBy(root.battle), /扎了根/);
  const song = teams(["perish_song", "splash"]);
  assert.match(says(song, "perish_song"), /三回合後都會倒下！[^]*的滅亡計數變成 3 了！/);
  assert.match(says(song, "perish_song"), FAILED);
  song.turn("splash");
  assert.match(says(song, "splash"), /卡比獸 的滅亡時刻到了！[^]*倒下了！/);
  assert.deepEqual([song.me.hp, song.it.hp], [0, 0]);
  const hex = duel(["curse"], { mine: "gengar", foeMoves: ["splash"] });
  assert.match(says(hex, "curse"), /對手的 卡比獸 被下了詛咒！\n耿鬼 削減了自己的體力！[^]*對手的 卡比獸 正受到詛咒！/);
  assert.deepEqual([hex.me.hp, hex.it.hp], [Math.ceil(hex.me.stats[0] / 2), hex.it.stats[0] - Math.floor(hex.it.stats[0] / 4)]);
});

test("moves that keep the other from doing as it likes", () => {
  const mine = (theirs, moves = ["tackle", "growl"], more = {}) => { const d = duel(moves, { mine: "ninjask", foeMoves: [theirs], ...more }); return { ...d, can: () => B.movesOf(d.battle).map((move) => MOVES[move]) }; };
  const disable = mine("disable");
  assert.match(says(disable, "tackle"), /鐵面忍者 的 撞擊 被封住了！/);
  assert.deepEqual([disable.can(), B.barredBy(disable.battle, id("tackle")), B.barredBy(disable.battle, id("growl"))], [["growl"], "這招被封住了", null]);
  disable.it.mon.moves = [id("splash")];
  const back = Array.from({ length: 5 }, () => says(disable, "growl")).join("\n");
  assert.match(back, /被封住的招式能用了/);
  assert.equal(disable.can().length, 2);
  const encore = mine("encore");
  assert.match(says(encore, "growl"), /接受了鼓掌/);
  assert.deepEqual(encore.can(), ["growl"]);
  const slow = duel(["encore"], { mine: "ninjask", foeMoves: ["tackle", "growl"] });
  slow.it.now.last = id("growl");
  assert.equal(MOVES[hitOf(slow.turn("encore"), "foe").move], "growl", "at once, whatever was picked");
  const taunt = mine("taunt");
  taunt.turn("growl");
  assert.deepEqual(taunt.can(), ["tackle"]);
  assert.match(Array.from({ length: 2 }, () => says(taunt, "tackle")).join(), /不再受到挑釁/);
  const late = duel(["taunt"], { mine: "ninjask", foeMoves: ["growl"] });
  assert.match(says(late, "taunt"), /對手的 卡比獸 無法使出 叫聲！/);
  const torment = mine("torment");
  torment.turn("tackle");
  assert.deepEqual(torment.can(), ["growl"]);
  torment.turn("growl");
  assert.deepEqual(torment.can(), ["tackle"]);
  const seal = mine("imprison", ["imprison", "growl"]);
  assert.match(says(seal, "growl"), /封印了對手也會的招式/);
  assert.deepEqual(seal.can(), ["growl"]);
  assert.match(says(duel(["imprison"], { foeMoves: ["splash"] }), "imprison"), FAILED);
  const spite = mine("spite");
  spite.turn("tackle");
  assert.equal(spite.me.pp[0], 35 - 1 - 2);
  const spent = duel(["tackle"], { foe: "ninjask", foeMoves: ["spite"] });
  spent.me.now.last = id("tackle"); spent.me.pp = [2];
  assert.match(says(spent, "tackle"), /撞擊 已經沒有 PP 了！/);
  for (const move of ["mean_look", "block", "spider_web"]) { const d = mine(move); assert.match(says(d, "tackle"), /無法逃走了/); assert.match(B.heldBy(d.battle), /無法逃走/, move); }
  const her = mon("snorlax", 50, ["attract"], { pid: 0 }), him = mon("snorlax", 50, ["tackle"], { pid: 0xFE }), pair = (a, b) => { const battle = B.openBattle([a], [b]); return told(battle, () => B.takeTurn(battle, { move: id("attract") }, () => 0)); };
  const [first, second] = [G.genderOf(her), G.genderOf(him)];
  assert.notEqual(first, second);
  const text = Array.from({ length: 2 }, () => pair(her, him)).join();
  assert.match(text, /對手的 卡比獸 著迷了！/);
  assert.match(pair(her, her), FAILED);
  const love = duel(["attract"], { mine: "ninjask", foeMoves: ["tackle"] });
  love.it.now.love = {};
  assert.match(says(love, null, () => 0), /對手的 卡比獸 正對對手著迷！\n對手的 卡比獸 因為著迷而無法使出招式！/);
});

test("moves that take others along", () => {
  const bond = duel(["destiny_bond", "splash"], { mine: "ninjask", foeMoves: ["tackle"] });
  bond.me.hp = 1;
  assert.match(says(bond, "destiny_bond"), /鐵面忍者 倒下了！[^]*對手的 卡比獸 被拖著一起倒下了！/);
  assert.equal(bond.it.hp, 0);
  const grudge = duel(["grudge"], { mine: "ninjask", foeMoves: ["tackle"] });
  grudge.me.hp = 1;
  assert.match(says(grudge, "grudge"), /怨念讓 對手的 卡比獸 的 撞擊 沒有 PP 了！/);
  assert.equal(grudge.it.pp[0], 0);
  const memento = duel(["memento"], { foeMoves: ["splash"] });
  assert.match(says(memento, "memento"), /耗盡了自己的體力！/);
  assert.deepEqual([memento.me.hp, memento.it.stages], [0, stagesOf([-2, 0, 0, -2])]);
  const split = duel(["pain_split"], { foeMoves: ["splash"] });
  split.me.hp = 10;
  const half = Math.floor((10 + split.it.hp) / 2);
  assert.match(says(split, "pain_split"), new RegExp(`平分了體力，剩下 ${half} 點`));
  assert.deepEqual([split.me.hp, split.it.hp], [half, half]);
});

test("moves that change who is out, and what waits for them", () => {
  for (const move of ["roar", "whirlwind"]) {
    const d = teams([move, "splash"]);
    assert.match(says(d, move), /對手的 .* 被拖進了戰鬥！/, move);
    assert.ok(d.battle.foe.out > 0);
    assert.match(says(duel([move], { foeMoves: ["splash"] }), move), FAILED, "nobody else");
    const mine = teams(["splash"], [move]);
    mine.turn("splash");
    assert.ok(mine.battle.mine.out > 0, "yours, too");
  }
  const spikes = teams(["spikes", "roar", "splash"]);
  for (let i = 0; i < 3; i++) assert.match(says(spikes, "spikes"), /腳下散落著撒菱/);
  assert.match(says(spikes, "spikes"), FAILED);
  assert.match(says(spikes, "roar"), /對手的 .* 受到了撒菱的傷害！/);
  const next = spikes.battle.foe.team[spikes.battle.foe.out];
  assert.equal(next.hp, next.stats[0] - Math.floor(next.stats[0] / 4));
  const last = teams(["tackle"]);
  last.battle.foe.fx.spikes = 1; last.it.hp = 1; last.battle.foe.team[1].hp = 1;
  last.turn("tackle");
  assert.equal(last.battle.foe.out, 2, "one that falls to them as it comes in is followed by the next");
  const pass = teams(["baton_pass", "swords_dance"], ["growl"]);
  Object.assign(pass.me, { confused: 4 }); pass.me.stages[1] = 4; pass.me.now.sub = { hp: 9 }; pass.me.now.stock = 2;
  assert.ok(B.passesOn(pass.battle, id("baton_pass")) && !B.passesOn(pass.battle, id("swords_dance")));
  B.takeTurn(pass.battle, { move: id("baton_pass"), to: 2 }, LUCKY);
  const heir = pass.battle.mine.team[2];
  assert.deepEqual([pass.battle.mine.out, heir.stages[1], heir.confused, heir.now.sub, heir.now.stock], [2, 4, 3, { hp: 9 }, undefined]);
  assert.deepEqual([pass.me.stages, pass.me.confused], [stagesOf([]), 0]);
  assert.match(says(duel(["baton_pass"], { foeMoves: ["splash"] }), "baton_pass"), FAILED);
  const theirs = teams(["splash"], ["baton_pass"]);
  theirs.turn("splash");
  assert.equal(theirs.battle.foe.out, 1);
});

test("moves that become others, for this battle only", () => {
  const before = mon("ditto", 50, ["transform"]), battle = B.openBattle([before, mon("snorlax", 50, ["splash"])], [mon("swampert", 50, ["surf", "protect"])]), [me] = battle.mine.team, [it] = battle.foe.team;
  it.stages[1] = 2;
  const { stats } = me, text = told(battle, () => B.takeTurn(battle, { move: id("transform") }, () => 1));
  assert.match(text, /百變怪 變身成了 巨沼怪！/);
  assert.deepEqual([me.mon.species, me.mon.moves, me.pp, me.stats, me.types, me.stages, me.ability], ["swampert", it.mon.moves, [5, 5], [stats[0], ...it.stats.slice(1)], it.types, it.stages, it.ability]);
  B.takeTurn(battle, { move: id("surf") }, () => 1);
  B.takeTurn(battle, { to: 1 }, ALWAYS);
  assert.deepEqual([me.mon, me.pp, me.stats, me.types], [before, [9], stats, ["normal"]], "itself again");
  assert.deepEqual(before.moves, [id("transform")]);
  const mimic = duel(["mimic", "tackle"], { foeMoves: ["recover", "surf"] });
  assert.match(says(mimic, "mimic", () => 1), /學會了 自我再生！|但是失敗了/);
  const copy = duel(["mimic", "tackle"], { mine: "shuckle", foeMoves: ["surf"] });
  assert.match(says(copy, "mimic"), /壺壺 學會了 衝浪！/);
  assert.deepEqual([copy.me.mon.moves, copy.me.pp], [[id("surf"), id("tackle")], [5, 35]]);
  const sketch = duel(["sketch"], { mine: "shuckle", foeMoves: ["surf"] });
  assert.match(says(sketch, "sketch"), /學會了 衝浪！/);
  assert.deepEqual([sketch.me.mon.moves, sketch.me.pp], [[id("surf")], [15]]);
  const calls = (move, theirs, more) => { const d = duel([move], { mine: "shuckle", foeMoves: [theirs], ...more }); return (more?.prepare?.(d), d.turn(move, more?.rand16)).filter(({ by, move: used }) => by === "mine" && used !== undefined).map(({ move: used }) => MOVES[used]); };
  assert.deepEqual([calls("mirror_move", "surf"), calls("mirror_move", "splash"), calls("nature_power", "splash")], [["mirror_move", "surf"], ["mirror_move"], ["nature_power", "swift"]]);
  const called = new Set(Array.from({ length: 300 }, (_, seed) => calls("metronome", "splash", { rand16: lcg(seed) })[1]));
  assert.ok(called.size > 100 && !called.has("metronome") && !called.has(undefined));
  const talk = duel(["sleep_talk", "surf"], { foeMoves: ["splash"] });
  assert.match(says(talk, "sleep_talk"), FAILED);
  ail(talk.me, "sleep", 3);
  assert.match(says(talk, "sleep_talk"), /正在呼呼大睡！\n卡比獸 使出了 夢話！\n卡比獸 使出了 衝浪！/);
  assert.deepEqual(talk.me.pp, [8, 15], "only Sleep Talk's PP");
  const assist = B.openBattle([mon("snorlax", 50, ["assist"]), mon("snorlax", 50, ["surf"])], [mon("snorlax", 50, ["splash"])]);
  assert.match(told(assist, () => B.takeTurn(assist, { move: id("assist") }, ALWAYS)), /使出了 借助！\n卡比獸 使出了 衝浪！/);
  const coat = duel(["magic_coat"], { foeMoves: ["toxic"] });
  assert.match(says(coat, "magic_coat"), /把招式反彈了回去！[^]*對手的 卡比獸 中了劇毒！/);
  const snatch = duel(["snatch"], { foeMoves: ["swords_dance"] });
  assert.match(says(snatch, "snatch"), /卡比獸 搶走了對手的招式！/);
  assert.deepEqual([snatch.me.stages[1], snatch.it.stages[1]], [2, 0]);
  const types = duel(["conversion", "surf"], { foeMoves: ["splash"] });
  assert.match(says(types, "conversion"), /變成了水屬性！/);
  assert.match(says(duel(["conversion", "curse"], { mine: "shuckle", foeMoves: ["splash"] }), "conversion"), /變成了一般屬性！/, "Curse has no type to turn into");
  const second = duel(["conversion_2"], { mine: "shuckle", foeMoves: ["surf"] });
  assert.match(says(second, "conversion_2"), /變成了(水|草|龍)屬性！/);
  assert.match(says(duel(["camouflage"], { mine: "shuckle", foeMoves: ["splash"] }), "camouflage"), /變成了一般屬性！/);
  const swap = duel(["skill_swap"], { mine: "ninjask", foe: "swampert", foeMoves: ["splash"], foeHas: "torrent" }), had = swap.me.ability;
  assert.match(says(swap, "skill_swap"), /特性變成了 激流！/);
  assert.deepEqual([swap.me.ability, swap.it.ability], ["torrent", had]);
  swap.it.ability = "wonder_guard";
  assert.match(says(swap, "skill_swap"), FAILED);
  const role = duel(["role_play"], { mine: "ninjask", foe: "swampert", foeMoves: ["splash"], foeHas: "torrent" });
  assert.match(says(role, "role_play"), /特性變成了 激流！/);
});

test("the rest of the moves", () => {
  const bell = (move) => { const d = teams([move]); ail(d.me, "burn"); ail(d.battle.mine.team[1], "sleep", 3); assert.match(says(d, move), /狀態都恢復正常了/); return d.battle.mine.team.map(({ status }) => status); };
  assert.deepEqual([bell("heal_bell"), bell("aromatherapy")], [[null, null, null], [null, null, null]]);
  const refresh = duel(["refresh"], { foeMoves: ["splash"] });
  assert.match(says(refresh, "refresh"), FAILED);
  ail(refresh.me, "toxic");
  assert.match(says(refresh, "refresh"), /的狀態恢復正常了/);
  const crits = duel(["focus_energy", "slash"], { foeMoves: ["splash"] });
  crits.turn("focus_energy");
  assert.ok(hitOf(crits.turn("slash", () => 2)).crit, "one in three with Slash");
  const lock = duel(["lock_on", "zap_cannon"], { foeMoves: ["splash"] });
  lock.turn("lock_on");
  assert.equal(hitOf(lock.turn("zap_cannon", () => 99)).missed, false);
  for (const move of ["foresight", "odor_sleuth"]) {
    const d = duel([move, "tackle"], { foe: "gengar", foeMoves: ["splash"] });
    assert.match(says(d, move), /被識破了/);
    assert.equal(hitOf(d.turn("tackle")).effect, 1, move);
  }
  const damage = (move, prepare) => { const d = tank(duel([move], { foeMoves: ["splash"] })); prepare(d); return hitOf(d.turn(move, () => 14)).damage; };
  assert.ok(Math.abs(damage("thunderbolt", ({ it }) => { it.now.mud = {}; }) - damage("thunderbolt", () => {}) / 2) <= 2);
  assert.ok(Math.abs(damage("ember", ({ me }) => { me.now.wet = {}; }) - damage("ember", () => {}) / 2) <= 2);
  assert.ok(Math.abs(damage("thunderbolt", ({ me }) => { me.now.charged = { turns: 2 }; }) - 2 * damage("thunderbolt", () => {})) <= 2);
  for (const [move, line] of [["mud_sport", /電屬性招式的威力減弱了/], ["water_sport", /火屬性招式的威力減弱了/], ["charge", /開始充電了/], ["follow_me", /引人注目/], ["splash", /什麼也沒有發生/],
    ["teleport", FAILED], ["helping_hand", FAILED], ["trick", FAILED], ["recycle", FAILED]]) assert.match(says(duel([move], { foeMoves: ["splash"] }), move), line, move);
});

// Every ability a Pokémon can have that does nothing in a battle one against one, with a trainer.
const IDLE = {
  run_away: "nobody runs from a trainer", pickup: "finds items after a battle", stench: "keeps wild Pokémon away", illuminate: "draws wild Pokémon",
  lightning_rod: "draws moves from a partner",
};
const HAS = [...new Set(Object.values(GROWTH).flatMap(({ abilities }) => abilities))].filter((ability) => ability && ability !== "none"), tried = new Set();
/** A duel in which one of the two, yours with `mine`, has this ability. */
const having = (ability, moves, { mine = false, ...more } = {}) => { tried.add(ability); return duel(moves, { foeMoves: ["splash"], ...more, [mine ? "mineHas" : "foeHas"]: ability }); };
const nameOf = (ability) => ABILITY_NAMES[ability];
/** What the first hit of a duel does, at the same roll. */
const hurtBy = (d, move, prepare = () => {}) => { tank(d); prepare(d); return hitOf(d.turn(move, () => 14)).damage; };
const ratio = (name, more, less, times) => assert.ok(Math.abs(more - times * less) <= 5, `${name}: ${more} is not ${times} × ${less}`);

test("abilities that change damage, accuracy and speed", () => {
  const compare = (ability, move, times, { prepare, mine = false } = {}) => ratio(ability, hurtBy(having(ability, [move], { mine }), move, prepare), hurtBy(duel([move], { foeMoves: ["splash"] }), move, prepare), times);
  for (const [ability, move] of [["overgrow", "razor_leaf"], ["blaze", "flamethrower"], ["torrent", "surf"], ["swarm", "twineedle"]]) {
    compare(ability, move, 1.5, { mine: true, prepare: ({ me }) => { me.hp = Math.floor(me.stats[0] / 3); } });
    compare(ability, move, 1, { mine: true });
  }
  for (const ability of ["huge_power", "pure_power"]) { compare(ability, "body_slam", 2, { mine: true }); compare(ability, "surf", 1, { mine: true }); }
  compare("hustle", "body_slam", 1.5, { mine: true });
  compare("guts", "body_slam", 1.5, { mine: true, prepare: ({ me }) => ail(me, "poison") });
  compare("guts", "body_slam", 3, { mine: true, prepare: ({ me }) => ail(me, "burn") });
  compare("marvel_scale", "body_slam", 1 / 1.5, { prepare: ({ it }) => ail(it, "poison") });
  for (const move of ["flamethrower", "ice_beam"]) compare("thick_fat", move, 0.5);
  for (const [ability, other] of [["plus", "minus"], ["minus", "plus"]]) compare(ability, "surf", 1.5, { mine: true, prepare: ({ me, it }) => { it.ability = me.ability ? other : null; } });
  for (const ability of ["battle_armor", "shell_armor"]) { const d = having(ability, ["slash"]); assert.ok(!hitOf(d.turn("slash", () => 7)).crit && hitOf(duel(["slash"], { foeMoves: ["splash"] }).turn("slash", () => 7)).crit, ability); }
  const hits = (d, move, roll) => !hitOf(d.turn(move, () => roll)).missed;
  assert.deepEqual([hits(having("compound_eyes", ["sing", "thunder"], { mine: true }), "thunder", 90), hits(duel(["thunder"]), "thunder", 90)], [true, false]);
  assert.deepEqual([hits(having("hustle", ["tackle"], { mine: true }), "tackle", 76), hits(having("hustle", ["surf"], { mine: true }), "surf", 90)], [false, true]);
  const veil = having("sand_veil", ["body_slam"], { foe: "blissey" });
  assert.equal(hits(veil, "body_slam", 85), true);
  veil.battle.weather = { kind: "sand", turns: 9 };
  assert.equal(hits(veil, "body_slam", 85), false);
  assert.ok(!veil.turn("body_slam", () => 85).some(({ what, on }) => what === "hurts" && on === "foe"), "nor does the storm hurt it");
  for (const [ability, kind] of [["swift_swim", "rain"], ["chlorophyll", "sun"]]) {
    const first = (weather) => { const d = having(ability, ["tackle"], { mine: true, foe: "swampert" }); d.battle.weather = weather && { kind: weather, turns: 9 }; return d.turn("tackle").find(({ move }) => move !== undefined).by; };
    assert.deepEqual([first(null), first(kind)], ["foe", "mine"], ability);
  }
});

test("abilities that keep moves and ailments away, and say so", () => {
  const blocked = (ability, move, more) => { const d = having(ability, [move], more), hp = d.it.hp, text = says(d, move, () => 14); assert.match(text, new RegExp(`對手的 .* 的特性「${nameOf(ability)}」讓招式沒有效果！`), `${ability} ${move}`); assert.ok(d.it.hp >= hp && !d.it.status, move); return d; };
  for (const move of ["growl", "roar", "sing", "supersonic", "screech", "uproar", "metal_sound", "grass_whistle", "hyper_voice"]) blocked("soundproof", move);
  const loud = having("soundproof", ["uproar"]);
  ail(loud.it, "sleep", 4);
  loud.me.now.lock = { move: id("uproar"), turns: 3, loud: true };
  assert.match(says(loud, "uproar"), /正在呼呼大睡！/, "nor does noise wake it");
  blocked("levitate", "earthquake");
  for (const [ability, move] of [["volt_absorb", "thunderbolt"], ["water_absorb", "surf"]]) {
    const d = having(ability, [move]);
    d.it.hp = 10;
    assert.match(says(d, move), /讓招式沒有效果！\n對手的 卡比獸 的體力回復了！/);
    assert.equal(d.it.hp, 10 + Math.floor(d.it.stats[0] / 4));
    blocked(ability, move);
  }
  assert.equal(having("volt_absorb", ["thunder_wave"]).turn("thunder_wave").find(({ ailment }) => ailment)?.ailment, "paralysis", "only attacks feed it");
  const fire = blocked("flash_fire", "will_o_wisp");
  assert.equal(fire.it.now.fire, true);
  const flames = (d) => { tank(d); d.me.hp = d.me.stats[0]; return hitOf(d.turn("splash", () => 14), "foe").damage; };
  const burning = having("flash_fire", ["ember", "splash"], { foeMoves: ["ember"] }), before = flames(burning);
  burning.turn("ember", () => 14);
  ratio("flash_fire", flames(burning), before, 1.5);
  for (const [move, foe, works] of [["body_slam", "snorlax", false], ["karate_chop", "snorlax", true], ["seismic_toss", "snorlax", true], ["dragon_rage", "snorlax", false], [null, "snorlax", true], ["toxic", "snorlax", true]]) {
    const d = having("wonder_guard", ["body_slam", "karate_chop", "seismic_toss", "dragon_rage", "toxic"], { foe }), text = says(d, move);
    assert.equal(!/讓招式沒有效果/.test(text), works, `Wonder Guard and ${move}`);
  }
  blocked("sturdy", "fissure");
  const cups = teams(["roar"]);
  tried.add("suction_cups"); cups.it.ability = "suction_cups";
  assert.match(says(cups, "roar"), /「吸盤」讓招式沒有效果/);
  assert.equal(cups.battle.foe.out, 0);
  blocked("damp", "explosion");
  assert.match(says(having("damp", ["explosion"], { mine: true }), "explosion"), /卡比獸 的特性「濕氣」讓招式沒有效果/, "nor its own");
  for (const [ability, moves] of Object.entries({ limber: ["thunder_wave"], immunity: ["toxic", "poison_powder"], insomnia: ["spore", "yawn"], vital_spirit: ["spore"], water_veil: ["will_o_wisp"], own_tempo: ["confuse_ray"],
    clear_body: ["growl", "sand_attack"], white_smoke: ["leer", "sweet_scent"], hyper_cutter: ["growl"], keen_eye: ["sand_attack"] })) for (const move of moves) assert.deepEqual(blocked(ability, move).it.stages, stagesOf([]), move);
  const him = having("oblivious", ["attract"]);
  him.it.mon = { ...him.it.mon, pid: 0xFE };
  assert.match(says(him, "attract"), /讓招式沒有效果/);
  for (const [ability, move] of [["limber", "body_slam"], ["immunity", "sludge_bomb"], ["water_veil", "flamethrower"], ["magma_armor", "ice_beam"], ["own_tempo", "dynamic_punch"], ["shield_dust", "thunderbolt"], ["shield_dust", "icy_wind"]]) {
    const d = having(ability, [move], { foe: "blissey" });
    d.me.stages[6] = 6;
    d.turn(move, LUCKY);
    assert.deepEqual([d.it.status, d.it.confused, d.it.stages], [null, 0, stagesOf([])], `${ability} ${move}`);
  }
  for (const ability of ["inner_focus", "shield_dust"]) assert.doesNotMatch(says(having(ability, ["fake_out"]), "fake_out", () => 1), /畏縮/, ability);
  const cured = having("immunity", ["splash"]);
  ail(cured.it, "poison");
  assert.match(says(cured, "splash"), /「免疫」發動了！\n對手的 卡比獸 的狀態恢復正常了！/);
  const graced = having("serene_grace", ["body_slam"], { mine: true, foe: "blissey" }), plain = duel(["body_slam"], { foe: "blissey", foeMoves: ["splash"] });
  for (const d of [graced, plain]) d.turn("body_slam", () => 50);
  assert.deepEqual([graced.it.status?.kind, plain.it.status], ["paralysis", null], "30% twice over");
  const hard = having("rock_head", ["double_edge"], { mine: true });
  assert.doesNotMatch(says(hard, "double_edge"), /反作用力/);
  assert.match(says(hard, null), /反作用力/, "but Struggle hurts");
});

test("abilities at work as one comes in, at the end of a turn and as it leaves", () => {
  const enters = (ability, prepare = () => {}, moves = ["splash"]) => { const d = having(ability, moves, { mine: true }); prepare(d); const out = B.onField(d.battle), rounds = B.opening(d.battle); return { ...d, text: B.beatsOf({ rounds, won: null, out }, "", () => 1).map(({ text }) => text).join("\n") }; };
  for (const [ability, kind, line] of [["drizzle", "rain", "開始下雨"], ["drought", "sun", "陽光變強"], ["sand_stream", "sand", "颳起了沙暴"]]) {
    const d = enters(ability);
    assert.match(d.text, new RegExp(`「${nameOf(ability)}」發動了！\n${line}`));
    for (let i = 0; i < 9; i++) d.turn("splash");
    assert.equal(d.battle.weather.kind, kind, "for good");
  }
  const cowed = enters("intimidate");
  assert.match(cowed.text, /「威嚇」發動了！\n對手的 卡比獸 的攻擊降低了！/);
  assert.equal(cowed.it.stages[1], -1);
  assert.match(enters("intimidate", ({ it }) => { it.ability = "clear_body"; }).text, /「恆淨之軀」發動了！/);
  const traced = enters("trace", ({ it }) => { it.ability = "levitate"; });
  assert.match(traced.text, /的特性變成了 飄浮！/);
  assert.equal(traced.me.ability, "levitate");
  for (const ability of ["cloud_nine", "air_lock"]) {
    const d = enters(ability);
    assert.match(d.text, new RegExp(`「${nameOf(ability)}」發動了`));
    d.battle.weather = { kind: "sand", turns: 3 };
    d.turn("splash");
    assert.equal(d.me.hp, d.me.stats[0], "the storm does nothing");
  }
  const cast = having("forecast", ["rain_dance", "sunny_day", "hail", "sandstorm"], { mine: true });
  cast.me.mon = { ...cast.me.mon, species: "castform" };
  assert.deepEqual(["rain_dance", "sunny_day", "hail", "sandstorm"].map((move) => { cast.turn(move); return cast.me.types[0]; }), ["water", "fire", "ice", "normal"]);

  const grow = having("speed_boost", ["splash"], { mine: true });
  grow.turn("splash"); grow.turn("splash");
  assert.equal(grow.me.stages[3], 2);
  const shed = having("shed_skin", ["splash"], { mine: true });
  ail(shed.me, "burn");
  assert.match(says(shed, "splash", () => 2), /「蛻皮」發動了！\n卡比獸 的狀態恢復正常了！/);
  const dish = having("rain_dish", ["rain_dance"], { mine: true });
  dish.me.hp = 1;
  dish.turn("rain_dance");
  assert.equal(dish.me.hp, 1 + Math.floor(dish.me.stats[0] / 16));
  const lazy = having("truant", ["tackle"], { mine: true }), acts = [0, 1, 2, 3].map(() => /正在偷懶！/.test(says(lazy, "tackle")));
  assert.deepEqual(acts, [false, true, false, true]);
  const early = (ability) => { const d = having(ability, ["splash"], { mine: true }); ail(d.me, "sleep", 4); let n = 0; while (d.me.status) { d.turn("splash"); n++; } return n; };
  assert.deepEqual([early("early_bird"), early("run_away")], [2, 4]);
  const care = teams(["splash"]);
  tried.add("natural_cure"); care.me.ability = "natural_cure"; ail(care.me, "toxic");
  B.takeTurn(care.battle, { to: 1 }, ALWAYS);
  assert.equal(care.me.status, null);
  const press = having("pressure", ["tackle", "swords_dance"]);
  press.turn("tackle"); press.turn("swords_dance");
  assert.deepEqual(press.me.pp, [33, 29]);
  const held = (ability, mine = "snorlax", has = null) => { const d = having(ability, ["splash"]); d.me.types = monTypes(mine); d.me.ability = has; return B.heldBy(d.battle); };
  assert.match(held("shadow_tag"), /對手的特性「踩影」讓牠無法替換/);
  assert.deepEqual([held("arena_trap"), held("arena_trap", "pidgeot"), held("arena_trap", "snorlax", "levitate"), held("magnet_pull"), held("magnet_pull", "steelix")].map(Boolean), [true, false, false, false, true]);
});

test("abilities that answer a hit", () => {
  const touch = (ability, move = "tackle", roll = 2, more = {}) => { const d = having(ability, [move], more); return { ...d, text: says(d, move, () => roll) }; };
  for (const [ability, kind] of [["poison_point", "poison"], ["static", "paralysis"], ["flame_body", "burn"]]) {
    assert.equal(touch(ability).me.status.kind, kind);
    assert.deepEqual([touch(ability, "tackle", 1).me.status, touch(ability, "swift").me.status], [null, null], "one in three, and by touch alone");
  }
  assert.ok(["sleep", "poison", "paralysis"].includes(touch("effect_spore", "tackle", 9).me.status.kind));
  const rough = touch("rough_skin");
  assert.match(rough.text, /「粗糙皮膚」發動了！\n卡比獸 碰到粗糙的皮膚受了傷！/);
  assert.equal(rough.me.hp, rough.me.stats[0] - Math.floor(rough.me.stats[0] / 16));
  const charm = having("cute_charm", ["tackle"]);
  charm.it.mon = { ...charm.it.mon, pid: 0xFE };
  assert.match(says(charm, "tackle", () => 2), /卡比獸 著迷了！/);
  assert.deepEqual(touch("color_change", "surf").it.types, ["water"]);
  assert.match(touch("color_change", "surf").text, /變成了水屬性！/);
  const share = having("synchronize", ["toxic"]);
  assert.match(says(share, "toxic"), /對手的 卡比獸 中了劇毒！\n對手的 卡比獸 的特性「同步」發動了！\n卡比獸 中毒了！/);
  const ooze = having("liquid_ooze", ["giga_drain", "leech_seed"]);
  assert.match(says(ooze, "giga_drain"), /「污泥漿」發動了！\n卡比獸 吸到了污泥漿！/);
  assert.ok(ooze.me.hp < ooze.me.stats[0]);
  const { hp } = ooze.me;
  ooze.turn("leech_seed");
  assert.ok(ooze.me.hp < hp);
});

/** A duel in which yours holds `item`, and the foe `foeItem`. */
const holding = (item, moves, { foeItem = null, ...more } = {}) => { const d = duel(moves, { foeMoves: ["splash"], ...more }); d.me.item = item; d.me.mon.item = item; d.it.item = foeItem; d.it.mon.item = foeItem; return d; };

test("held items that change damage", () => {
  const compare = (item, move, times, { on = "me", ...more } = {}) => ratio(`${item} ${move}`,
    hurtBy(holding(on === "me" ? item : null, [move], { ...more, foeItem: on === "it" ? item : null }), move), hurtBy(holding(null, [move], more), move), times);
  for (const [item, move, not] of [["silk_scarf", "body_slam", "surf"], ["charcoal", "flamethrower", "surf"], ["mystic_water", "surf", "flamethrower"], ["miracle_seed", "razor_leaf", "surf"], ["magnet", "thunderbolt", "surf"],
    ["never_melt_ice", "ice_beam", "surf"], ["black_belt", "cross_chop", "surf"], ["poison_barb", "sludge_bomb", "surf"], ["soft_sand", "earthquake", "surf"], ["sharp_beak", "drill_peck", "surf"], ["twisted_spoon", "psychic", "surf"],
    ["silver_powder", "megahorn", "surf"], ["hard_stone", "rock_slide", "surf"], ["dragon_fang", "dragon_claw", "surf"], ["black_glasses", "crunch", "surf"], ["metal_coat", "meteor_mash", "surf"]]) {
    compare(item, move, 1.1); compare(item, not, 1);
  }
  compare("spell_tag", "shadow_ball", 1.1, { foe: "blastoise" });
  compare("sea_incense", "surf", 1.05);
  compare("choice_band", "body_slam", 1.5); compare("choice_band", "surf", 1);
  for (const mine of ["latias", "latios"]) { compare("soul_dew", "psychic", 1.5, { mine }); compare("soul_dew", "body_slam", 1, { mine }); compare("soul_dew", "surf", 1 / 1.5, { on: "it", foe: mine }); }
  compare("soul_dew", "psychic", 1);
  compare("deep_sea_tooth", "surf", 2, { mine: "clamperl" }); compare("deep_sea_scale", "surf", 0.5, { on: "it", foe: "clamperl" });
  compare("light_ball", "thunderbolt", 2, { mine: "pikachu" }); compare("light_ball", "thunderbolt", 1, { mine: "raichu" });
  for (const mine of ["cubone", "marowak"]) compare("thick_club", "earthquake", 2, { mine });
  compare("metal_powder", "body_slam", 0.5, { on: "it", foe: "ditto" }); compare("metal_powder", "surf", 1, { on: "it", foe: "ditto" });
});

test("held items that change who goes first, who hits, and how hard", () => {
  const first = (d, luck) => d.turn(d.me.mon.moves.length ? MOVES[d.me.mon.moves[0]] : null, () => luck).find(({ move }) => move !== undefined).by;
  const slower = { mine: "shuckle", foe: "swampert" }, quicker = { mine: "swampert", foe: "marowak" };
  assert.deepEqual([first(holding("quick_claw", ["tackle"], slower), 0), first(holding("quick_claw", ["tackle"], slower), 13200), first(holding(null, ["tackle"], slower), 0)], ["mine", "foe", "foe"]);
  assert.equal(first(holding("quick_claw", ["tackle"], { ...slower, foeMoves: ["quick_attack"] }), 0), "foe", "priority still goes before it");
  assert.deepEqual([first(holding(null, ["tackle"], quicker), 0), first(holding("macho_brace", ["tackle"], quicker), 0)], ["mine", "foe"]);
  const hits = (item, roll) => !hitOf(holding(null, ["tackle"], { foeItem: item }).turn("tackle", () => roll)).missed; // tackle: 95%
  assert.deepEqual([hits(null, 88), hits("bright_powder", 88), hits("bright_powder", 84), hits("lax_incense", 91), hits("lax_incense", 88)], [true, false, true, false, true]);
  const crit = (item, roll, mine) => !!hitOf(holding(item, ["tackle"], { mine }).turn("tackle", () => roll)).crit;
  assert.deepEqual([crit(null, 7), crit("scope_lens", 7), crit("lucky_punch", 3, "chansey"), crit("lucky_punch", 3, "blissey"), crit("stick", 3, "farfetchd"), crit("stick", 3)], [false, true, true, false, true, false]);
  const band = holding(null, ["tackle"], { foeItem: "focus_band" });
  band.it.hp = 3;
  assert.match(told(band.battle, () => band.turn("tackle", () => 94)), /氣勢頭帶發揮了效果！\n.*挺住了攻擊！/);
  assert.equal(band.it.hp, 1);
  band.turn("tackle", () => 50);
  assert.equal(band.it.hp, 0, "nine times out of ten it doesn't");
  const rock = holding("kings_rock", ["tackle"], { mine: "swampert", foe: "shuckle", foeMoves: ["tackle"] });
  assert.match(told(rock.battle, () => rock.turn("tackle", () => 94)), /畏縮/);
  assert.doesNotMatch(told(rock.battle, () => rock.turn("tackle", () => 50)), /畏縮/);
  const bell = holding("shell_bell", ["body_slam"]);
  bell.me.hp = 1;
  const { damage } = hitOf(bell.turn("body_slam"));
  assert.equal(bell.me.hp, 1 + Math.floor(damage / 8));
});

test("Choice Band holds its user to one move until it leaves or loses the band", () => {
  const { battle, me, turn } = holding("choice_band", ["tackle", "surf"]);
  assert.deepEqual(B.movesOf(battle), [id("tackle"), id("surf")]);
  turn("surf");
  assert.deepEqual([B.movesOf(battle), B.barredBy(battle, id("tackle"))], [[id("surf")], "帶著講究頭帶，只能用同一招"]);
  me.pp[1] = 0;
  assert.deepEqual(B.movesOf(battle), [null], "Struggle once it has no PP");
  me.item = null;
  assert.deepEqual(B.movesOf(battle), [id("tackle")]);
  const two = B.openBattle([mon("snorlax", 50, ["tackle", "surf"], { item: "choice_band" }), mon("snorlax", 50, ["splash"])], [mon("shuckle", 50, ["splash"])]);
  for (const action of [{ move: id("surf") }, { to: 1 }, { to: 0 }]) B.takeTurn(two, action, ALWAYS);
  assert.equal(B.movesOf(two).length, 2);
});

test("Berry Juice, Leftovers and herbs work by themselves when they are needed, once", () => {
  const share = (n) => ({ me }) => { me.hp = Math.floor(me.stats[0] / n); };
  /** What a turn without damage does with it. */
  const after = (item, prepare, more) => { const d = holding(item, ["splash"], more); prepare(d); const { hp } = d.me, words = told(d.battle, () => d.turn("splash")); return { ...d, words, healed: d.me.hp - hp }; };
  for (const [item, much] of [["berry_juice", 20]]) {
    const d = after(item, share(2));
    assert.deepEqual([d.healed, d.me.item, d.me.ate], [much, null, true], item);
    assert.match(d.words, new RegExp(`${R.ITEMS[item].name}發揮了效果！\\n.*體力回復了`));
    assert.equal(after(item, ({ me }) => { me.hp = Math.floor(me.stats[0] / 2) + 1; }).healed, 0, "not above half");
  }
  const left = after("leftovers", share(2));
  assert.deepEqual([left.healed, left.me.item], [Math.floor(left.me.stats[0] / 16), "leftovers"], "never used up");
  const herb = holding(null, ["growl"], { foeItem: "white_herb" });
  assert.match(told(herb.battle, () => herb.turn("growl")), /白色香草發揮了效果！\n.*降低的能力恢復了！/);
  herb.turn("growl");
  assert.deepEqual([herb.it.stages[1], herb.it.item], [-1, null], "once");
  const love = holding(null, ["splash"], { foeItem: "mental_herb" });
  love.it.now.love = {};
  assert.match(told(love.battle, () => love.turn("splash")), /心靈香草發揮了效果！\n.*不再著迷了！/);
  const frightened = B.openBattle([mon("snorlax", 50, ["splash"], { item: "white_herb" })], [mon("snorlax", 50, ["splash"])]);
  frightened.foe.team[0].ability = "intimidate";
  B.opening(frightened);
  assert.deepEqual([frightened.mine.team[0].stages[1], frightened.mine.team[0].item], [0, null], "also as the battle starts");
});

test("moves that take, swap, knock off and find items", () => {
  const thief = holding(null, ["thief"], { foeItem: "leftovers" });
  assert.match(told(thief.battle, () => thief.turn("thief")), /搶走了吃剩的東西！/);
  assert.deepEqual([thief.me.item, thief.it.item], ["leftovers", null]);
  const full = holding("charcoal", ["thief"], { foeItem: "leftovers" }); full.turn("thief");
  assert.deepEqual([full.me.item, full.it.item], ["charcoal", "leftovers"], "not with full hands");
  const theirs = holding("leftovers", ["splash"], { foeMoves: ["thief"] }); theirs.turn("splash");
  assert.equal(theirs.me.item, "leftovers", "a trainer's Pokémon doesn't take yours");
  const knock = holding(null, ["knock_off", "trick"], { foeItem: "leftovers" });
  assert.match(told(knock.battle, () => knock.turn("knock_off")), /吃剩的東西被打落了！/);
  knock.me.item = "charcoal";
  assert.match(told(knock.battle, () => knock.turn("trick")), /但是失敗了！/, "nothing can be given to one that lost its own");
  const trick = holding("choice_band", ["trick", "surf"], { foeItem: "leftovers" });
  assert.match(told(trick.battle, () => trick.turn("trick")), /交換了道具，得到吃剩的東西！/);
  assert.deepEqual([trick.me.item, trick.it.item, B.movesOf(trick.battle).length], ["leftovers", "choice_band", 2]);
  for (const move of ["thief", "trick", "knock_off"]) {
    tried.add("sticky_hold");
    const d = holding(move === "trick" ? "charcoal" : null, [move], { foeItem: "leftovers", foeHas: "sticky_hold" });
    assert.match(told(d.battle, () => d.turn(move)), new RegExp(nameOf("sticky_hold")), move);
    assert.equal(d.it.item, "leftovers", move);
    const wall = holding(move === "trick" ? "charcoal" : null, [move], { foeItem: "leftovers" });
    wall.it.now.sub = { hp: 999 };
    wall.turn(move);
    assert.equal(wall.it.item, "leftovers", `${move} against a substitute`);
  }
  const again = holding("berry_juice", ["recycle"]);
  again.me.hp = 20;
  assert.match(told(again.battle, () => again.turn("recycle")), /但是失敗了！/);
  again.me.hp = again.me.stats[0];
  assert.match(told(again.battle, () => again.turn("recycle")), /找回了樹果汁！/);
  assert.deepEqual([again.me.item, again.me.ate], ["berry_juice", false]);
});

test("every held item with a use in battle has a rule, and the rest is for elsewhere", () => {
  const elsewhere = ["dragon_scale", "everstone", "exp_share", "lucky_egg", "soothe_bell", "up_grade"];
  assert.deepEqual([...Object.keys(B.HOLDS), ...elsewhere].sort(), Object.keys(R.ITEMS).filter((key) => R.ITEMS[key].kind === "攜帶道具").sort());
  const found = new Map(), rand16 = lcg(8), gear = Object.keys(R.ITEMS).filter((key) => R.ITEMS[key].gear);
  for (let i = 0; i < 40000; i++) { const key = R.randomItem(rand16); found.set(key, (found.get(key) ?? 0) + 1); }
  assert.deepEqual(gear.filter((key) => !found.has(key)), []);
  assert.ok(Math.abs(gear.reduce((n, key) => n + found.get(key), 0) / 40000 - 20 / 117) < 0.02, "a fifth of what is found");
  assert.deepEqual(L.LEAGUE.flatMap(({ party }) => party.map(({ item }) => item)).filter(Boolean), ["white_herb"]);
  const parties = () => [[mon("snorlax", 50, ["body_slam"], { item: "choice_band" })], [mon("snorlax", 50, ["body_slam"], { item: "berry_juice" })]], bare = parties().map((list) => list.map(({ item, ...rest }) => rest));
  assert.deepEqual(B.fight(...parties(), lcg(3)), B.fight(...bare, lcg(3)), "battles nobody steers don't count them");
});

test("a used-up item is gone after the battle, won or lost; one that was taken or knocked off is back", () => {
  const start = own(60), hold = (item) => ({ ...start, mons: { ...start.mons, 1: { ...start.mons[1], item } } });
  const settle = (item, change, won) => { const roster = hold(item), battle = L.startChallenge(roster, "roxanne"); Object.assign(battle.mine.team[0], change); return L.settleChallenge(roster, "roxanne", { ...battle, won }, env()).roster; };
  for (const won of [true, false]) {
    const eaten = settle("berry_juice", { item: null, ate: true }, won);
    assert.equal(eaten.mons[1].item, null);
    assert.ok(eaten.log.some(({ text }) => text.includes("用掉了攜帶的樹果汁")));
    assert.equal(settle("leftovers", { item: null, lost: true }, won).mons[1].item, "leftovers");
    assert.equal(settle("choice_band", { item: "berry_juice" }, won).mons[1].item, "choice_band", "nor is what it got by Trick yours");
  }
});

test("each of the 76 abilities either was tried above or has nothing to do here", () => {
  assert.equal(HAS.length, 76);
  assert.deepEqual(Object.keys(IDLE).filter((ability) => B.ABILITIES[ability]), []);
  assert.deepEqual([...Object.keys(B.ABILITIES), ...Object.keys(IDLE)].sort(), [...HAS].sort());
  assert.deepEqual(Object.keys(B.ABILITIES).filter((ability) => !tried.has(ability)), []);
});

test("random battles with every move there is end with everything in range and in words", () => {
  const items = Object.keys(R.ITEMS).filter(R.forBattle), held = [null, ...Object.keys(B.HOLDS)], used = new Set(), told = new Set(), seen = new Set();
  for (let seed = 1; seed <= 4000; seed++) {
    const rand16 = lcg(seed), any = (list) => list[rand16() % list.length];
    const pool = seed % 20 ? MOVES : ["spikes", "rapid_spin", "leech_seed", "spite", "tackle", "psychic"]; // which seldom meet
    const party = (n) => Array.from({ length: n }, () => mon(any(POKEDEX), 5 + rand16() % 60, [...new Set([any(pool), any(pool), any(pool), any(pool)])], { pid: rand16() * 0x10000 + rand16(), item: any(held) }));
    const parties = [party(3), party(3)], before = JSON.stringify(parties), battle = B.openBattle(...parties), start = B.opening(battle), stock = Object.fromEntries(items.map((item) => [item, 2]));
    let turns = 0;
    for (const { text } of B.beatsOf({ rounds: start, won: null, out: null }, "館主", () => 900)) assert.doesNotMatch(text, /undefined|null|NaN/);
    for (; B.wonBattle(battle) == null; turns++) {
      assert.ok(turns < 3000, `seed ${seed} never ends`);
      const { team, out } = battle.mine, bench = team.flatMap(({ hp }, at) => hp && at !== out ? [at] : []), forced = B.mustSwitch(battle), roll = rand16() % 10;
      const cures = items.flatMap((item) => stock[item] ? team.flatMap((_, to) => B.helps(battle, item, to) ? [{ item, to }] : []) : []);
      const action = forced || (roll === 0 && bench.length && !B.heldBy(battle)) ? { to: any(bench) } : roll === 1 && cures.length && B.lockedIn(battle) == null ? any(cures) : { move: any(B.movesOf(battle)) };
      if (action.item) stock[action.item]--;
      const field = B.onField(battle), rounds = B.takeTurn(battle, action, rand16);
      for (const { ability } of [battle.mine, battle.foe].map(({ team, out }) => team[out])) seen.add(ability);
      for (const { ability } of rounds) if (ability) seen.add(ability); // Trace has become another by the end of the turn
      for (const { move } of rounds) if (move != null) used.add(MOVES[move]);
      for (const { what, ailment } of rounds) if (what) told.add([what, ailment].filter(Boolean).join(" "));
      for (const { text, mine, foe } of B.beatsOf({ rounds, won: B.wonBattle(battle), out: field }, "館主", () => 900)) {
        assert.match(text, /[\u4e00-\u9fff].*[！。…？]$/); assert.doesNotMatch(text, /undefined|null|NaN/);
        for (const who of [mine, foe]) assert.ok(!who || (who.hp >= 0 && who.hp <= who.maxHp));
      }
      const shown = B.onField(battle);
      for (const { hp, stats: [full], pp, mon: one, stages, status: ill, confused } of [...battle.mine.team, ...battle.foe.team]) {
        assert.ok(Number.isInteger(hp) && hp >= 0 && hp <= full && (hp || !ill) && confused >= 0 && confused <= 5);
        assert.equal(pp.length, one.moves.length);
        pp.forEach((left, i) => assert.ok(Number.isInteger(left) && left >= 0 && left <= MOVE_STATS[one.moves[i]][3], `seed ${seed}: ${one.moves.map((move) => MOVES[move])} ${pp} after ${rounds.map(({ what, move, on, by }) => `${what ?? MOVES[move]} ${on ?? by}`)}`));
        assert.ok(stages.every((n) => Number.isInteger(n) && Math.abs(n) <= 6));
      }
      assert.ok(shown.foe || B.wonBattle(battle) != null, "a foe is out until it is over");
    }
    assert.equal(JSON.stringify(parties), before);
  }
  assert.deepEqual(MOVES.filter((move) => !used.has(move)), [], "each of the 347 was played");
  assert.deepEqual(HAS.filter((ability) => !seen.has(ability)), [], "and each of the 76 abilities was out");
  const phases = Object.entries(B.AILMENTS).flatMap(([key, words]) => ["starts", "stops", "lingers", "hurts", "ends"].filter((phase) => words[phase]).map((phase) => `${phase} ${key}`));
  assert.deepEqual([...told].sort(), [...phases, "ability", "again", "avoids", "barred", "becomes", "bell", "bounces", "center", "clear", "copy", "cost", "cured", "drains", "finds", "grudge", "heals", "held", "idle", "item", "knocks", "learns", "perish", "restored", "shares",
    "snatches", "spent", "spite", "stage", "stock", "swaps", "takes", "times", "trait", "types", "weather"].sort(), "every line is told, and nothing else");
});

test("a challenge settles on the roster as it is by then", () => {
  const start = own(60), battle = L.startChallenge(start, "roxanne"), foes = L.LEAGUE[0].party;
  battle.rounds = B.fight([start.mons[1]], foes, lcg(1)).rounds;
  const { 1: gone, ...rest } = start.mons, other = { ...gone, id: "2" };
  const { roster } = L.settleChallenge({ ...start, team: ["2"], mons: { ...rest, 2: other } }, "roxanne", { ...battle, won: true }, env());
  assert.ok(roster.gym.badges.roxanne && roster.mons[2].exp === other.exp, "one released meanwhile gets nothing");
  assert.equal(L.settleChallenge(roster, "roxanne", { ...battle, won: true }, env()).roster, roster, "never twice");
});

test("the Badge case is in both layouts, and a new Badge changes only its picture", () => {
  const code = readFileSync(new URL("../mods/herdrmon/badge-case.js", import.meta.url), "utf8");
  const withBadges = new Function(`${code.replace(/^import .*$/gm, "").replace(/^export /gm, "")}; return withBadges;`)();
  for (const name of ["herdrmon", "Herdrmon-Emerald"]) {
    const text = readFileSync(new URL(`../layouts/${name}.json`, import.meta.url), "utf8"), before = JSON.parse(text), after = JSON.parse(withBadges(text, 3));
    assert.notDeepEqual(after, before);
    assert.deepEqual(JSON.parse(withBadges(JSON.stringify(after), 0)), before);
    assert.equal(withBadges(withBadges(text, 3), 3), withBadges(text, 3));
  }
});

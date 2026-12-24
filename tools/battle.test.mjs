import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { GROWTH, MOVES } from "../mods/herdrmon/editions/growth-data.js";
import { LEADERS, MOVE_STATS, ROAD_WILD, TYPE_CHART } from "../mods/herdrmon/editions/battle-data.js";
import { monTypes, POKEDEX } from "../mods/herdrmon/editions/pokedex.js";
import emerald from "../mods/herdrmon/editions/emerald.js";
import * as B from "../mods/herdrmon/battle.js";
import * as G from "../mods/herdrmon/growth.js";
import * as L from "../mods/herdrmon/league.js";
import * as R from "../mods/herdrmon/roster.js";
import { FILM_MS, filmMs, filmOf, stepOf } from "../mods/herdrmon/move-films.js";
import { MOVES_BY_TYPE, TURN_MS, pickAttack } from "../mods/herdrmon/attacks.js";
import source from "./editions/emerald.mjs";
import { readFileSync } from "node:fs";
import { lcg, winRate } from "./battle-balance.mjs";

const stats = (move) => MOVE_STATS[MOVES.indexOf(move)];

test("battle data matches Emerald, and saved move indexes still name the same moves", () => {
  assert.equal(MOVE_STATS.length, MOVES.length);
  assert.equal(createHash("sha1").update(MOVES.slice(0, 334).join()).digest("hex"), "8304d1559aded3f50bf5f29418d53cfb689b0bac", "saves hold these indexes: only append");
  assert.deepEqual(stats("flamethrower"), ["fire", 95, 100, 15, "burn_hit"]);
  assert.deepEqual(stats("will_o_wisp"), ["fire", 0, 75, 15, "will_o_wisp"]);
  assert.ok(MOVE_STATS.every(([, , , pp, effect]) => pp > 0 && /^[a-z0-9_]+$/.test(effect)));
  assert.deepEqual(["growl", "fissure", "dragon_rage", "dream_eater", "solar_beam", "hyper_beam", "explosion", "fly"].map((move) => stats(move)[1]),
    [0, 0, 0, 0, 60, 75, 125, 35], "no usable damage, then moves worth half");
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
  assert.deepEqual(Object.keys(ROAD_WILD).sort(), emerald.towns.map(({ route }) => route).sort());
  assert.deepEqual(ROAD_WILD.route101, ["wurmple", "poochyena", "zigzagoon"]);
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
  const rand16 = lcg(1), seen = createHash("sha1"), pool = [...new Set(Object.values(ROAD_WILD).flat())];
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
  const beats = plays.flat(), attacks = turns.flatMap(({ rounds }) => rounds).filter(({ sent }) => !sent), count = (key) => beats.filter(({ kind }) => kind === key).length;
  assert.deepEqual([count("intro"), count("move"), count("faint"), count("end")], [1, attacks.length, attacks.filter(({ fainted }) => fainted).length, 1]);
  for (const play of plays) play.forEach((beat, i) => assert.equal(beat.at, i ? play[i - 1].at + play[i - 1].len : 0));
  const hits = beats.filter(({ kind }) => kind === "hit"), hurt = (b) => b[b.by === "mine" ? "foe" : "mine"];
  assert.deepEqual(hits.map((b) => hurt(b).hp), attacks.filter(({ missed }) => !missed).map(({ hp }) => hp));
  assert.ok(hits.every((b) => hurt(b).was >= hurt(b).hp));
  assert.ok(beats.at(-1).kind === "end" && beats.at(-1).text.includes(turns.at(-1).won ? "打贏了" : "沒有能戰鬥"));
});

test("a turn is yours: the move you pick, a switch that costs it, and a free one after a faint", () => {
  const best = () => 0, mine = [mon("swampert", 50, ["tackle", "growl", "surf"]), { ...mon("zubat", 5, ["leech_life"]), egg: 3 }, mon("magikarp", 5, ["splash"]), mon("gengar", 50, ["shadow_ball"])];
  const battle = B.openBattle(mine, [mon("snorlax", 50, ["body_slam"]), mon("geodude", 5, ["tackle"])]);
  assert.deepEqual(B.movesOf(battle).map((move) => MOVES[move]), ["tackle", "surf"], "only moves that do damage");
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
  const beats = B.beatsOf({ rounds: B.takeTurn(ghost, { move: MOVES.indexOf("body_slam") }, best).filter(({ by }) => by === "mine"), won: null, out }, "", () => 900);
  assert.deepEqual(beats.map(({ kind, text }) => [kind, text.includes("沒有效果")]), [["move", false], ["miss", true]]);
  const last = B.openBattle([mon("mewtwo", 100, ["psychic"])], [mon("zubat", 5, ["leech_life"]), mon("zubat", 6, ["leech_life"])]);
  assert.deepEqual(B.takeTurn(last, { move: MOVES.indexOf("psychic") }, best).map(({ by, sent }) => [by, !!sent]), [["mine", false], ["foe", true]], "its next one comes in");
  B.takeTurn(last, { move: MOVES.indexOf("psychic") }, best);
  assert.equal(B.wonBattle(last), true);
});

test("a move costs a PP, hit or miss, and Struggle comes when all are gone", () => {
  const known = mon("shuckle", 50, ["dynamic_punch", "tackle", "leech_seed"]), battle = B.openBattle([known], [mon("shuckle", 100, ["dragon_rage"])]);
  const [punch, tackle] = known.moves, pp = () => battle.mine.team[0].pp, before = JSON.stringify(known), missed = new Set();
  assert.deepEqual(pp(), [5, 35, 10]);
  for (let left = 4; left >= 0; left--) {
    missed.add(B.takeTurn(battle, { move: punch }, lcg(left + 1)).find(({ by }) => by === "mine").missed);
    assert.deepEqual(pp(), [left, 35, 10]);
  }
  assert.deepEqual([...missed].sort(), [false, true]);
  assert.deepEqual(B.movesOf(battle), [tackle]);
  pp()[1] = 0;
  assert.deepEqual(B.movesOf(battle), [null]);
  const [{ move, damage }] = B.takeTurn(battle, { move: null }, lcg(1)).filter(({ by }) => by === "mine");
  assert.ok(move === null && damage > 0);
  assert.deepEqual([pp(), JSON.stringify(known)], [[0, 0, 10], before]);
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

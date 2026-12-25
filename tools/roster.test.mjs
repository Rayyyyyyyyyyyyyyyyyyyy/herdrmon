import assert from "node:assert/strict";
import test from "node:test";
import * as G from "../mods/herdrmon/growth.js";
import { ROAD_WILD } from "../mods/herdrmon/editions/battle-data.js";
import { LEAGUE, rivalOn } from "../mods/herdrmon/league.js";
import * as R from "../mods/herdrmon/roster.js";
import * as Story from "../mods/herdrmon/story.js";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { MOVES_BY_TYPE, pickAttack } from "../mods/herdrmon/attacks.js";
import { ABILITY_NAMES, GROUP_NAMES } from "../mods/herdrmon/editions/names.js";
import { GROWTH, MOVES } from "../mods/herdrmon/editions/growth-data.js";
import { POKEDEX, EVOLUTIONS, monLabel } from "../mods/herdrmon/editions/pokedex.js";
import emerald from "../mods/herdrmon/editions/emerald.js";
import * as S from "../mods/herdrmon/scenes.js";
import { evolutionDisplay, evolutionLineKey, everstoneFor, speciesAt, EVO_LEAD_MS } from "../mods/herdrmon/evolution.js";

const lcg = (seed = 1) => () => (seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0) >>> 16;
const mon = (species, level, extra = {}) => ({ ...G.makeMon({ id: extra.id ?? "9", species, level, how: "wild", at: 0 }, lcg(5)), ...extra });
const START = Date.UTC(2026, 11, 24);
const starter = () => R.chooseStarter(R.readRoster(null), "charmander", { at: START, rand16: lcg(3) });
const foe = () => ({ species: "zigzagoon", shiny: false, ball: "poke" });
const actor = (key, status, extra = {}) => ({ key, role: "main", status, fainted: false, foe, ...extra });
const envAt = (at = START, extra = {}) => ({ at, hour: 15, rand16: lcg(at % 9973 + 1), shiny: () => false, reachable: () => true, ...extra });
const step = (roster, actors, env = envAt()) => R.settle(roster, actors, env).roster;
/** One finished task for each key. */
const finish = (roster, actors, env) => step(step(roster, actors.map((a) => ({ ...a, status: "working" })), env), actors.map((a) => ({ ...a, status: "done" })), env);

test("a move can be changed for any of its level, its earlier forms or its machines, and back, for free", () => {
  const id = (move) => MOVES.indexOf(move), own = (m) => ({ ...starter(), mons: { 1: { ...m, id: "1" } } }), after = (r) => r.mons[1].moves;
  const raichu = mon("raichu", 20, { moves: ["thunder_shock", "growl"].map(id) }), r = own(raichu), pool = G.learnable(r.mons[1]);
  assert.ok(pool.level.includes(id("quick_attack")), "Pikachu's, at Lv 11");
  assert.ok(!pool.level.includes(id("agility")), "Pikachu's, at Lv 33");
  assert.ok(pool.tm.includes(id("thunder")) && pool.tm.includes(id("strength")) && !pool.tm.includes(id("surf")));
  const all = [...pool.level, ...pool.tm];
  assert.equal(new Set(all).size, all.length);
  assert.ok(!all.some((move) => raichu.moves.includes(move)));
  const changed = R.setMove(r, "1", 0, id("thunderbolt"));
  assert.deepEqual(after(changed), ["thunderbolt", "growl"].map(id));
  assert.deepEqual(after(R.setMove(changed, "1", 0, id("thunder_shock"))), raichu.moves);
  assert.deepEqual(after(R.setMove(r, "1", 2, id("dig"))), [...raichu.moves, id("dig")], "a free slot");
  const full = own({ ...raichu, moves: ["thunder_shock", "growl", "dig", "rest"].map(id) });
  for (const [from, slot, move] of [[r, 3, "dig"], [r, -1, "dig"], [full, 4, "thunder"], [r, 0, "growl"], [r, 0, "surf"], [r, 0, "agility"],
    [own({ ...raichu, egg: 3 }), 0, "dig"], [own({ ...raichu, learn: [id("slam")] }), 0, "dig"]]) assert.equal(R.setMove(from, "1", slot, id(move)), from, `${slot} ${move}`);
  assert.equal(R.setMove(r, "7", 0, id("dig")), r);
  assert.ok(Object.values(GROWTH).every(({ tm }) => tm.every((move) => MOVES[move])));
  assert.deepEqual([GROWTH.caterpie.tm.length, GROWTH.mew.tm.length], [0, 58]);
});

test("growth data covers the whole Pokédex and agrees with the evolution lines the field uses", () => {
  assert.deepEqual(Object.keys(GROWTH), POKEDEX);
  for (const [species, { evo = [], learn }] of Object.entries(GROWTH)) {
    assert.ok(learn.length >= 2 && evo.every(([, , to]) => GROWTH[to]), species);
    const level = evo.length === 1 && evo[0][0] === "level" ? evo[0] : null;
    if (level && EVOLUTIONS[species]) assert.deepEqual(EVOLUTIONS[species].slice(1, 3), level.slice(1), species);
  }
});

test("EXP curves reach the games' level 100 totals and never step back", () => {
  const totals = { charmander: 1059860, eevee: 1000000, clefairy: 800000, bagon: 1250000, nincada: 600000, wailmer: 1640000 };
  for (const [species, total] of Object.entries(totals)) {
    assert.equal(G.expAt(species, 100), total, species);
    for (let n = 2; n <= 100; n++) {
      assert.ok(G.expAt(species, n) > G.expAt(species, n - 1), `${species} ${n}`);
      assert.equal(G.levelAt(species, G.expAt(species, n)), n);
    }
  }
});

test("stats, natures, effort and gender follow Gen 3", () => {
  const max = { species: "charizard", level: 100, pid: 0, ivs: [31, 31, 31, 31, 31, 31], evs: [0, 0, 0, 252, 252, 6] };
  assert.deepEqual(G.statsOf(max), [297, 204, 192, 299, 317, 207]);
  assert.deepEqual(G.statsOf({ ...max, pid: 10 }).slice(1, 4), [183, 192, 328], "Timid: +Speed −Attack");
  assert.equal(G.statsOf({ ...max, species: "shedinja" })[0], 1);
  const m = mon("treecko", 10);
  G.addEvs(m, [255, 255, 255, 255, 255, 255]);
  assert.equal(m.evs.reduce((a, b) => a + b), 510);
  assert.deepEqual(["magnemite", "chansey", "tauros"].map((species) => G.genderOf({ species, pid: 0 })), [null, "f", "m"]);
});

test("levels teach moves, and a fifth waits for the player", () => {
  const m = mon("charmander", 5);
  G.gainExp(m, G.expAt("charmander", 25) - m.exp);
  assert.equal(m.level, 25);
  assert.equal(m.moves.length, 4);
  assert.ok(m.learn.length > 0);
  const own = { ...starter(), mons: { 1: { ...m, id: "1" } } }, move = m.learn[0];
  assert.equal(R.decideMove(own, "1", 2).mons[1].moves[2], move);
  assert.deepEqual(R.decideMove(own, "1", null).mons[1].moves, m.moves);
});

test("every evolution cause works, and an Everstone holds level and trade ones", () => {
  const level = { by: "level", hour: 15 };
  const to = (m, cause = level) => G.evolutionOf(m, cause);
  assert.equal(to(mon("charmander", 15)), null);
  assert.equal(to(mon("charmander", 16)), "charmeleon");
  assert.equal(to(mon("charmander", 16, { item: "everstone" })), null);
  assert.equal(to(mon("eevee", 5), { by: "water_stone" }), "vaporeon");
  assert.equal(to(mon("eevee", 5, { friendship: 220 })), "espeon");
  assert.equal(to(mon("eevee", 5, { friendship: 220 }), { by: "level", hour: 3 }), "umbreon");
  assert.equal(to(mon("kadabra", 30), { by: "link_cable" }), "alakazam");
  assert.equal(to(mon("onix", 30), { by: "link_cable" }), null);
  assert.equal(to(mon("onix", 30, { item: "metal_coat" }), { by: "link_cable" }), "steelix");
  assert.equal(to(mon("feebas", 30, { beauty: 170 })), "milotic");
  assert.deepEqual([0, 9].map((n) => to(mon("wurmple", 7, { pid: n * 65536 }))), ["silcoon", "cascoon"]);
  assert.deepEqual([[31, 0], [0, 31], [15, 15]].map(([atk, def]) => to(mon("tyrogue", 100, { pid: 0, ivs: [0, atk, def, 0, 0, 0] }))),
    ["hitmonlee", "hitmonchan", "hitmontop"]);
});

test("sessions borrow the party in order, sub-agents the bag, and extras get rentals", () => {
  assert.equal(R.settle(R.readRoster(null), [actor("a:t1", "idle")], envAt()).roster.team.length, 0, "nothing happens before a starter");
  let own = starter();
  own = { ...own, mons: { ...own.mons, 7: mon("ralts", 5, { id: "7" }) } };
  own = step(own, [actor("a:t1", "idle"), actor("a:t2", "idle"), actor("h:t1:s", "working", { role: "sub" }), actor("h:t1:u", "working", { role: "sub" })]);
  assert.equal(R.dutyMon(own, "a:t1").species, "charmander");
  assert.equal(R.dutyMon(own, "a:t2"), null, "a rental");
  assert.equal(R.dutyMon(own, "h:t1:s").species, "ralts");
  assert.equal(R.dutyMon(own, "h:t1:u"), null);
  assert.equal(Object.keys(own.mons).length, 2, "opening sessions never adds a Pokémon");
  const same = R.settle(own, [actor("a:t1", "idle"), actor("a:t2", "idle"), actor("h:t1:s", "working", { role: "sub" }), actor("h:t1:u", "working", { role: "sub" })], envAt(START + 250));
  assert.equal(same.roster, own, "a quiet tick returns the same object, so nothing is saved");
});

test("a finished task pays once, survives the session, and blocked → idle pays nothing", () => {
  let own = step(starter(), [actor("a:t1", "working")]);
  const before = own.mons[1].exp;
  assert.equal(step(step(own, [actor("a:t1", "blocked")]), [actor("a:t1", "idle")]).mons[1].exp, before);
  own = step(own, [actor("a:t1", "done")]);
  const after = own.mons[1].exp;
  assert.ok(after > before);
  assert.equal(step(own, [actor("a:t1", "done")]), own, "a second copy of the bar can't pay again");
  own = step(own, [], envAt(START + 1000));
  assert.ok(R.onDuty(own, "1"), "a short disappearance keeps the pairing");
  assert.equal(step(own, [], envAt(START + 60000, { reachable: () => false })), own, "so does an unreachable machine");
  own = step(own, [], envAt(START + 12000));
  assert.ok(!R.onDuty(own, "1"));
  own = step(own, [actor("a:t2", "idle")], envAt(START + 13000));
  assert.equal(R.dutyMon(own, "a:t2").exp, after, "the next session gets the same, grown Pokémon");
});

test("a rental gives way between tasks, never during one", () => {
  let own = step(starter(), [actor("a:t1", "idle"), actor("a:t2", "working")]);
  const bench = (r) => ({ ...r, mons: { ...r.mons, 8: mon("aron", 5, { id: "8" }) }, team: [...r.team, "8"] });
  own = step(bench(own), [actor("a:t1", "idle"), actor("a:t2", "working")]);
  assert.equal(R.dutyMon(own, "a:t2"), null);
  own = step(own, [actor("a:t1", "idle"), actor("a:t2", "blocked")]);
  own = step(own, [actor("a:t1", "idle"), actor("a:t2", "blocked")]);
  assert.equal(R.dutyMon(own, "a:t2").species, "aron");
});

test("a year of tasks raises the starter to its last stage and keeps every invariant", () => {
  let own = starter(), evolutions = [];
  const rand16 = lcg(77);
  for (let i = 0; i < 1500; i++) {
    const env = envAt(START + i * 60000, { rand16 });
    for (const status of ["working", "done"]) {
      const result = R.settle(own, [actor("a:t1", status, { foe: () => ({ species: ["zigzagoon", "ralts", "numel", "aron"][i % 4], shiny: false, ball: "ultra" }) })], env);
      own = result.roster;
      evolutions.push(...result.evolved);
    }
    own = R.throwBalls(own, own.wild.map((f) => f.id), env).roster;
    for (const m of R.bagOf(own)) own = R.toTeam(own, m.id);
  }
  const lead = own.mons[1];
  assert.equal(lead.species, "charizard");
  assert.ok(lead.level > 36 && lead.level <= 100);
  assert.equal(evolutions.filter((id) => id === "1").length, 2);
  assert.ok(own.team.length === 6 && R.bagOf(own).length > 0 && Object.keys(own.items).length > 5);
  for (const m of Object.values(own.mons)) {
    assert.equal(G.levelAt(m.species, m.exp), m.level);
    assert.ok(m.moves.length <= 4 && m.evs.reduce((a, b) => a + b) <= 510 && m.friendship <= 255);
  }
  assert.deepEqual(R.readRoster(JSON.parse(JSON.stringify(own))), own, "state survives a save");
});

test("an evolution animates with the field's own rules, and B brings the old species back until the next level", () => {
  let own = { ...starter() };
  own.mons = { 1: mon("charmander", 15, { id: "1", exp: G.expAt("charmander", 16) - 1 }) };
  const { roster, evolved } = R.settle(step(own, [actor("a:t1", "working")]), [actor("a:t1", "done")], envAt());
  assert.deepEqual(evolved, ["1"]);
  const m = roster.mons[1], partner = R.partnerOfMon(m), lineKey = evolutionLineKey(partner.line);
  assert.deepEqual(partner.line, ["charmander", 16, "charmeleon"]);
  const entry = { from: "charmander", to: "charmeleon", fromLevel: 15, partnerKey: partner.partnerKey, lineKey, at: START + EVO_LEAD_MS };
  assert.equal(evolutionDisplay(entry, partner, m.level, START + EVO_LEAD_MS + 1).phase, "intro");
  const undone = R.cancelMonEvolution(roster, "1"), back = undone.mons[1], shown = R.partnerOfMon(back);
  assert.equal(back.species, "charmander");
  assert.ok(everstoneFor({ species: "charmander", partnerKey: shown.partnerKey, lineKey, evolve: false, at: 0 }, shown, back.level));
  assert.equal(speciesAt(shown.line, back.level), "charmeleon");
  assert.equal(R.cancelMonEvolution(undone, "1"), undone);
  back.exp = G.expAt("charmander", 17) - 1;
  assert.equal(finish(undone, [actor("a:t1", "done")]).mons[1].species, "charmeleon", "the next level tries again");
});

test("the player's edits refuse what would lose or misplace a Pokémon", () => {
  let own = starter();
  assert.equal(R.toBag(own, "1"), own, "the last one stays");
  own = { ...own, mons: { ...own.mons, 2: mon("ralts", 5, { id: "2" }) } };
  assert.equal(R.release(own, "1"), own, "party members can't be released");
  const pair = R.toTeam(own, "2");
  assert.deepEqual(R.moveUp(pair, "2").team, ["2", "1"]);
  const busy = step(pair, [actor("a:t1", "idle")]);
  assert.equal(R.toBag(busy, "1"), busy, "nor moved while on duty");
  assert.deepEqual(R.toBag(pair, "1").team, ["2"]);
  const freed = R.release({ ...own, items: { rare_candy: 1 }, mons: { ...own.mons, 2: { ...own.mons[2], item: "everstone" } } }, "2");
  assert.deepEqual([Object.keys(freed.mons), freed.items], [["1"], { rare_candy: 2, everstone: 1 }], "it leaves what it held and a Rare Candy");
});

test("a bag Pokémon takes a party member's place and session, but never in the middle of a task", () => {
  const base = starter();
  const own = { ...base, mons: { ...base.mons, 2: mon("ralts", 5, { id: "2" }), 3: mon("zubat", 5, { id: "3", egg: 4 }) } };
  assert.deepEqual(R.swapIn(own, "2", "1").team, ["2"], "even the only one");
  const idle = step(own, [actor("a:t1", "idle")]), swapped = R.swapIn(idle, "2", "1");
  assert.equal(R.dutyMon(swapped, "a:t1").id, "2");
  assert.deepEqual(R.bagOf(swapped).map((m) => m.id), ["1", "3"]);
  const busy = step(own, [actor("a:t1", "working")]);
  assert.equal(R.swapIn(busy, "2", "1"), busy);
  assert.equal(R.swapIn(own, "3", "1"), own, "an egg can't be the whole party");
  const pair = { ...idle, mons: { ...idle.mons, 4: mon("abra", 5, { id: "4" }) }, team: ["1", "4"] };
  assert.equal(R.swapIn(pair, "3", "1"), pair, "an egg can't take a session");
  assert.deepEqual(R.swapIn(pair, "3", "4").team, ["1", "3"]);
  const lent = step(own, [actor("s:t2", "idle", { role: "sub" })]);
  assert.equal(R.swapIn(lent, "2", "1"), lent, "a sub-agent has it");
  const boarded = R.toDaycare(own, "2");
  assert.equal(R.swapIn(boarded, "2", "1"), boarded);
});

test("a waiting party member takes over a session, and two on duty trade theirs", () => {
  const base = starter();
  const own = { ...base, mons: { ...base.mons, 2: mon("ralts", 5, { id: "2" }), 3: mon("zubat", 5, { id: "3", egg: 4 }) }, team: ["1", "2", "3"] };
  assert.equal(R.swapIn(own, "2", "1"), own, "nobody is out, so there is nothing to hand over");
  const one = step(own, [actor("a:t1", "idle")]), swapped = R.swapIn(one, "2", "1");
  assert.equal(R.dutyMon(swapped, "a:t1").id, "2");
  assert.ok(!R.onDuty(swapped, "1"));
  assert.deepEqual(swapped.team, ["2", "1", "3"]);
  assert.equal(R.swapIn(one, "3", "1"), one, "an egg can't take a session");
  assert.equal(R.swapIn(one, "1", "1"), one);
  const both = R.swapIn(step(own, [actor("a:t1", "idle"), actor("a:t2", "idle")]), "2", "1");
  assert.deepEqual(["a:t1", "a:t2"].map((key) => R.dutyMon(both, key).id), ["2", "1"]);
  const busy = step(own, [actor("a:t1", "idle"), actor("a:t2", "working")]);
  assert.equal(R.swapIn(busy, "2", "1"), busy, "the other one is in the middle of a task");
  assert.equal(R.swapIn(busy, "1", "2"), busy);
});

test("items: stones, candy, vitamins, held items, and nothing is spent without effect", () => {
  const at = { at: START, hour: 15 };
  let own = { ...starter(), nextId: 4, items: { rare_candy: 1, protein: 11, water_stone: 1, link_cable: 1, metal_coat: 1, everstone: 1 } };
  own.mons = { 1: own.mons[1], 2: mon("eevee", 5, { id: "2" }), 3: mon("onix", 20, { id: "3" }) };
  assert.equal(R.applyItem(own, "1", "water_stone", at).roster, own);
  const wet = R.applyItem(own, "2", "water_stone", at);
  assert.equal(wet.roster.mons[2].species, "vaporeon");
  assert.equal(wet.roster.items.water_stone, undefined);
  assert.equal(R.applyItem(own, "1", "rare_candy", at).roster.mons[1].level, 6);
  let fed = own;
  for (let i = 0; i < 11; i++) fed = R.applyItem(fed, "1", "protein", at).roster;
  assert.deepEqual([fed.mons[1].evs[1], fed.items.protein], [100, 1]);
  assert.equal(R.applyItem(own, "3", "link_cable", at).roster, own);
  const steel = R.applyItem(R.applyItem(own, "3", "metal_coat", at).roster, "3", "link_cable", at).roster;
  assert.deepEqual([steel.mons[3].species, steel.mons[3].item], ["steelix", null]);
  const swapped = R.applyItem(R.applyItem(own, "3", "metal_coat", at).roster, "3", "everstone", at).roster;
  assert.deepEqual([swapped.mons[3].item, swapped.items.metal_coat], ["everstone", 1]);
});

test("six Berries clear one stat's effort each, and are kept when there is none", () => {
  const evs = [10, 20, 30, 40, 50, 60], at = { at: START, hour: 15 }, keys = ["pomeg", "kelpsy", "qualot", "tamato", "hondew", "grepa"].map((name) => `${name}_berry`);
  for (const [stat, key] of keys.entries()) {
    const base = starter(), own = { ...base, items: { [key]: 2 }, mons: { 1: { ...base.mons[1], evs, friendship: 70 } } };
    const once = R.applyItem(own, "1", key, at).roster;
    assert.deepEqual([once.mons[1].evs, once.mons[1].friendship, once.items[key]], [evs.map((n, i) => i === stat ? 0 : n), 80, 1], key);
    assert.equal(R.applyItem(once, "1", key, at).roster, once, "nothing left to clear");
  }
  const rand16 = lcg(2), found = new Set(Array.from({ length: 5000 }, () => R.randomItem(rand16)));
  assert.ok(keys.every((key) => found.has(key)), "tasks bring them");
});

test("a Gold Bottle Cap makes all six IVs 31, once", () => {
  const at = { at: START, hour: 15 }, own = { ...starter(), items: { gold_bottle_cap: 2 } }, once = R.applyItem(own, "1", "gold_bottle_cap", at).roster;
  assert.deepEqual([once.mons[1].ivs, once.items.gold_bottle_cap], [Array(6).fill(31), 1]);
  assert.equal(R.applyItem(once, "1", "gold_bottle_cap", at).roster, once);
});

test("the party shares a battle, EXP Share gives its holder all of it, and Lucky Egg stretches it", () => {
  const gain = (items, team = ["1", "2"], role = "main") => {
    const own = { ...starter(), team, nextId: 3 };
    own.mons = { 1: { ...own.mons[1], item: items[0] }, 2: mon("bagon", 5, { id: "2", item: items[1] }) };
    const next = finish(own, [actor("a:t1", "done", { role })]);
    return [1, 2].map((id) => next.mons[id].exp - own.mons[id].exp);
  };
  const [plain, bench] = gain([null, null]);
  assert.ok(plain > 0);
  assert.equal(bench, Math.floor(plain / 2));
  assert.deepEqual(gain([null, "exp_share"]), [plain, plain]);
  assert.deepEqual(gain([null, null], ["1"]), [plain, 0], "the PC gets nothing");
  const [party, sub] = gain([null, null], ["1"], "sub");
  assert.ok(party === 0 && sub > 0, "a sub-agent's battle is its own");
  assert.equal(gain(["lucky_egg", null])[0], Math.floor(plain * 1.5));
});

test("the Day Care breeds the mother's family, passes three IVs, and the egg hatches in the party", () => {
  const father = mon("ivysaur", 20, { id: "2", pid: 255, ivs: [31, 31, 31, 31, 31, 31] });
  const mother = mon("venusaur", 40, { id: "3", pid: 0, ivs: [31, 31, 31, 31, 31, 31] });
  assert.deepEqual([G.genderOf(father), G.genderOf(mother)], ["m", "f"]);
  assert.equal(G.compatibility(father, mother), 20);
  assert.equal(G.compatibility(father, { ...father }), 0);
  assert.equal(G.compatibility(mon("ditto", 5), mon("magnemite", 5)), 20);
  assert.equal(G.compatibility(mon("ditto", 5), mon("mewtwo", 5)), 0);
  const she = { pid: 0 }, he = { pid: 255 };
  for (const [a, b, chance, why] of [
    [mon("ralts", 5, she), mon("ralts", 5, he), 50, null], [mon("ralts", 5, she), mon("ditto", 5), 20, null],
    [mon("ralts", 5, she), mon("ralts", 5, she), 0, "gender"], [mon("ralts", 5, she), mon("zubat", 5, she), 0, "groups"],
    [mon("magnemite", 5), mon("magnemite", 5), 0, "genderless"], [mon("ditto", 5), mon("ditto", 5), 0, "dittos"], [mon("pichu", 5, she), mon("ditto", 5), 0, "no_eggs"],
  ]) {
    assert.deepEqual(G.pairing(a, b), { chance, why });
    assert.deepEqual(G.pairing(b, a), { chance, why });
  }
  assert.deepEqual(["raichu", "marill", "wobbuffet"].map(G.babyOf), ["pichu", "marill", "wobbuffet"]);
  let own = starter();
  own = { ...own, mons: { ...own.mons, 2: father, 3: mother }, nextId: 4 };
  own = R.toDaycare(R.toDaycare(own, "2"), "3");
  const rand16 = lcg(11);
  for (let i = 0; i < 60 && !own.daycare.egg; i++) own = finish(own, [actor("a:t1", "done")], envAt(START, { rand16 }));
  const { egg } = own.daycare;
  assert.equal(egg.species, "bulbasaur");
  assert.ok(egg.ivs.filter((iv) => iv === 31).length >= 3);
  assert.ok(own.mons[2].exp > father.exp, "guests grow too");
  own = R.takeEgg({ ...own, team: ["1"] });
  assert.ok(own.team.includes(egg.id));
  for (let i = 0; i < 20 && own.mons[egg.id].egg; i++) own = finish(own, [actor("a:t1", "done"), actor("a:t2", "idle")], envAt(START, { rand16 }));
  assert.equal(own.mons[egg.id].egg, undefined);
  assert.equal(own.mons[egg.id].level, 5);
  assert.ok(own.dex.caught.bulbasaur);
});

test("a foe waits for the player: one ball each, caught ones go to the PC and never join the party", () => {
  const meet = (own, species, extra = {}) => finish(own, [actor("a:t1", "done", { foe: () => ({ species, shiny: false, ball: "master", level: 12, ...extra }) })]);
  let own = meet(meet(starter(), "ralts"), "aron", { shiny: true });
  assert.deepEqual(own.wild.map((f) => [f.species, f.level, f.shiny]), [["ralts", 12, false], ["aron", 12, true]]);
  assert.equal(Object.keys(own.mons).length, 1, "nothing is caught by itself");
  assert.deepEqual(R.readRoster(JSON.parse(JSON.stringify(own))), own);
  const [ralts, aron] = own.wild.map((f) => f.id), env = { at: START, rand16: lcg(4) };
  const hit = R.throwBalls(own, [aron], env);
  assert.deepEqual(hit.thrown.map(({ foe, got }) => [foe.species, got]), [["aron", true]]);
  assert.deepEqual(R.bagOf(hit.roster).map((m) => [m.species, m.level, m.shiny]), [["aron", 12, true]]);
  assert.deepEqual([hit.roster.team, hit.roster.wild.map((f) => f.id)], [["1"], [ralts]]);
  assert.ok(hit.roster.dex.caught.aron);
  assert.equal(R.throwBalls(hit.roster, [aron], env).roster, hit.roster, "no second ball");
  const hard = { ...own, wild: [{ ...own.wild[0], species: "mewtwo", ball: "poke" }] };
  const miss = R.throwBalls(hard, [ralts], { at: START, rand16: () => 65535 });
  assert.deepEqual([miss.thrown[0].got, miss.roster.wild, Object.keys(miss.roster.mons), miss.roster.dex.caught.mewtwo], [false, [], ["1"], undefined]);
  const lucky = R.throwBalls({ ...hard, wild: [{ ...hard.wild[0], shiny: true }] }, [ralts], { at: START, rand16: () => 65535 });
  assert.ok(lucky.thrown[0].got && lucky.roster.mons[ralts].shiny, "a shiny never gets away");
  assert.deepEqual(R.letGo(own, ralts).wild.map((f) => f.id), [aron]);
  assert.equal(R.letGo(own, "nobody"), own);
  assert.equal(R.throwBalls(own, [ralts, aron], env).roster.wild.length, 0);
  const full = { ...own, mons: Object.fromEntries(Array.from({ length: R.ROSTER_CAP }, (_, i) => [i + 1, { ...own.mons[1], id: String(i + 1) }])) };
  assert.equal(R.throwBalls(full, [ralts], env).roster, full, "a full PC keeps the foe waiting");
});

test("ten foes wait at most, the oldest leaves first and a shiny never does", () => {
  const species = ["ralts", "aron", "numel", "zubat", "abra", "bagon", "onix", "eevee", "ditto", "snorunt", "absol", "feebas"];
  let own = starter();
  for (const [i, name] of species.entries()) own = finish(own, [actor("a:t1", "done", { foe: () => ({ species: name, shiny: i === 0, ball: "poke", level: 5 }) })]);
  assert.deepEqual(own.wild.map((f) => f.species), ["ralts", ...species.slice(3)]);
  own = { ...own, wild: own.wild.map((f) => ({ ...f, shiny: true })) };
  own = finish(own, [actor("a:t1", "done", { foe: () => ({ species: "larvitar", shiny: true, ball: "poke", level: 5 }) })]);
  assert.equal(own.wild.length, 11);
});

test("catching follows the catch rate and a Master Ball never fails", () => {
  const rate = (species, ball) => { const r = lcg(9); let n = 0; for (let i = 0; i < 2000; i++) n += G.catches(species, ball, r); return n / 2000; };
  assert.equal(rate("larvitar", "master"), 1);
  const [hard, easy, easier] = [rate("larvitar", "poke"), rate("zigzagoon", "poke"), rate("larvitar", "ultra")];
  assert.ok(hard > 0.08 && hard < 0.2 && easy > 0.7 && easier > hard, `${hard} ${easy} ${easier}`);
});

test("a wild Pokémon is of the form its level gives it, also one that was already waiting", () => {
  const at = (species, ...levels) => levels.map((level) => G.wildForm(species, level));
  assert.deepEqual(at("zubat", 5, 21, 22, 62), ["zubat", "zubat", "golbat", "golbat"], "Crobat needs friendship");
  assert.deepEqual(at("golbat", 5, 22), ["zubat", "golbat"]);
  assert.deepEqual(at("aggron", 10, 32, 42), ["aron", "lairon", "aggron"]);
  assert.deepEqual([...at("ninjask", 19, 20), ...at("nincada", 50), ...at("shedinja", 5), ...at("raichu", 5), ...at("mewtwo", 5)], ["nincada", "ninjask", "ninjask", "shedinja", "raichu", "mewtwo"]);
  assert.deepEqual([0, 1].map((roll) => G.wildForm("wurmple", 10, roll)).sort(), ["beautifly", "dustox"]);
  for (const species of POKEDEX) for (const level of [2, 25, 50, 100]) { const form = G.wildForm(species, level, 1); assert.equal(G.wildForm(form, level, 0), form, `${species} ${level}`); }
  const old = { ...starter(), wild: [{ id: "77", species: "zubat", level: 62, shiny: false, ball: "poke", at: START }] };
  assert.deepEqual(R.readRoster(old).wild.map(({ species, level }) => [species, level]), [["golbat", 62]]);
  const high = { ...starter() }; high.mons = { 1: { ...high.mons[1], level: 62 } };
  assert.equal(R.wildInGrass(high, ["zubat"], { rand16: lcg(1), odds: 0 }).foe.species, "golbat");
});

test("a wild Pokémon in the grass needs no task: a free party member fights, earns EXP, and the foe waits", () => {
  const rand16 = lcg(11), own = step(starter(), [actor("a:t1", "working")]), pool = ["zigzagoon"];
  assert.equal(R.wildInGrass(R.readRoster(null), pool, { rand16, odds: 0 }), null, "not before a starter");
  assert.equal(R.wildInGrass(own, pool, { rand16, odds: 0 }), null, "a Pokémon in the middle of a task stays there");
  const rested = step(own, [actor("a:t1", "done")]), lead = rested.mons[rested.team[0]];
  const known = { ...rested, wild: [], dex: { ...rested.dex, caught: { ...rested.dex.caught, zigzagoon: START } } };
  const met = R.wildInGrass(known, pool, { rand16, odds: 1, ball: "great" });
  assert.deepEqual([met.by, met.foe.species, met.foe.shiny, met.foe.ball], [lead.id, "zigzagoon", true, "great"]);
  const plain = { ...met, foe: { ...met.foe, shiny: false } };
  for (let i = 0; i < 20; i++) {
    const { roster } = R.battleInGrass(known, plain, envAt(START + i));
    assert.equal(roster.wild.length, 1, "always waits, also when you have one");
    assert.ok(roster.mons[lead.id].exp > lead.exp);
    assert.deepEqual(roster.duty, known.duty);
  }
  assert.equal(R.battleInGrass(known, { ...plain, by: "gone" }, envAt()).roster, known);
});

test("a resting Pokémon's battle on a stroll pays once per five minutes, and never during a task", () => {
  const env = (at) => ({ ...envAt(at), odds: 0 }), pool = ["zigzagoon"];
  const working = step(starter(), [actor("a:t1", "working")]), own = step(working, [actor("a:t1", "done")]), id = own.duty["a:t1"].mon;
  assert.equal(R.battleOnStroll(working, id, pool, env(START)), null);
  assert.equal(R.battleOnStroll(own, "gone", pool, env(START)), null);
  const first = R.battleOnStroll(own, id, pool, env(START));
  assert.ok(first.roster.mons[id].exp > own.mons[id].exp && first.foe.species === "zigzagoon");
  assert.equal(R.battleOnStroll(first.roster, id, pool, env(START + R.STROLL_BATTLE_GAP_MS - 1)), null);
  const kept = step(R.readRoster(JSON.parse(JSON.stringify(first.roster))), [actor("a:t1", "idle")], envAt(START + 1000));
  assert.equal(R.battleOnStroll(kept, id, pool, env(START + 2000)), null, "a reload doesn't reset the wait");
  assert.ok(R.battleOnStroll(kept, id, pool, env(START + R.STROLL_BATTLE_GAP_MS)));
  assert.equal(R.battleOnStroll({ ...first.roster, duty: {} }, id, pool, env(START + 2000)), null, "nor does leaving its session");
  assert.ok(R.battleOnStroll({ ...own, duty: {} }, id, pool, env(START)), "one without a session meets them too");
});

const ROADS = Object.keys(ROAD_WILD), SEAS = [105, 106, 107, 108, 109, 122, 124, 125, 126, 127, 128, 129, 130, 131, 132, 133, 134].map((n) => `route${n}`);
const HOENN = { ...emerald, art: { towns: {}, locations: Object.fromEntries([...ROADS, ...SEAS].map((key) => [key, { key }])) } };
const DAY = S.dayOf(new Date(2026, 11, 24, 15).getTime());
/** A day without a swarm on `road`. */
const quietDay = (road) => { let day = DAY; while (S.outbreakOn(HOENN, day).road === road) day++; return day; };

test("each road has its own Pokémon, and together with swarms, evolution, eggs and legends they make 386", () => {
  const homes = Object.fromEntries(ROADS.map((road) => [road, new Set(S.landPool(HOENN, road, quietDay(road)))]));
  const reach = new Set(Object.values(homes).flatMap((pool) => [...pool]));
  assert.deepEqual(emerald.wild.filter((species) => !reach.has(species)), []);
  assert.deepEqual(ROADS.flatMap((road) => ROADS.filter((other) => road !== other && [...homes[road]].every((species) => homes[other].has(species))).map((other) => `${road} in ${other}`)),
    ["granite_cave in route116", "granite_cave_steven in route116", "route104_north in route104", "route123 in route121", "safari_south in safari_southwest", "safari_southwest in safari_south"],
    "but for the cave's, who are guests on Route 116, the two parts of Route 104, and Route 123 and the south of the Safari Zone, which have those of the map beside them in the game");
  const grow = (set) => { for (const species of set) {
    for (const [, , to] of GROWTH[species].evo ?? []) set.add(to);
    if (!GROWTH[species].groups.includes("no_eggs_discovered")) set.add(G.babyOf(species));
  } return set; };
  grow(reach);
  assert.deepEqual(emerald.outbreaks.filter((species) => reach.has(species) || emerald.legends.includes(species)), [], "swarms bring what you can't get otherwise");
  assert.deepEqual(POKEDEX.filter((species) => !grow(new Set([...reach, ...emerald.outbreaks, ...emerald.legends])).has(species)), []);
  assert.ok(["azurill", "wynaut", "treecko"].every((species) => emerald.outbreaks.includes(species)));
  const pool = S.landPool(HOENN, "route101", quietDay("route101")), times = (species) => pool.filter((other) => other === species).length;
  assert.deepEqual([times("wurmple"), times("pikachu")], [3, 1], "a road's own come more often than its guests");
  assert.equal(S.landPool(HOENN, "gym", DAY), emerald.wild, "off the roads everyone lives everywhere");
  assert.deepEqual([S.homesOf(HOENN, "slugma"), S.homesOf(HOENN, "treecko")], [["113 號道路"], []]);
});

test("the Safari Zone has its own Pokémon, but no swarms and no trainers", () => {
  const areas = ROADS.filter((key) => key.startsWith("safari_"));
  assert.equal(areas.length, 6);
  assert.ok(S.landPool(HOENN, "safari_southeast", DAY).includes("mareep") && S.landPool(HOENN, "safari_northeast", DAY).includes("teddiursa"));
  for (const road of areas) {
    assert.ok(Array.from({ length: 365 }, (_, i) => S.outbreakOn(HOENN, DAY + i).road).every((other) => other !== road));
    assert.equal(rivalOn(HOENN, starter(), { spaceId: "s", road, now: START }), null);
  }
});

test("a swarm fills half of one road for a local day, and every species has its turn before one returns", () => {
  const { road, species } = S.outbreakOn(HOENN, DAY), pool = S.landPool(HOENN, road, DAY);
  assert.equal(pool.filter((other) => other === species).length, pool.length / 2);
  assert.ok(ROADS.filter((other) => other !== road).every((other) => !S.landPool(HOENN, other, DAY).includes(species)));
  const at = (...time) => S.dayOf(new Date(2026, 11, 24, ...time).getTime());
  assert.deepEqual([at(0, 0), at(23, 59), at(24, 0)], [DAY, DAY, DAY + 1]);
  const round = emerald.outbreaks.map((_, i) => S.outbreakOn(HOENN, DAY + i));
  assert.equal(new Set(round.map((day) => day.species)).size, emerald.outbreaks.length);
  assert.equal(new Set(Array.from({ length: 365 }, (_, i) => S.outbreakOn(HOENN, DAY + i).road)).size, ROADS.filter((road) => !S.inSafari(HOENN, road)).length, "the road is drawn anew each day");
  assert.equal(S.outbreakOn({ ...HOENN, art: { locations: {} } }, DAY), null, "art without roads");
});

test("a water route can be walked to, but has no trainers and no swarms, and its land has everyone", () => {
  for (const key of SEAS) {
    assert.equal(S.mapAt(HOENN, key).map, HOENN.art.locations[key]);
    assert.equal(S.landPool(HOENN, key, DAY), emerald.wild);
    assert.equal(rivalOn(HOENN, starter(), { spaceId: "s", road: key, now: START }), null);
    assert.ok(emerald.outbreaks.every((_, i) => S.outbreakOn(HOENN, DAY + i).road !== key));
  }
});

test("the PC sorts and filters, newest first by default, and an egg keeps its secret", () => {
  const at = (n) => ({ met: { at: n, level: 5, how: "wild" } }), iv = (n) => Array(6).fill(n);
  const own = { ...starter(), mons: { ...starter().mons,
    2: mon("ralts", 30, { id: "2", ivs: iv(3), ...at(10) }), 3: mon("aron", 9, { id: "3", ivs: iv(31), shiny: true, ...at(40) }),
    4: mon("gyarados", 50, { id: "4", ivs: iv(9), ...at(20) }), 5: mon("abra", 99, { id: "5", ivs: iv(30), shiny: true, egg: 3, ...at(30) }) } };
  const ids = (view) => R.boxList(own, view).map((m) => m.id);
  assert.deepEqual(ids(), ["3", "5", "4", "2"]);
  assert.deepEqual(ids({ sort: "level" }), ["4", "2", "3", "5"]);
  assert.deepEqual(ids({ sort: "dex" }), ["4", "2", "3", "5"]);
  assert.deepEqual(ids({ sort: "ivs" }), ["3", "4", "2", "5"]);
  assert.deepEqual([ids({ type: "water" }), ids({ type: "psychic" }), ids({ shiny: true }), ids({ evolves: true })], [["4"], ["2"], ["3"], ["3", "2"]]);
  assert.deepEqual(ids({ type: "psychic", shiny: true }), []);
});

test("a Master Ball always catches, is used up only when thrown, and is never found or held", () => {
  const waiting = { id: "50", species: "mewtwo", level: 40, shiny: false, ball: "poke", at: START }, env = { at: START, rand16: () => 65535 };
  const own = { ...starter(), nextId: 60, wild: [waiting, { ...waiting, id: "51" }], items: { master_ball: 1 } };
  assert.equal(R.throwBalls(own, ["50"], env).thrown[0].got, false);
  const { roster, thrown } = R.throwBalls(own, ["50", "51"], { ...env, master: true });
  assert.deepEqual(thrown.map(({ foe, got }) => [foe.id, foe.ball, got]), [["50", "master", true]], "one ball, one Pokémon");
  assert.deepEqual([roster.items.master_ball, roster.wild.map((f) => f.id), roster.mons[50].species], [undefined, ["51"], "mewtwo"]);
  assert.equal(R.throwBalls(roster, ["51"], { ...env, master: true }).roster, roster, "none left");
  const full = { ...own, mons: Object.fromEntries(Array.from({ length: R.ROSTER_CAP }, (_, i) => [i + 1, own.mons[1]])) };
  assert.equal(R.throwBalls(full, ["50"], { ...env, master: true }).roster.items.master_ball, 1, "a full PC keeps the ball");
  assert.equal(R.applyItem(own, "1", "master_ball", { at: START, hour: 15 }).roster, own);
  let found = starter();
  const rand16 = lcg(5);
  for (let i = 0; i < 1500; i++) found = R.battleInGrass(found, { by: "1", foe: { species: "zigzagoon", level: 2, ball: "poke" } }, envAt(START, { rand16 })).roster;
  assert.ok(Object.keys(found.items).length > 15 && !found.items.master_ball);
  for (const key of BATTLE_ITEMS) assert.ok(found.items[key] > 0, `${key} is found like any other`);
});

const BATTLE_ITEMS = ["super_potion", "hyper_potion", "full_heal", "revive", "elixir"];
test("items for battles can't be given to a Pokémon, and are used up one at a time", () => {
  assert.deepEqual(Object.keys(R.ITEMS).filter(R.forBattle), BATTLE_ITEMS);
  const own = { ...starter(), items: { revive: 2, rare_candy: 1 } };
  for (const key of BATTLE_ITEMS) assert.equal(R.applyItem({ ...own, items: { [key]: 1 } }, "1", key, { at: START, hour: 15 }).roster.mons[1].item, null);
  assert.equal(R.applyItem(own, "1", "revive", { at: START, hour: 15 }).roster, own);
  const one = R.useUp(own, "revive"), none = R.useUp(one, "revive");
  assert.deepEqual([own.items.revive, one.items, none.items], [2, { revive: 1, rare_candy: 1 }, { rare_candy: 1 }]);
  assert.equal(R.useUp(none, "revive"), none);
  assert.equal(R.useUp(own, "rare_candy"), own, "not one for battles");
});

test("each Pokédex milestone pays once, also for species caught before milestones existed", () => {
  const caughtN = (n) => ({ ...starter(), dex: { seen: {}, caught: Object.fromEntries(POKEDEX.slice(0, n).map((species) => [species, START])) } });
  const { prizes, ...old } = caughtN(26);
  let own = R.readRoster(old);
  assert.deepEqual([own.version, own.prizes, R.nextMilestone(own).need], [1, [], 10]);
  own = R.claimPrize(own, 10, START);
  assert.deepEqual([own.items.rare_candy, own.items.link_cable, R.nextMilestone(own).need], [2, 1, 25]);
  assert.equal(R.claimPrize(own, 10, START), own, "once");
  own = R.claimPrize(own, 25, START);
  assert.equal(R.claimPrize(own, 50, START), own, "not yet");
  assert.equal(R.claimPrize(own, 11, START), own);
  let all = caughtN(386);
  for (const { need } of R.MILESTONES) all = R.claimPrize(R.readRoster(JSON.parse(JSON.stringify(all))), need, START);
  assert.deepEqual([R.MILESTONES.map(({ need }) => need), all.items.master_ball, R.nextMilestone(all)], [[10, 25, 50, 100, 150, 200, 300, 386], 7, null]);
});

const allBadges = { badges: Object.fromEntries(["roxanne", "brawly", "wattson", "flannery", "norman", "winona", "tate_and_liza", "juan"].map((key) => [key, 1])), rest: false };
const legendsOf = (own) => own.wild.filter((f) => f.balls);
/** Finish tasks until a legendary shows up; also returns how many it took. */
const callLegend = (own, extra = {}, limit = 3000, rand16 = lcg(21)) => {
  let tasks = 0;
  const before = legendsOf(own).length, ball = extra.ball ?? "great";
  while (legendsOf(own).length === before && tasks < limit) {
    own = finish(own, [actor("a:t1", "done", { foe: () => ({ species: "zigzagoon", shiny: false, ball }) })], envAt(START, { rand16, legends: emerald.legends, weather: "clear", ...extra }));
    tasks++;
  }
  return { own, tasks };
};

test("with eight Badges a task now and then draws a legendary you don't have, by the weather", () => {
  const { gym, ...old } = starter(), seven = { ...allBadges.badges };
  delete seven.juan;
  assert.equal(legendsOf(callLegend(R.readRoster({ ...old, gym: { badges: seven } }), {}, 400).own).length, 0, "not with seven");
  const own = { ...starter(), gym: allBadges };
  const times = Array.from({ length: 60 }, (_, i) => callLegend(own, {}, 3000, lcg(i * 31 + 1)).tasks), mean = times.reduce((a, b) => a + b) / times.length;
  assert.ok(mean > 25 && mean < 60, `about 1 in 40 tasks: ${mean}`);
  const [foe] = legendsOf(callLegend(own, { weather: "drought" }).own);
  assert.deepEqual([foe.species, foe.level, foe.balls, foe.ball], ["groudon", 50, 10, "great"]);
  const wet = callLegend(own, { weather: "rain", ball: "master" }).own;
  assert.deepEqual(legendsOf(wet).map((f) => [f.species, f.ball]), [["kyogre", "ultra"]], "never a free Master Ball");
  assert.ok(wet.dex.seen.kyogre && !wet.dex.caught.kyogre);
  let all = own;
  for (const _ of emerald.legends) all = callLegend(all, { weather: "drought" }).own;
  assert.deepEqual([legendsOf(all).map((f) => f.species).sort(), legendsOf(all)[0].species, legendsOf(all).at(-1).species], [[...emerald.legends].sort(), "groudon", "kyogre"],
    "each waits once; Kyogre comes without rain only when no other is left");
  assert.ok(all.wild.filter((f) => !f.balls).length > 0, "ordinary foes still come");
  assert.equal(legendsOf(callLegend(all, {}, 300).own).length, emerald.legends.length);
  const caught = { ...own, dex: { seen: {}, caught: Object.fromEntries(emerald.legends.map((species) => [species, 1])) } };
  assert.equal(legendsOf(callLegend(caught, {}, 300).own).length, 0);
});

test("a legendary takes ten throws, isn't pushed out, and then it is gone", () => {
  let own = { ...starter(), gym: allBadges, wild: [{ id: "90", species: "mewtwo", level: 50, shiny: false, ball: "ultra", at: START, balls: 10 }], nextId: 100, items: { master_ball: 1 } };
  for (const name of ["ralts", "aron", "numel", "zubat", "abra", "bagon", "onix", "eevee", "ditto", "snorunt", "absol", "feebas"]) own = finish(own, [actor("a:t1", "done", { foe: () => ({ species: name, shiny: false, ball: "poke", level: 5 }) })]);
  assert.deepEqual([own.wild.length, own.wild[0].species], [11, "mewtwo"], "it doesn't take one of the ten places");
  const env = { at: START, rand16: () => 65535 };
  let left = own;
  for (let i = 9; i >= 0; i--) { const { roster, thrown } = R.throwBalls(left, ["90"], env); left = roster; assert.deepEqual([thrown[0].got, thrown[0].left], [false, i]); }
  assert.ok(!left.wild.some((f) => f.id === "90") && !left.mons[90]);
  const got = R.throwBalls(own, ["90"], { ...env, rand16: () => 0 });
  assert.deepEqual([got.roster.mons[90].species, got.roster.mons[90].level, legendsOf(got.roster).length], ["mewtwo", 50, 0]);
  assert.ok(R.throwBalls(own, ["90"], { ...env, master: true }).roster.mons[90]);
});

test("every Pokémon, move, ability and egg group has a Chinese name", () => {
  const zh = /^[^a-z]*\p{Script=Han}[^a-z]*$/u;
  const growth = Object.values(GROWTH);
  const shown = [...POKEDEX.map((key) => [key, monLabel(key)]), ...MOVES.map((key, i) => [key, G.moveLabel(i)]),
    ...growth.flatMap(({ abilities }) => abilities.map((key) => [key, ABILITY_NAMES[key]])),
    ...growth.flatMap(({ groups }) => groups.map((key) => [key, GROUP_NAMES[key]]))];
  assert.deepEqual(shown.filter(([, name]) => !zh.test(name ?? "")), []);
  assert.equal(new Set(POKEDEX.map(monLabel)).size, POKEDEX.length);
  // Seeds enough to reach each animated move of a type, Gen 4 ones included.
  for (const [type, list] of Object.entries(MOVES_BY_TYPE)) {
    const species = POKEDEX.find((key) => pickAttack(key).type === type);
    if (!species) continue;
    const names = new Set(Array.from({ length: 60 }, (_, i) => pickAttack(species, false, `t${i}`).name));
    assert.equal(names.size, list.length, type);
    for (const name of names) assert.match(name, zh);
  }
});

test("the sprite picker finds a Pokémon by its Chinese name, English name or number", () => {
  const source = readFileSync(new URL("../mods/herdrmon/sprites.js", import.meta.url), "utf8");
  const method = source.slice(source.indexOf("  filteredMons() {"), source.indexOf("\n  }\n", source.indexOf("  filteredMons() {")) + 5);
  const Picker = runInNewContext(`(class { ${method} })`, { monLabel, checking: () => false });
  const search = (query) => Array.from(Object.assign(new Picker(), { X: { key: "emerald", pokedex: POKEDEX }, tab: "all", query }).filteredMons(), ({ sp }) => sp);
  for (const [query, species] of [["皮卡丘", "pikachu"], ["Pikachu", "pikachu"], ["#025", "pikachu"], ["Mr. Mime", "mr_mime"], ["mr_mime", "mr_mime"], ["Ho-Oh", "ho_oh"], ["Farfetch'd", "farfetchd"]]) {
    assert.deepEqual(search(query), [species], query);
  }
  assert.deepEqual(search("沒有這隻"), []);
  assert.equal(search("").length, POKEDEX.length);
});

test("the story says the lines of docs/story-lines.md, word for word and in order", () => {
  const table = readFileSync(new URL("../docs/story-lines.md", import.meta.url), "utf8").split("## 事件")[1].split("\n## ")[0];
  const rows = [...table.matchAll(/^\| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)].slice(1).map(([, id, name, lines]) => ({ id, name, text: lines.replaceAll("／", "\n") }));
  // 8-3 has no speaker of its own: 米可利 goes on. 8-4 names its two speakers line by line.
  const at = rows.findIndex(({ id }) => id === "8-3"), [scene] = rows.splice(at, 1);
  rows[at - 1].text += `\n${scene.text}`;
  const expected = rows.map(({ id, name, text }) => [name, id === "8-4" ? text : `${name}：${text}`]);
  assert.equal(expected.length, 15);
  assert.deepEqual(Story.STORY.map(({ name, text }) => [name, text]), expected);
  assert.equal(new Set(Story.STORY.map(({ id }) => id)).size, 15);
});

test("four events break off for a battle and go on once it is won, without losing a word", () => {
  const parts = Story.STORY.flatMap((event) => {
    const before = Story.tellOf(starter(), event), after = Story.tellOf({ ...starter(), storyWon: event.id }, event);
    assert.equal(after.battle, false);
    if (!before.battle) { assert.deepEqual([before.text, after.text], [event.text, event.text]); return []; }
    assert.ok([before, after].every(({ text }) => text.startsWith(`${event.name}：`)), "both say who speaks");
    assert.equal(`${before.text}\n${after.text.slice(event.name.length + 1)}`, event.text);
    return [[event.id, after.text.split(/[：。！，]/)[1]]];
  });
  assert.deepEqual(parts, [["3-2", "……輸了"], ["4", "呼呼呼……這次算我讓你"], ["8-1", "有了朱紅色寶珠"], ["final-1", "……還是你厲害"]]);
});

test("each of the 13 in the League has the lines of docs/story-lines.md, word for word", () => {
  const table = readFileSync(new URL("../docs/story-lines.md", import.meta.url), "utf8").split("## 道館、四天王與冠軍")[1];
  const rows = [...table.matchAll(/^\| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)].slice(1).map(([, name, ...lines]) => [name, ...lines.map((text) => text.replaceAll("／", "\n"))]);
  assert.equal(rows.length, 13);
  assert.deepEqual(LEAGUE.map(({ key, name }) => [name, Story.LEAGUE_LINES[key]?.before, Story.LEAGUE_LINES[key]?.after]), rows);
});

test("the story waits for a starter and for Badges, survives a save, and only the next event can be finished", () => {
  const reload = (own) => R.readRoster(JSON.parse(JSON.stringify(own)));
  assert.equal(Story.nextStory(R.readRoster(null)), null, "nobody before a starter");
  const { story, ...old } = starter(), badges = { roxanne: 1, brawly: 1, wattson: 1 };
  let own = R.readRoster({ ...old, gym: { badges, rest: false } });
  assert.equal(own.storyWon, null);
  const [first, second, third] = Story.STORY;
  assert.equal(Story.nextStory(own), first, "a save from before the story starts at the beginning, whatever its Badges");
  for (const { id } of [second, Story.STORY.at(-1)]) assert.equal(Story.finishStory(own, id), own, "nothing is skipped");
  own = Story.finishStory(own, first.id);
  assert.equal(Story.finishStory(own, first.id), own, "a second press changes nothing");
  assert.equal(Story.nextStory(reload(own)), second);
  own = { ...Story.finishStory(own, second.id), gym: { badges: {}, rest: false } };
  assert.equal(Story.nextStory(own), null);
  assert.equal(Story.finishStory(own, third.id), own);
  assert.equal(Story.nextStory({ ...own, gym: { badges: { roxanne: 1 }, rest: false } }), third);
});

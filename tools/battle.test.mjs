import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { GROWTH, MOVES } from "../mods/herdrmon/editions/growth-data.js";
import { LEADERS, MOVE_STATS, ROAD_WILD, TYPE_CHART } from "../mods/herdrmon/editions/battle-data.js";
import { monTypes, POKEDEX } from "../mods/herdrmon/editions/pokedex.js";
import emerald from "../mods/herdrmon/editions/emerald.js";

const stats = (move) => MOVE_STATS[MOVES.indexOf(move)];

test("battle data matches Emerald, and saved move indexes still name the same moves", () => {
  assert.equal(MOVE_STATS.length, MOVES.length);
  assert.equal(createHash("sha1").update(MOVES.slice(0, 334).join()).digest("hex"), "8304d1559aded3f50bf5f29418d53cfb689b0bac", "saves hold these indexes: only append");
  assert.deepEqual(stats("flamethrower"), ["fire", 95, 100]);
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

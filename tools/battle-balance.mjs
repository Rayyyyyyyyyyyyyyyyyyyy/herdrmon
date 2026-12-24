// How often a fair party beats each leader, by level: node tools/battle-balance.mjs [trials]
// A fair party has the leader's size and levels, plus `by`: a starter and roads' own Pokémon, evolved as
// far as their level takes them, with the moves they learn on the way and random natures and IVs.
import { pathToFileURL } from "node:url";
import { fight } from "../mods/herdrmon/battle.js";
import { evolutionOf, makeMon, MAX_LEVEL } from "../mods/herdrmon/growth.js";
import { LEAGUE } from "../mods/herdrmon/league.js";
import { MAIN_AGENTS } from "../mods/herdrmon/editions/emerald.js";
import emerald from "../mods/herdrmon/editions/emerald.js";
import { ROAD_WILD } from "../mods/herdrmon/editions/battle-data.js";

export const lcg = (seed) => () => (seed = (Math.imul(seed, 0x41C64E6D) + 0x6073) >>> 0) >>> 16;
const STARTERS = MAIN_AGENTS.map((key) => emerald.partners[key][0]), ROADS = [...new Set(Object.values(ROAD_WILD).flat())];

function grown(species, level, rand16) {
  let mon = makeMon({ id: "0", species, level, how: "wild", at: 0 }, rand16);
  for (let to; (to = evolutionOf(mon, { by: "level", hour: 15 }));) mon = { ...makeMon({ id: "0", species: to, level, how: "wild", at: 0 }, rand16), pid: mon.pid, ivs: mon.ivs };
  return mon;
}
export function winRate(leader, by, trials, seed = 1) {
  const rand16 = lcg(seed);
  let won = 0;
  for (let i = 0; i < trials; i++) {
    const levels = leader.party.map(({ level }) => Math.min(MAX_LEVEL, Math.max(2, level + by))).sort((a, b) => b - a);
    const party = levels.map((level, slot) => grown(slot ? ROADS[rand16() % ROADS.length] : STARTERS[i % STARTERS.length], level, rand16));
    won += fight(party, leader.party, rand16).won;
  }
  return won / trials;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const trials = Number(process.argv[2] ?? 2000), steps = [-5, 0, 5, 10, 15];
  console.log(["", ...steps.map((by) => `${by >= 0 ? "+" : ""}${by}`)].join("\t"));
  for (const leader of LEAGUE) console.log([leader.key.padEnd(13), ...steps.map((by) => `${Math.round(winRate(leader, by, trials) * 100)}%`)].join("\t"));
}

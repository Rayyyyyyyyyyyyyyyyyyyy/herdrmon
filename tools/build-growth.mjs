// Extracts Emerald's growth data (base stats, EXP curves, yields, abilities, breeding, level-up
// and machine moves and evolutions) for all 386 Pokémon from pret/pokeemerald, at the revision the art uses,
// into mods/herdrmon/editions/growth-data.js, and its battle data (moves, type chart, Gym, League and
// story parties, land Pokémon of each road) into battle-data.js. Both are committed; rerun only to regenerate:
//   node tools/build-growth.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import emerald, { encounterMapOf } from "./editions/emerald.mjs";
import { POKEDEX } from "../mods/herdrmon/editions/pokedex.js";
import runtime from "../mods/herdrmon/editions/emerald.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const { url, revision } = emerald.decomp;
const cache = join(ROOT, ".cache", "growth", revision);

async function source(path) {
  const file = join(cache, basename(path));
  if (!existsSync(file)) {
    const from = `${url.replace("github.com", "raw.githubusercontent.com")}/${revision}/src/${path}`;
    const res = await fetch(from, { signal: AbortSignal.timeout(40000) });
    if (!res.ok) throw new Error(`${from}: HTTP ${res.status}`);
    mkdirSync(cache, { recursive: true });
    writeFileSync(file, await res.text());
  }
  return readFileSync(file, "utf8");
}

const [infoH, learnH, pointersH, evoH, machinesH, movesH, partiesH, battleC, dexH, utilC, encounters] = await Promise.all([
  ...["species_info.h", "level_up_learnsets.h", "level_up_learnset_pointers.h", "evolution.h", "tmhm_learnsets.h"].map((name) => `data/pokemon/${name}`),
  "data/battle_moves.h", "data/trainer_parties.h", "battle_main.c", "data/pokemon/pokedex_entries.h", "battle_util.c", "data/wild_encounters.json"].map(source));

const constants = { STANDARD_FRIENDSHIP: 70, MON_MALE: 0, MON_FEMALE: 254, MON_GENDERLESS: 255 };
const gender = (text) => {
  const pct = /PERCENT_FEMALE\(([\d.]+)\)/.exec(text);
  return pct ? Math.min(254, Math.floor(Number(pct[1]) * 255 / 100)) : number(text);
};
const number = (text) => {
  const value = constants[text.trim()] ?? Number(text);
  if (!Number.isFinite(value)) throw new Error(`unreadable number: ${text}`);
  return value;
};
const low = (text, prefix) => text.trim().replace(prefix, "").toLowerCase();
const STATS = ["HP", "Attack", "Defense", "Speed", "SpAttack", "SpDefense"];

const blocks = new Map([...infoH.matchAll(/\[SPECIES_(\w+)\]\s*=\s*\{\n([\s\S]*?)\n {4}\}/g)].map((m) => [m[1].toLowerCase(), m[2]]));
const learnsets = new Map([...learnH.matchAll(/(s\w+LevelUpLearnset)\[\]\s*=\s*\{([\s\S]*?)\};/g)]
  .map((m) => [m[1], [...m[2].matchAll(/LEVEL_UP_MOVE\(\s*(\d+),\s*MOVE_(\w+)\)/g)].map((x) => [Number(x[1]), x[2].toLowerCase()])]));
const pointers = new Map([...pointersH.matchAll(/\[SPECIES_(\w+)\]\s*=\s*(s\w+)/g)].map((m) => [m[1].toLowerCase(), m[2]]));
const evolutions = new Map([...evoH.matchAll(/\[SPECIES_(\w+)\]\s*=\s*\{((?:\{[^}]*\}[,\s]*)+)\}/g)]
  .map((m) => [m[1].toLowerCase(), [...m[2].matchAll(/\{EVO_(\w+),\s*(\w+),\s*SPECIES_(\w+)\}/g)]
    .map((x) => [x[1].toLowerCase(), /^\d+$/.test(x[2]) ? Number(x[2]) : low(x[2], "ITEM_"), x[3].toLowerCase()])]));

const moves = [], moveIndex = new Map();
const moveId = (name) => {
  if (!moveIndex.has(name)) { moveIndex.set(name, moves.length); moves.push(name); }
  return moveIndex.get(name);
};
const growth = {};
for (const species of POKEDEX) {
  const block = blocks.get(species), learn = learnsets.get(pointers.get(species));
  if (!block || !learn?.length) throw new Error(`no growth data for ${species}`);
  const field = (name) => {
    const m = new RegExp(`\\.${name}\\s*=\\s*(\\{[^}]*\\}|[^\\n]*?),?\\s*(?:\\n|$)`).exec(block);
    if (!m) throw new Error(`${species}: missing ${name}`);
    return m[1].replace(/,$/, "");
  };
  const list = (name, prefix) => [...new Set(field(name).replace(/[{}]/g, "").split(",").map((x) => low(x, prefix)))].filter((x) => x && x !== "none");
  growth[species] = {
    base: STATS.map((s) => number(field(`base${s}`))),
    ev: STATS.map((s) => number(field(`evYield_${s}`))),
    exp: number(field("expYield")), rate: low(field("growthRate"), "GROWTH_"), catch: number(field("catchRate")),
    gender: gender(field("genderRatio")), cycles: number(field("eggCycles")), friendship: number(field("friendship")),
    groups: list("eggGroups", "EGG_GROUP_"), abilities: list("abilities", "ABILITY_"),
    learn: learn.flatMap(([level, move]) => [level, moveId(move)]),
    ...(evolutions.has(species) ? { evo: evolutions.get(species) } : {}),
  };
}

const LEADERS = ["Roxanne1", "Brawly1", "Wattson1", "Flannery1", "Norman1", "Winona1", "TateAndLiza1", "Juan1",
  "Sidney", "Phoebe", "Glacia", "Drake", "Wallace"];
const one = (pattern, text, what) => {
  const m = pattern.exec(text);
  if (!m) throw new Error(`no ${what}`);
  return m[1];
};
/** The game's GiveBoxMonInitialMoveset(): the last four moves learned by `level`. */
const learnedBy = (species, level) => {
  const { learn } = growth[species];
  let known = [];
  for (let i = 0; i < learn.length; i += 2) if (learn[i] <= level && !known.includes(learn[i + 1])) known = [...known, learn[i + 1]].slice(-4);
  return known;
};
const partyOf = (name) => {
  const body = one(new RegExp(`sParty_${name}\\[\\] = \\{([\\s\\S]*?)\\n\\};`), partiesH, `party of ${name}`);
  // Without their Berries, which these battles don't have.
  const party = [...body.matchAll(/\.iv = (\d+),\s*\.lvl = (\d+),\s*\.species = SPECIES_(\w+),\s*(?:\.heldItem = ITEM_(\w+),\s*)?(?:\.moves = \{([^}]*)\})?/g)].map((m) => {
    const species = m[3].toLowerCase(), level = Number(m[2]);
    return { species, level, iv: Math.floor(Number(m[1]) * 31 / 255),
      ...(m[4] && !/^NONE$|_BERRY$/.test(m[4]) ? { item: m[4].toLowerCase() } : {}),
      moves: m[5]?.split(",").map((x) => low(x, "MOVE_")).filter((x) => x !== "none").map(moveId) ?? learnedBy(species, level) }; // new ones go last: saves hold indexes
  });
  if (!party.length || party.some(({ species }) => !growth[species])) throw new Error(`unreadable party of ${name}`);
  return party;
};
const leaders = LEADERS.map((name) => ({ key: name.replace(/1$/, "").replace(/(?<=[a-z])(?=[A-Z])/g, "_").toLowerCase(), party: partyOf(name) }));

// After the leaders' moves: saves hold indexes, so new ones go last.
const machines = new Map([...machinesH.matchAll(/\[SPECIES_(\w+)\]\s*=\s*\{([\s\S]*?)(?=\n {4}\[SPECIES_|\n\};)/g)]
  .map((m) => [m[1].toLowerCase(), [...m[2].matchAll(/\.(\w+)\s*=\s*TRUE/g)].map((x) => x[1].toLowerCase())]));
for (const species of POKEDEX) {
  if (!machines.has(species)) throw new Error(`no machine moves for ${species}`);
  growth[species].tm = machines.get(species).map(moveId);
}

// Whom you battle in the story: [event, party]. Last again, for new moves.
const storyParties = [["3-2", "WallyMauville"], ["4", "MaxieMtChimney"], ["8-1", "Archie"], ["final-1", "WallyVR1"]].map(([key, name]) => ({ key, party: partyOf(name) }));

// Two turns for one hit, a useless turn after it, or the user faints: worth half in a one-hit-a-turn battle.
const HALF = new Set(["RAZOR_WIND", "SKULL_BASH", "SKY_ATTACK", "SOLAR_BEAM", "SEMI_INVULNERABLE", "FOCUS_PUNCH", "SPIT_UP", "RECHARGE", "EXPLOSION"]);
// It touches, Protect stops it, Magic Coat sends it back, Snatch steals it, Mirror Move copies it, King's Rock works with it.
const FLAGS = { MAKES_CONTACT: "C", PROTECT_AFFECTED: "P", MAGIC_COAT_AFFECTED: "M", SNATCH_AFFECTED: "S", MIRROR_MOVE_AFFECTED: "R", KINGS_ROCK_AFFECTED: "K" };
const SOUNDS = one(/sSoundMovesTable\[\] =\s*\{([^}]*)\}/, utilC, "sound moves").match(/MOVE_\w+/g);
/** Whether Pressure costs it more. */
const isAimed = (block, effect) => /target = MOVE_TARGET_(SELECTED|BOTH|FOES_AND_ALLY|OPPONENTS_FIELD)/.test(block) || ["IMPRISON", "PERISH_SONG"].includes(effect);
const moveStats = moves.map((name) => {
  const block = one(new RegExp(`\\[MOVE_${name.toUpperCase()}\\] =\\s*\\{([\\s\\S]*?)\\n {4}\\}`), movesH, `move ${name}`);
  const field = (key) => one(new RegExp(`\\.${key} = (-?\\w+)`), block, `${key} of ${name}`);
  const effect = field("effect").replace("EFFECT_", ""), power = Number(field("power"));
  // Power 1 marks damage worked out elsewhere: one-hit KOs, fixed damage, or by weight or friendship.
  return [low(field("type"), "TYPE_"), power === 1 || effect === "DREAM_EATER" ? 0 : HALF.has(effect) ? power / 2 : power, Number(field("accuracy")),
    Number(field("pp")), effect.toLowerCase(), Number(field("secondaryEffectChance")), Number(field("priority")),
    Object.entries(FLAGS).filter(([flag]) => block.includes(`FLAG_${flag}`)).map(([, letter]) => letter).join("") + (SOUNDS.includes(`MOVE_${name.toUpperCase()}`) ? "N" : "") + (isAimed(block, effect) ? "T" : "")];
});

const weights = Object.fromEntries(POKEDEX.map((species) => [species, Number(one(new RegExp(`\\[NATIONAL_DEX_${species.toUpperCase()}\\] =[\\s\\S]*?\\.weight = (\\d+)`), dexH, `weight of ${species}`))]));

const typeChart = {};
for (const [, attack, defend, by] of one(/gTypeEffectiveness\[\d+\] =\s*\{([\s\S]*?)\};/, battleC, "type chart")
  .matchAll(/TYPE_(\w+), TYPE_(\w+), TYPE_MUL_(\w+)/g)) {
  if (attack === "FORESIGHT" || attack === "ENDTABLE") continue;
  (typeChart[attack.toLowerCase()] ??= {})[defend.toLowerCase()] = { NO_EFFECT: 0, NOT_EFFECTIVE: 0.5, SUPER_EFFECTIVE: 2 }[by];
}

const wild = JSON.parse(encounters).wild_encounter_groups.find(({ label }) => label === "gWildMonHeaders");
const landRates = wild.fields.find(({ type }) => type === "land_mons").encounter_rates;
const linked = new Set(runtime.links.flat().map(([key]) => key));
const roadWild = Object.fromEntries(runtime.locations.filter(({ key }) => linked.has(key)).sort((a, b) => a.key < b.key ? -1 : 1).flatMap((place) => {
  const land = wild.encounters.find(({ map }) => map === encounterMapOf(place))?.land_mons, rates = {};
  // A water route. The land Pokémon of Route 130 live on Mirage Island, which its everyday layout leaves out.
  if (!land || place.key === "route130") return [];
  for (const [i, { species }] of land.mons.entries()) { const key = low(species, "SPECIES_"); rates[key] = (rates[key] ?? 0) + landRates[i]; }
  return [[place.key, Object.keys(rates).sort((a, b) => rates[b] - rates[a])]];
}));

const roadRate = Object.fromEntries(Object.keys(roadWild).map((key) => [key,
  wild.encounters.find(({ map }) => map === encounterMapOf(runtime.locations.find((place) => place.key === key))).land_mons.encounter_rate]));

const out = join(ROOT, "mods", "herdrmon", "editions", "growth-data.js");
writeFileSync(out, `// Generated by tools/build-growth.mjs from pret/pokeemerald @ ${revision}. Do not edit.
// base and ev follow the game's order: HP, Attack, Defense, Speed, Sp. Atk, Sp. Def.
// learn is [level, index into MOVES, …]; tm the moves of the TMs and HMs it can use; evo is [[method, level or item, species], …].

export const MOVES = ${JSON.stringify(moves)};

export const GROWTH = {
${Object.entries(growth).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n")}
};
`);
const lines = (list) => list.map((x) => `  ${JSON.stringify(x)},`).join("\n");
const entries = (record) => Object.entries(record).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join("\n");
writeFileSync(join(dirname(out), "battle-data.js"), `// Generated by tools/build-growth.mjs from pret/pokeemerald @ ${revision}. Do not edit.
// MOVE_STATS shares its indexes with MOVES in growth-data.js: [type, power, accuracy, pp, effect, chance, priority, flags],
// power 0 without damage, accuracy 0 never misses, chance in % of an attack's side effect, the higher priority goes
// first, flags: ${Object.entries(FLAGS).map(([flag, letter]) => `${letter} ${flag.toLowerCase()}`).join(", ")},
// N sound, T Pressure costs it more. Moves that charge, need a rest or faint their user have half power.

export const MOVE_STATS = ${JSON.stringify(moveStats)};

// In hectograms.
export const WEIGHTS = ${JSON.stringify(weights)};

// Attacking type → defending type → 0 | 0.5 | 2. Pairs that aren't listed are 1.
export const TYPE_CHART = {
${entries(typeChart)}
};

// The eight Gym Leaders, the Elite Four and the Champion, in the order they are challenged.
export const LEADERS = [
${lines(leaders)}
];

// Whom you battle in the story, by the event's id.
export const STORY_PARTIES = [
${lines(storyParties)}
];

// The land Pokémon of each road, most common first.
export const ROAD_WILD = {
${entries(roadWild)}
};

// How often they come: 20 is a step in nine.
export const ROAD_RATE = ${JSON.stringify(roadRate)};
`);
console.log(`${POKEDEX.length} Pokémon, ${moves.length} moves, ${evolutions.size} evolving species → ${out}`);

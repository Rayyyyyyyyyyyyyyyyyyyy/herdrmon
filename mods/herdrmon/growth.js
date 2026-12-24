// Gen 3 growth rules for one Pokémon: EXP curves, stats, natures, effort values, friendship,
// moves, evolution and breeding. Pure: callers supply randomness (rand16) and the clock.
//
// A mon is plain JSON:
//   { id, species, pid, shiny, exp, level, ivs[6], evs[6], friendship, beauty, moves[≤4], learn[],
//     item, pokerus, evo, met: { at, level, how }, egg? }
// Stat arrays keep the game's order: HP, Attack, Defense, Speed, Sp. Atk, Sp. Def.
import { GROWTH, MOVES } from "./editions/growth-data.js";
import { MOVE_NAMES } from "./editions/names.js";

export const MAX_LEVEL = 100;
export const STAT_LABELS = Object.freeze(["HP", "攻擊", "防禦", "速度", "特攻", "特防"]);
export const TYPE_LABELS = Object.freeze({ normal: "一般", fire: "火", water: "水", grass: "草", electric: "電", ice: "冰", fighting: "格鬥", poison: "毒", ground: "地面",
  flying: "飛行", psychic: "超能力", bug: "蟲", rock: "岩石", ghost: "幽靈", dragon: "龍", dark: "惡", steel: "鋼" });
export const NATURES = Object.freeze(["勤奮", "怕寂寞", "勇敢", "固執", "頑皮", "大膽", "坦率", "悠閒", "淘氣", "樂天",
  "膽小", "急躁", "認真", "爽朗", "天真", "內斂", "慢吞吞", "冷靜", "害羞", "馬虎", "溫和", "溫順", "自大", "慎重", "浮躁"]);
const HATCH_LEVEL = 5, HATCH_FRIENDSHIP = 120, EV_CAP = 255, EV_TOTAL = 510;

export const growthOf = (species) => GROWTH[species] ?? GROWTH.kecleon;
export const moveLabel = (index) => MOVE_NAMES[MOVES[index]] ?? "?";
const sum = (list) => list.reduce((a, b) => a + b, 0);
const f = Math.floor;

const CURVES = {
  medium_fast: (n) => n ** 3,
  medium_slow: (n) => f(6 * n ** 3 / 5) - 15 * n * n + 100 * n - 140,
  fast: (n) => f(4 * n ** 3 / 5),
  slow: (n) => f(5 * n ** 3 / 4),
  erratic: (n) => n <= 50 ? f((100 - n) * n ** 3 / 50) : n <= 68 ? f((150 - n) * n ** 3 / 100)
    : n <= 98 ? f(f((1911 - 10 * n) / 3) * n ** 3 / 500) : f((160 - n) * n ** 3 / 100),
  fluctuating: (n) => n <= 15 ? f((f((n + 1) / 3) + 24) * n ** 3 / 50) : n <= 36 ? f((n + 14) * n ** 3 / 50)
    : f((f(n / 2) + 32) * n ** 3 / 50),
};
export const expAt = (species, level) => level <= 1 ? 1 : CURVES[growthOf(species).rate](Math.min(level, MAX_LEVEL));
export function levelAt(species, exp, from = 1) {
  let level = from;
  while (level < MAX_LEVEL && exp >= expAt(species, level + 1)) level++;
  return level;
}
/** EXP progress through the current level, 0–1. */
export function expRatio(mon) {
  if (mon.level >= MAX_LEVEL) return 1;
  const from = expAt(mon.species, mon.level), to = expAt(mon.species, mon.level + 1);
  return Math.min(1, Math.max(0, (mon.exp - from) / (to - from)));
}

/** How the later games' judge rates an IV. */
export const ivGrade = (iv) => iv === 31 ? "最棒" : iv === 30 ? "了不起" : iv > 25 ? "非常好" : iv > 15 ? "相當好" : iv ? "一般般" : "也許不行";
export const natureOf = (mon) => mon.pid % 25;
/** Which stats a nature raises and lowers (indexes 1–5), or null for a neutral one. */
export function natureEffect(nature) {
  const up = f(nature / 5) + 1, down = nature % 5 + 1;
  return up === down ? null : { up, down };
}
export function genderOf(mon) {
  const ratio = growthOf(mon.species).gender;
  if (ratio === 255) return null;
  if (ratio === 254) return "f";
  return ratio && (mon.pid & 0xFF) < ratio ? "f" : "m";
}
export function abilityOf(mon) {
  const { abilities } = growthOf(mon.species);
  return abilities[mon.pid & 1] ?? abilities[0];
}
export function statsOf(mon) {
  const { base } = growthOf(mon.species), effect = natureEffect(natureOf(mon));
  return base.map((b, i) => {
    const core = f((2 * b + mon.ivs[i] + f(mon.evs[i] / 4)) * mon.level / 100);
    if (i === 0) return mon.species === "shedinja" ? 1 : core + mon.level + 10;
    const value = core + 5;
    return effect?.up === i ? f(value * 110 / 100) : effect?.down === i ? f(value * 90 / 100) : value;
  });
}

const movesUpTo = (species, level) => {
  const { learn } = growthOf(species), out = [];
  for (let i = 0; i < learn.length; i += 2) if (learn[i] <= level && !out.includes(learn[i + 1])) out.push(learn[i + 1]);
  return out.slice(-4);
};
const movesAt = (species, level) => {
  const { learn } = growthOf(species), out = [];
  for (let i = 0; i < learn.length; i += 2) if (learn[i] === level) out.push(learn[i + 1]);
  return out;
};

const pidOf = (rand16) => { const lo = rand16(), hi = rand16(); return ((hi << 16) | lo) >>> 0; };
const ivsOf = (rand16) => {
  const a = rand16(), b = rand16();
  return [a & 31, (a >> 5) & 31, (a >> 10) & 31, b & 31, (b >> 5) & 31, (b >> 10) & 31];
};
export function makeMon({ id, species, level, shiny = false, how, at }, rand16) {
  return {
    id, species, pid: pidOf(rand16), shiny, level, exp: expAt(species, level), ivs: ivsOf(rand16), evs: [0, 0, 0, 0, 0, 0],
    friendship: growthOf(species).friendship, beauty: 0, moves: movesUpTo(species, level), learn: [],
    item: null, pokerus: null, evo: null, met: { at, level, how },
  };
}

// ---- growing ------------------------------------------------------------------------------------

/** Friendship steps shrink as it rises: [below 100, below 200, 200 and up]. */
export function befriend(mon, steps) {
  let by = Array.isArray(steps) ? steps[mon.friendship < 100 ? 0 : mon.friendship < 200 ? 1 : 2] : steps;
  if (by > 0 && mon.item === "soothe_bell") by = f(by * 150 / 100);
  mon.friendship = Math.min(255, Math.max(0, mon.friendship + by));
}

export function addEvs(mon, gains, cap = EV_CAP) {
  for (let i = 0; i < 6; i++) {
    const by = Math.min(gains[i], Math.max(0, cap - mon.evs[i]), EV_TOTAL - sum(mon.evs));
    if (by > 0) mon.evs[i] += by;
  }
}
/** Effort from beating `foe`: doubled by a Macho Brace, and again by Pokérus, even once cured. */
export function trainEvs(mon, foe) {
  const times = (mon.item === "macho_brace" ? 2 : 1) * (mon.pokerus ? 2 : 1);
  addEvs(mon, growthOf(foe).ev.map((n) => n * times));
}
/** A wild Pokémon is up to two levels below or one above yours; `roll` is any random integer. */
export const foeLevel = (level, roll) => Math.min(MAX_LEVEL, Math.max(2, level - 2 + roll % 4));
export const battleExp = (foe, level) => f(growthOf(foe).exp * level / 7);

/** Learn a move into a free slot; with four known it waits in `learn` for the player's choice. */
function learnMove(mon, move, auto) {
  if (mon.moves.includes(move) || mon.learn.includes(move)) return;
  if (mon.moves.length < 4) mon.moves.push(move);
  else if (auto) mon.moves = [...mon.moves.slice(1), move];
  else mon.learn.push(move);
}
/** Add EXP and take every level it earns. `auto` is the Day Care: new moves push out the oldest. */
export function gainExp(mon, amount, { auto = false } = {}) {
  const from = mon.level;
  mon.exp = Math.min(expAt(mon.species, MAX_LEVEL), mon.exp + Math.max(0, f(amount)));
  while (mon.level < MAX_LEVEL && mon.exp >= expAt(mon.species, mon.level + 1)) {
    mon.level++;
    if (!auto) befriend(mon, [5, 3, 2]);
    for (const move of movesAt(mon.species, mon.level)) learnMove(mon, move, auto);
  }
  return mon.level - from;
}

// ---- evolution ----------------------------------------------------------------------------------

const attack = (mon) => { const s = statsOf(mon); return Math.sign(s[1] - s[2]); };
const byLevel = (test) => (mon, need, { by }) => by === "level" && mon.level >= need && test(mon);
const friendly = (test) => (mon, _need, { by, hour }) => by === "level" && mon.friendship >= 220 && test(hour);
/** Emerald's clock: day is 12:00–23:59 and night 0:00–11:59. */
export const isDay = (hour) => hour >= 12;
const METHODS = {
  level: byLevel(() => true),
  level_ninjask: byLevel(() => true),
  level_shedinja: () => false, // comes along with Ninjask, see shedinjaOf
  level_atk_gt_def: byLevel((mon) => attack(mon) > 0),
  level_atk_lt_def: byLevel((mon) => attack(mon) < 0),
  level_atk_eq_def: byLevel((mon) => attack(mon) === 0),
  level_silcoon: byLevel((mon) => (mon.pid >>> 16) % 10 <= 4),
  level_cascoon: byLevel((mon) => (mon.pid >>> 16) % 10 > 4),
  friendship: friendly(() => true),
  friendship_day: friendly(isDay),
  friendship_night: friendly((hour) => !isDay(hour)),
  beauty: (mon, need, { by }) => by === "level" && mon.beauty >= need,
  item: (_mon, need, { by }) => by === need,
  trade: (_mon, _need, { by }) => by === "link_cable",
  trade_item: (mon, need, { by }) => by === "link_cable" && mon.item === need,
};
/** The species `mon` evolves into for a cause: `by` is "level", "link_cable" or a stone's key. */
export function evolutionOf(mon, cause) {
  if (mon.item === "everstone" && (cause.by === "level" || cause.by === "link_cable")) return null;
  return (growthOf(mon.species).evo ?? []).find(([method, need]) => METHODS[method](mon, need, cause))?.[2] ?? null;
}
const LEVELED = Object.entries(GROWTH).flatMap(([from, { evo = [] }]) => evo.filter(([method]) => method.startsWith("level") && method !== "level_shedinja").map(([, need, to]) => ({ from, need, to })));
/** What a wild `species` is at `level`: no further than its level takes it, and no less. `roll` picks where a line parts. */
export function wildForm(species, level, roll = 0) {
  for (let step; (step = LEVELED.find(({ to, need }) => to === species && need > level));) species = step.from;
  for (let steps; (steps = LEVELED.filter(({ from, need }) => from === species && need <= level)).length;) species = steps[roll % steps.length].to;
  return species;
}
const EVO_TEXT = {
  level: (n) => `Lv ${n}`, level_ninjask: (n) => `Lv ${n}`, level_shedinja: (n) => `Lv ${n} 進化時一起出現`,
  level_atk_gt_def: (n) => `Lv ${n}，攻擊 > 防禦`, level_atk_lt_def: (n) => `Lv ${n}，攻擊 < 防禦`, level_atk_eq_def: (n) => `Lv ${n}，攻擊 = 防禦`,
  level_silcoon: (n) => `Lv ${n}，看個體`, level_cascoon: (n) => `Lv ${n}，看個體`,
  friendship: () => "親密度 220 後升級", friendship_day: () => "親密度 220，12–24 點升級", friendship_night: () => "親密度 220，0–12 點升級",
  beauty: (n) => `美麗 ${n} 後升級`, item: (n, name) => `使用${name(n)}`, trade: (_n, name) => `使用${name("link_cable")}`,
  trade_item: (n, name) => `攜帶${name(n)}並使用${name("link_cable")}`,
};
export const evolutionHints = (species, itemName) =>
  (growthOf(species).evo ?? []).map(([method, need, to]) => ({ to, text: EVO_TEXT[method](need, itemName) }));

/** Evolve in place. `evo` keeps the step so the field can animate it and B can still undo it. */
export function evolve(mon, to) {
  mon.evo = { from: mon.species, to, level: mon.level };
  mon.species = to;
  // Species in one family share a curve, except Nincada's; keep the level and its floor EXP.
  if (levelAt(to, mon.exp) !== mon.level) mon.exp = expAt(to, mon.level);
  for (const move of movesAt(to, mon.level)) learnMove(mon, move, false);
}
export function undoEvolution(mon) {
  if (!mon.evo || mon.evo.cancelled || mon.species !== mon.evo.to) return false;
  mon.species = mon.evo.from;
  if (levelAt(mon.species, mon.exp) !== mon.level) mon.exp = expAt(mon.species, mon.level);
  mon.evo = { ...mon.evo, cancelled: true };
  return true;
}

// ---- catching -----------------------------------------------------------------------------------

const BALL_BONUS = { great: 1.5, ultra: 2 };
/** Emerald's four shakes against a foe worn down to a third of its HP. */
export function catches(species, ball, rand16) {
  if (ball === "master") return true;
  const odds = f(f(growthOf(species).catch * (BALL_BONUS[ball] ?? 1)) * 7 / 9);
  if (odds >= 255) return true;
  const shake = f(1048560 / f(Math.sqrt(f(Math.sqrt(f(16711680 / Math.max(1, odds)))))));
  return [0, 1, 2, 3].every(() => rand16() < shake);
}

// ---- breeding -----------------------------------------------------------------------------------

const PRE = (() => {
  const out = {};
  for (const [species, { evo }] of Object.entries(GROWTH)) for (const [, , to] of evo ?? []) out[to] ??= species;
  return out;
})();
/** The moves it could know instead: those of its level, its earlier forms' too, and those of machines. */
export function learnable(mon) {
  const level = new Set(), known = (move) => mon.moves.includes(move);
  for (let species = mon.species; species; species = PRE[species]) {
    const { learn } = growthOf(species);
    for (let i = 0; i < learn.length; i += 2) if (learn[i] <= mon.level && !known(learn[i + 1])) level.add(learn[i + 1]);
  }
  return { level: [...level], tm: growthOf(mon.species).tm.filter((move) => !known(move) && !level.has(move)) };
}
export function babyOf(species) {
  let s = species;
  // Azurill and Wynaut hatch only when a parent holds an incense, which Herdrmon doesn't have.
  while (PRE[s] && PRE[s] !== "azurill" && PRE[s] !== "wynaut") s = PRE[s];
  return s;
}
/** Chance in % that two Day Care guests, both yours, have an egg after 256 steps, and `why` there is none:
 *  "no_eggs", "dittos", "genderless", "groups" or "gender". */
export function pairing(a, b) {
  const ga = growthOf(a.species).groups, gb = growthOf(b.species).groups, none = (why) => ({ chance: 0, why });
  if (ga.includes("no_eggs_discovered") || gb.includes("no_eggs_discovered")) return none("no_eggs");
  const da = ga.includes("ditto"), db = gb.includes("ditto");
  if (da && db) return none("dittos");
  if (da || db) return { chance: 20, why: null };
  const x = genderOf(a), y = genderOf(b);
  if (!x || !y) return none("genderless");
  if (!ga.some((g) => gb.includes(g))) return none("groups");
  if (x === y) return none("gender");
  return { chance: a.species === b.species ? 50 : 20, why: null };
}
export const compatibility = (a, b) => pairing(a, b).chance;
export function makeEgg({ id, parents: [a, b], shiny, at }, rand16) {
  const ditto = (mon) => growthOf(mon.species).groups.includes("ditto");
  const mother = ditto(a) ? b : ditto(b) ? a : genderOf(a) === "f" ? a : b;
  let species = babyOf(mother.species);
  if (species === "nidoran_f") species = rand16() & 1 ? "nidoran_m" : "nidoran_f";
  else if (species === "illumise") species = rand16() & 1 ? "volbeat" : "illumise";
  const egg = makeMon({ id, species, level: HATCH_LEVEL, shiny, how: "egg", at }, rand16);
  const left = [0, 1, 2, 3, 4, 5];
  for (let i = 0; i < 3; i++) {
    const [stat] = left.splice(rand16() % left.length, 1);
    egg.ivs[stat] = (rand16() & 1 ? a : b).ivs[stat];
  }
  return { ...egg, egg: growthOf(species).cycles };
}
export function hatch(mon, at) {
  delete mon.egg;
  mon.friendship = HATCH_FRIENDSHIP;
  mon.met = { ...mon.met, at };
}

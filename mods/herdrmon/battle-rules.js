// What moves and conditions do in the battles you play, by pokeemerald's battle scripts. battle.js plays them and names
// no move itself: a new rule is a new entry here.
import { STAT_LABELS, genderOf, moveLabel, natureEffect, natureOf } from "./growth.js";
import { GROWTH, MOVES } from "./editions/growth-data.js";
import { MOVE_STATS, TYPE_CHART, WEIGHTS } from "./editions/battle-data.js";

// Stats by their place in statsOf(), then accuracy and evasion.
export const ATTACK = 1, DEFENSE = 2, SPEED = 3, SP_ATTACK = 4, SP_DEFENSE = 5, ACCURACY = 6, EVASION = 7;
export const STAT_NAMES = [...STAT_LABELS, "命中率", "閃避率"];
export const TOP = 6; // stages go from -6 to 6

const f = Math.floor;
/** One `n`th of all its HP. */
export const part = ({ stats }, n) => Math.max(1, f(stats[0] / n));

const onSelf = (...stages) => ({ self: true, stages }), onFoe = (...stages) => ({ stages });
const side = (brings, more) => ({ side: brings, ...more });
const ill = (status, more) => side({ status }, more);
const sure = () => 0; // an accuracy that never misses
const half = ({ user }) => part(user, 2);
const bySun = ({ user, weather }) => !weather ? part(user, 2) : weather.sunny ? f(user.stats[0] * 2 / 3) : part(user, 4);
const several = ({ rand16 }) => rand16() % 4 > 1 ? 2 + rand16() % 4 : 2 + rand16() % 2; // 2 or 3 hits most of the time, up to 5

const any = (list, rand16) => list[rand16() % list.length];
export const benchOf = ({ team, out }) => team.flatMap(({ hp }, at) => hp > 0 && at !== out ? [at] : []);
const effectOf = (move) => MOVE_STATS[move]?.[4];
/** Something that goes on with its user or the target until it leaves, a key of AILMENTS. `again`: why a second time fails. */
const mark = (key, { value = () => ({}), again = "failed", why = () => null, ...more } = {}) => ({ ...more,
  why: (x) => (more.self ? x.user : x.target).now[key] ? again : why(x),
  run: (x) => { const brought = value(x); (more.self ? x.user : x.target).now[key] = brought; x.tell("starts", more.self ? x.by : x.foe, { ailment: key, cause: brought.move }); } });
/** The same for five turns over its user's side. */
const screen = (key) => ({ self: true, why: ({ mine }) => mine.fx[key] ? "failed" : null, run: ({ mine, by, tell }) => { mine.fx[key] = { turns: 5 }; tell("starts", by, { ailment: key }); } });
/** For one turn, before the other acts. */
const ambush = (key) => ({ self: true, why: ({ target }) => target.turn.over ? "failed" : null, run: ({ user, by, tell }) => { user.turn[key] = true; tell("starts", by, { ailment: key }); } });
const guard = (key) => ({ self: true, builds: "guard", why: ({ user, target, rand16 }) => target.turn.over || rand16() >= 0x10000 >> Math.min(3, user.now.guard ?? 0) ? "failed" : null,
  run: ({ user, by, tell }) => { user.turn[key] = true; user.now.guard = (user.now.guard ?? 0) + 1; tell("starts", by, { ailment: key }); } });
/** Until its user acts again. */
const vow = (key) => ({ self: true, run: ({ user, by, tell }) => { user.now[key] = true; tell("starts", by, { ailment: key }); } });
const FAILS = { self: true, why: () => "failed" };

const opposites = (one, other) => [genderOf(one.mon), genderOf(other.mon)].sort().join("") === "fm";
/** The place of the move `who` used last, when it still has PP for it; -1. */
const lastOf = ({ mon, pp, now: { last } }) => { const at = mon.moves.indexOf(last ?? -1); return pp[at] > 0 ? at : -1; };
const cantCopy = new Set(["metronome", "sketch", "mimic", "counter", "mirror_coat", "protect", "endure", "destiny_bond", "sleep_talk", "thief", "follow_me", "snatch", "helping_hand", "trick", "focus_punch"]);
const cantCall = new Set(["sleep_talk", "assist", "mirror_move", "metronome"]);
const twoTurns = new Set(["razor_wind", "skull_bash", "sky_attack", "solar_beam", "semi_invulnerable", "focus_punch", "uproar", "bide"]);
/** Puts `move` where the one being used was. */
const learn = ({ user, move: spent }, move, pp) => {
  const at = user.mon.moves.indexOf(spent), put = (list, value) => list.map((old, i) => i === at ? value : old);
  user.mon = { ...user.mon, moves: put(user.mon.moves, move) };
  user.pp = put(user.pp, pp);
  user.now.last = undefined;
};
const cantLearn = ({ user, target, move }, never) => target.now.last == null || never.has(effectOf(target.now.last)) || user.mon.moves.includes(target.now.last) || !user.mon.moves.includes(move);
const fullPp = (move) => MOVE_STATS[move][3];
const settle = ({ user, by, tell }, type) => { user.types = [type]; tell("types", by, { type }); };
const ivBits = ({ mon }, bit) => mon.ivs.reduce((sum, iv, i) => sum + (iv >> bit & 1) * 2 ** i, 0);
const HIDDEN = ["fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel", "fire", "water", "grass", "electric", "psychic", "ice", "dragon", "dark"];
const MAGNITUDES = [[5, 10], [15, 30], [35, 50], [65, 70], [85, 90], [95, 110], [100, 150]]; // below so many %, the power, from 4 on
const HEAVY = [[100, 20], [250, 40], [500, 60], [1000, 80], [2000, 100]], WEAK = [[1, 200], [4, 150], [9, 100], [16, 80], [32, 40]];
const upTo = (table, n, rest) => table.find(([most]) => n <= most)?.[1] ?? rest;
const HEX = { why: ({ target }) => target.now.hex ? "failed" : null,
  run: ({ user, target, by, foe, hurt, tell }) => { target.now.hex = true; tell("starts", foe, { ailment: "hex" }); hurt(by, "toll", part(user, 2)); } };

/**
 * What each move does, by its effect in MOVE_STATS. The functions take the move's context, `{ battle, by, foe, user,
 * target, mine, theirs, weather, rand16, tell, hurt, mend, bring, send, … }` (sight() and takeTurn() in battle.js).
 *
 * What it brings: `self`: to its user, not the target. `stages`: [stat, steps] each. `status`: a key of AILMENTS, or one
 * of several. `confuse`, `flinch`. `trap`: held and hurt for 2 to 5 turns. `sets`: a mark on its user. `clear`: ends all
 * stat changes. `copy`: takes over the target's. `cost`: half its HP. `heal`: so much HP. `rest`: and sleeps.
 * `weather`: a key of WEATHER. `passes`: to another of its party. `says`: nothing but these words, a key of SAYS. `run`: anything else. `calls`: uses that
 * move. `through`: works on one behind a substitute. `leads`: to that key of AILMENTS. `drives`: sends the target away. `dies`: its user faints.
 *
 * An attack has these in `side`, by its chance, or always with `sure`. `always`: even when it misses. `roll`: before it
 * hits. `after`: once it hit. `hits`: how often. `each`: every hit can miss. `type`, `accuracy`, `power`, `base`,
 * `double`: other than usual. `fixed`: this damage. `even`: never critical, no luck. `steady`: hits by its accuracy alone.
 * `crit`: steps more likely to be a critical hit. `drain`: takes half the damage as HP, `pure` even from Liquid Ooze. `recoil`: one nth of it.
 * `crash`: hurt by a miss. `fells`: at one stroke. `booms`: an explosion. `spares`: leaves 1 HP. `lock`: goes on for turns, `tires`: then confused, `loud`: nobody
 * sleeps, `stores`: gathering strength. `builds`: counts its uses in a row. `thaws`, `asleep`: works frozen, asleep.
 * `chases`: hits one that leaves. `why`: why it fails now, a key of FAILS in battle.js, or "idle" when it does nothing.
 * `as`: another entry instead.
 */
export const EFFECTS = {
  attack_up: onSelf([ATTACK, 1]), attack_up_2: onSelf([ATTACK, 2]), defense_up: onSelf([DEFENSE, 1]), defense_up_2: onSelf([DEFENSE, 2]),
  defense_curl: { ...onSelf([DEFENSE, 1]), sets: "curled" }, speed_up_2: onSelf([SPEED, 2]), special_attack_up: onSelf([SP_ATTACK, 1]), special_attack_up_2: onSelf([SP_ATTACK, 2]),
  special_defense_up_2: onSelf([SP_DEFENSE, 2]), evasion_up: onSelf([EVASION, 1]), minimize: { ...onSelf([EVASION, 1]), sets: "small" },
  cosmic_power: onSelf([DEFENSE, 1], [SP_DEFENSE, 1]), bulk_up: onSelf([ATTACK, 1], [DEFENSE, 1]), calm_mind: onSelf([SP_ATTACK, 1], [SP_DEFENSE, 1]),
  dragon_dance: onSelf([ATTACK, 1], [SPEED, 1]), curse: { ...onSelf([SPEED, -1], [ATTACK, 1], [DEFENSE, 1]), as: ({ user }) => user.types.includes("ghost") ? HEX : null },
  belly_drum: { ...onSelf([ATTACK, 2 * TOP]), cost: true },
  attack_down: onFoe([ATTACK, -1]), attack_down_2: onFoe([ATTACK, -2]), defense_down: onFoe([DEFENSE, -1]), defense_down_2: onFoe([DEFENSE, -2]),
  speed_down: onFoe([SPEED, -1]), speed_down_2: onFoe([SPEED, -2]), special_defense_down_2: onFoe([SP_DEFENSE, -2]),
  accuracy_down: onFoe([ACCURACY, -1]), evasion_down: onFoe([EVASION, -1]), tickle: onFoe([ATTACK, -1], [DEFENSE, -1]),
  splash: { self: true, says: "idle" }, haze: { self: true, clear: true }, psych_up: { self: true, copy: true },
  sleep: { status: "sleep" }, paralyze: { status: "paralysis" }, poison: { status: "poison" }, toxic: { status: "toxic" }, will_o_wisp: { status: "burn" },
  confuse: { confuse: true }, teeter_dance: { confuse: true }, swagger: { ...onFoe([ATTACK, 2]), confuse: true }, flatter: { ...onFoe([SP_ATTACK, 1]), confuse: true },
  restore_hp: { self: true, heal: half }, softboiled: { self: true, heal: half }, morning_sun: { self: true, heal: bySun },
  synthesis: { self: true, heal: bySun }, moonlight: { self: true, heal: bySun }, rest: { self: true, heal: ({ user }) => user.stats[0], rest: true },
  rain_dance: { self: true, weather: "rain" }, sunny_day: { self: true, weather: "sun" }, sandstorm: { self: true, weather: "sand" }, hail: { self: true, weather: "hail" },


  protect: guard("guard"), endure: guard("endure"), magic_coat: ambush("coat"), snatch: ambush("snatch"), destiny_bond: vow("bond"), grudge: vow("grudge"),
  reflect: screen("reflect"), light_screen: screen("light_screen"), safeguard: screen("safeguard"), mist: screen("mist"),
  focus_energy: mark("focus", { self: true }), ingrain: mark("root", { self: true }), charge: mark("charged", { self: true, again: "idle", value: () => ({ turns: 2 }) }),
  mud_sport: mark("mud", { self: true }), water_sport: mark("wet", { self: true }),
  imprison: mark("seal", { self: true, why: ({ user, target }) => user.mon.moves.some((move) => target.mon.moves.includes(move)) ? null : "failed" }),
  leech_seed: mark("seed", { why: ({ target }) => target.types.includes("grass") ? "immune" : null }), mean_look: mark("held", { accuracy: sure }),
  foresight: mark("seen", { through: true, again: "idle" }), lock_on: mark("aimed", { again: "idle", value: () => ({ turns: 2 }) }),
  attract: mark("love", { through: true, leads: "love", why: ({ user, target }) => opposites(user, target) ? null : "failed" }),
  yawn: mark("yawn", { accuracy: sure, leads: "sleep", value: () => ({ turns: 2 }), why: ({ target }) => target.status ? "failed" : null }),
  taunt: mark("taunt", { through: true, value: () => ({ turns: 2 }) }), torment: mark("torment", { through: true }),
  disable: mark("disable", { through: true, value: ({ target, rand16 }) => ({ move: target.now.last, turns: 2 + rand16() % 4 }), why: ({ target }) => lastOf(target) < 0 ? "failed" : null }),
  encore: mark("encore", { through: true, value: ({ target, rand16 }) => ({ move: target.now.last, turns: 3 + rand16() % 4 }), why: ({ target }) => lastOf(target) < 0 || ["encore", "mirror_move"].includes(effectOf(target.now.last)) ? "failed" : null }),
  spite: { through: true, why: ({ target }) => target.pp[lastOf(target)] > 1 ? null : "failed",
    run: ({ target, foe, rand16, tell }) => { const at = lastOf(target), n = Math.min(target.pp[at], 2 + rand16() % 4); target.pp[at] -= n; tell("spite", foe, { n, cause: target.now.last }); } },
  spikes: { self: true, why: ({ theirs }) => theirs.fx.spikes === 3 ? "failed" : null, run: ({ theirs, foe, tell }) => { theirs.fx.spikes = (theirs.fx.spikes ?? 0) + 1; tell("starts", foe, { ailment: "spikes" }); } },
  perish_song: { self: true, why: ({ user, target }) => [user, target].every((who) => who.now.perish || traitOf(who).deaf) ? "failed" : null,
    run: ({ user, target, by, tell }) => { for (const who of [user, target]) if (!traitOf(who).deaf) who.now.perish ??= { turns: 3 }; tell("perish", by); } },
  wish: { self: true, why: ({ mine }) => mine.fx.wish ? "failed" : null, run: ({ mine, by, tell }) => { mine.fx.wish = { turns: 2 }; tell("starts", by, { ailment: "wish" }); } },
  substitute: { self: true, why: ({ user }) => user.now.sub || user.hp <= part(user, 4) ? "failed" : null,
    run: ({ user, by, tell }) => { const hp = part(user, 4); user.hp -= hp; user.now.sub = { hp }; delete user.now.trap; tell("starts", by, { ailment: "sub", hp: user.hp }); } },
  roar: { through: true, drives: true, accuracy: sure, why: ({ theirs, user, target, rand16 }) => !benchOf(theirs).length || target.now.root
      || (user.mon.level < target.mon.level && ((rand16() % 256 * (user.mon.level + target.mon.level)) >> 8) + 1 <= f(target.mon.level / 4)) ? "failed" : null,
    run: ({ theirs, foe, rand16, send }) => send(foe, any(benchOf(theirs), rand16), { dragged: true }) },
  baton_pass: { self: true, passes: true, why: ({ mine }) => benchOf(mine).length ? null : "failed",
    run: ({ mine, by, to, send }) => { const bench = benchOf(mine); send(by, bench.includes(to) ? to : bench[0], { keep: true }); } },
  memento: { ...onFoe([ATTACK, -2], [SP_ATTACK, -2]), through: true, accuracy: sure, dies: true, why: ({ target }) => target.stages[ATTACK] === -TOP && target.stages[SP_ATTACK] === -TOP ? "failed" : null },
  pain_split: { accuracy: sure, run: ({ user, target, by, foe, tell }) => { const half = f((user.hp + target.hp) / 2); for (const [who, on] of [[user, by], [target, foe]]) { who.hp = Math.min(who.stats[0], half); tell("shares", on, { hp: who.hp }); } } },
  refresh: { self: true, why: ({ user }) => ["poison", "toxic", "burn", "paralysis"].includes(user.status?.kind) ? null : "failed", run: ({ user, by, tell }) => { user.status = null; tell("cured", by, { status: null }); } },
  heal_bell: { self: true, why: (x) => heard(x).some(({ status }) => status) ? null : "idle", run: (x) => { for (const who of heard(x)) who.status = null; x.tell("bell", x.by, { status: x.user.status?.kind ?? null }); } },
  stockpile: { self: true, why: ({ user }) => user.now.stock === 3 ? "failed" : null, run: ({ user, by, tell }) => { user.now.stock = (user.now.stock ?? 0) + 1; tell("stock", by, { n: user.now.stock }); } },
  swallow: { self: true, why: ({ user }) => !user.now.stock ? "failed" : user.hp === user.stats[0] ? "full" : null, run: ({ user, by, mend }) => { mend(by, part(user, 2 ** (3 - user.now.stock))); delete user.now.stock; } },
  role_play: { through: true, accuracy: sure, why: ({ target }) => !target.ability || target.ability === "wonder_guard" ? "failed" : null,
    run: ({ user, target, by, tell }) => { user.ability = target.ability; tell("ability", by, { ability: user.ability }); } },
  camouflage: { self: true, why: ({ user }) => user.types.includes("normal") ? "failed" : null, run: (x) => settle(x, "normal") }, // a Gym is a building
  conversion: { self: true, why: (x) => ownTypes(x).length ? null : "failed", run: (x) => settle(x, any(ownTypes(x), x.rand16)) },
  conversion_2: { self: true, why: (x) => resists(x).length ? null : "failed", run: (x) => settle(x, any(resists(x), x.rand16)) },
  transform: { self: true, why: ({ target }) => target.now.changed ? "failed" : null, run: ({ user, target, by, tell }) => {
    const { species, moves } = target.mon;
    user.own ??= { mon: user.mon, stats: user.stats, pp: user.pp };
    Object.assign(user, { mon: { ...user.mon, species, moves }, stats: [user.stats[0], ...target.stats.slice(1)], types: [...target.types], ability: target.ability, stages: [...target.stages], pp: moves.map((move) => Math.min(5, fullPp(move))) });
    Object.assign(user.now, { changed: true, last: undefined, disable: undefined });
    tell("becomes", by, { mon: user.mon });
  } },
  mimic: { accuracy: sure, why: (x) => x.user.now.changed || cantLearn(x, new Set(["metronome", "sketch", "mimic"])) ? "failed" : null,
    run: (x) => { const { user, target: { now: { last } }, by, tell } = x; user.own ??= { mon: user.mon, stats: user.stats, pp: user.pp }; learn(x, last, Math.min(5, fullPp(last))); tell("learns", by, { cause: last }); } },
  sketch: { why: (x) => x.user.own || cantLearn(x, new Set(["sketch"])) ? "failed" : null, run: (x) => { const { last } = x.target.now; learn(x, last, fullPp(last)); x.tell("learns", x.by, { cause: last }); } },
  mirror_move: { self: true, calls: ({ user }) => user.now.struck }, nature_power: { self: true, calls: () => MOVES.indexOf("swift") },
  metronome: { self: true, calls: ({ rand16 }) => any(COPIED, rand16) },
  assist: { self: true, calls: ({ mine: { team, out }, rand16 }) => any(team.flatMap(({ mon }, at) => at === out ? [] : mon.moves.filter((move) => !cantCopy.has(effectOf(move)) && !cantCall.has(effectOf(move)))), rand16) },
  sleep_talk: { self: true, asleep: true, calls: ({ user, rand16 }) => user.status?.kind === "sleep" ? any(user.mon.moves.filter((move) => !cantCall.has(effectOf(move)) && !twoTurns.has(effectOf(move))), rand16) : undefined },
  follow_me: { self: true, says: "center" },
  helping_hand: FAILS, teleport: FAILS, // alone, before a trainer
  // As in Emerald's trainer battles, only you can take or swap items.
  trick: { why: ({ by, user, target }) => by === "foe" || user.lost || target.lost || !(user.item || target.item) ? "failed" : traitOf(target).sticks ? "trait" : null,
    run: ({ user, target, by, tell }) => { [user.item, target.item] = [target.item, user.item]; for (const { now } of [user, target]) delete now.choice; tell("swaps", by, { item: user.item }); } },
  recycle: { self: true, why: ({ user }) => user.spent && !user.item ? null : "failed",
    run: ({ user, by, tell }) => { Object.assign(user, { item: user.spent, spent: null, ate: false }); tell("finds", by, { item: user.item }); } },

  dragon_rage: { fixed: () => 40 }, sonicboom: { fixed: () => 20 }, level_damage: { fixed: ({ user }) => user.mon.level }, super_fang: { fixed: ({ target }) => Math.max(1, f(target.hp / 2)) },
  psywave: { fixed: ({ user, rand16 }) => Math.max(1, f(user.mon.level * (rand16() % 11 * 10 + 50) / 100)) },
  endeavor: { fixed: ({ user, target }) => target.hp - user.hp, why: ({ user, target }) => target.hp > user.hp ? null : "failed" },
  counter: { fixed: ({ user }) => 2 * user.turn.physical, why: ({ user }) => user.turn.physical ? null : "failed" },
  mirror_coat: { fixed: ({ user }) => 2 * user.turn.special, why: ({ user }) => user.turn.special ? null : "failed" },
  ohko: { steady: true, fells: true, fixed: ({ target }) => target.hp, accuracy: ({ user, target, accuracy }) => accuracy + user.mon.level - target.mon.level, why: ({ user, target }) => user.mon.level < target.mon.level ? "failed" : null, roll: (x) => { x.note = { what: "ohko" }; } },
  bide: { fixed: ({ user }) => 2 * (user.now.lock?.hurt ?? 0), why: ({ user }) => user.now.lock?.hurt ? null : "failed", after: ({ user }) => { delete user.now.lock; },
    stores: ({ user, move, by, tell }) => {
      const { lock } = user.now;
      if (!lock) user.now.lock = { move, left: 2, hurt: 0 };
      const over = !!lock && !--lock.left;
      tell(over ? "ends" : lock ? "lingers" : "starts", by, { ailment: "bide" });
      return !over;
    } },
  dream_eater: { drain: true, pure: true, power: () => 100, why: ({ target }) => target.status?.kind === "sleep" && !target.now.sub ? null : "failed" },
  magnitude: { power: ({ size = 70 }) => size, roll: (x) => { const luck = x.rand16() % 100, at = MAGNITUDES.findIndex(([below]) => luck < below); x.size = MAGNITUDES[at][1]; x.note = { what: "magnitude", n: at + 4 }; } },
  present: { power: ({ size = 40 }) => size, roll: (x) => { const luck = x.rand16() % 256; x.size = luck < 102 ? 40 : luck < 178 ? 80 : 120; if (luck >= 204) x.gift = part(x.target, 4); } },
  low_kick: { power: ({ target }) => upTo(HEAVY, WEIGHTS[target.mon.species] + 1, 120) }, flail: { power: ({ user }) => upTo(WEAK, f(user.hp * 48 / user.stats[0]), 20) },
  hidden_power: { type: ({ user }) => HIDDEN[f(15 * ivBits(user, 0) / 63)], power: ({ user }) => f(40 * ivBits(user, 1) / 63) + 30 },
  spit_up: { even: true, power: ({ user }, _, power) => 2 * power * user.now.stock, why: ({ user }) => user.now.stock ? null : "failed", after: ({ user }) => { delete user.now.stock; } },
  brick_break: { roll: ({ theirs, foe, tell }) => { for (const wall of ["reflect", "light_screen"]) if (theirs.fx[wall]) { delete theirs.fx[wall]; tell("ends", foe, { ailment: wall }); } } },

  // Damage alone. Those in the second line would do more with money or a target out of reach, which these battles don't have.
  hit: {}, quick_attack: {}, razor_wind: {}, recharge: {}, focus_punch: {}, explosion: { booms: true },
  pay_day: {}, earthquake: {}, gust: {}, sky_uppercut: {},
  thief: { after: ({ by, foe, user, target, tell }, shielded) => {
    if (by === "foe" || shielded || user.item || user.lost || !target.item) return;
    if (traitOf(target).sticks) { tell("trait", foe, { ability: target.ability }); return; }
    Object.assign(user, { item: target.item }); target.item = null;
    tell("takes", by, { item: user.item });
  } },
  knock_off: { after: ({ foe, target, tell }, shielded) => {
    const { item } = target;
    if (!target.hp || shielded || !item) return;
    if (traitOf(target).sticks) { tell("trait", foe, { ability: target.ability }); return; }
    Object.assign(target, { item: null, lost: true });
    tell("knocks", foe, { item });
  } },
  solar_beam: { power: ({ weather }, _, power) => weather ? weather.sunny ? 2 * power : power / 2 : power }, // needs no turn to charge in the sun
  weather_ball: { type: ({ weather }) => weather?.type ?? "normal", double: ({ weather }) => weather },
  always_hit: { accuracy: sure }, vital_throw: { accuracy: sure }, high_critical: { crit: 1 }, false_swipe: { spares: true },
  burn_hit: ill("burn"), thaw_hit: ill("burn", { thaws: true }), blaze_kick: ill("burn", { crit: 1 }), freeze_hit: ill("freeze"), paralyze_hit: ill("paralysis"),
  thunder: ill("paralysis", { accuracy: ({ weather, accuracy }) => weather?.thunder ?? accuracy }), semi_invulnerable: ill("paralysis"), poison_hit: ill("poison"), poison_tail: ill("poison", { crit: 1 }), poison_fang: ill("toxic"),
  tri_attack: ill(["burn", "freeze", "paralysis"]), confuse_hit: side({ confuse: true }), flinch_hit: side({ flinch: true }), twister: side({ flinch: true }),
  sky_attack: side({ flinch: true }, { crit: 1 }), flinch_minimize_hit: side({ flinch: true }, { double: ({ target }) => target.now.small }),
  fake_out: side({ flinch: true }, { sure: true, why: ({ user }) => user.now.fresh > 0 ? null : "failed" }),
  snore: side({ flinch: true }, { asleep: true, why: ({ user }) => user.status?.kind === "sleep" ? null : "failed" }),
  attack_down_hit: side(onFoe([ATTACK, -1])), defense_down_hit: side(onFoe([DEFENSE, -1])), speed_down_hit: side(onFoe([SPEED, -1])),
  special_attack_down_hit: side(onFoe([SP_ATTACK, -1])), special_defense_down_hit: side(onFoe([SP_DEFENSE, -1])), accuracy_down_hit: side(onFoe([ACCURACY, -1])),
  attack_up_hit: side(onSelf([ATTACK, 1])), defense_up_hit: side(onSelf([DEFENSE, 1])),
  all_stats_up_hit: side(onSelf([ATTACK, 1], [DEFENSE, 1], [SPEED, 1], [SP_ATTACK, 1], [SP_DEFENSE, 1])),
  overheat: side(onSelf([SP_ATTACK, -2])), superpower: side(onSelf([ATTACK, -1], [DEFENSE, -1]), { sure: true }),
  skull_bash: { always: onSelf([DEFENSE, 1]) },
  absorb: { drain: true }, recoil: { recoil: 4 }, double_edge: { recoil: 3 }, recoil_if_miss: { crash: true },
  multi_hit: { hits: several }, double_hit: { hits: () => 2 }, twineedle: ill("poison", { hits: () => 2 }),
  triple_kick: { hits: () => 3, each: true, power: (_, n, power) => power * (n + 1) },
  // The base stats and levels of everyone fit to fight in the party, by its own formula and without types.
  beat_up: { typeless: true, hits: ({ mine }) => gangOf(mine).length, why: ({ mine }) => gangOf(mine).length ? null : "failed",
    base: ({ mine, target }, n, power) => { const { mon } = gangOf(mine)[n] ?? mine.team[mine.out]; return f(f(GROWTH[mon.species].base[1] * power * f(mon.level * 2 / 5 + 2) / GROWTH[target.mon.species].base[2]) / 50) + 2; } },
  trap: side({ trap: true }),
  rapid_spin: { after: ({ user, mine, by, tell }) => {
    for (const [on, ailment] of [[user.now, "trap"], [user.now, "seed"], [mine.fx, "spikes"]]) if (on[ailment]) { tell("ends", by, { ailment, cause: on[ailment].move }); delete on[ailment]; }
  } },
  smellingsalt: { double: ({ target }) => target.status?.kind === "paralysis",
    after: ({ target, foe, tell }) => { if (target.hp && target.status?.kind === "paralysis") { target.status = null; tell("ends", foe, { ailment: "paralysis" }); } } },
  facade: { double: ({ user }) => user.status && !["sleep", "freeze"].includes(user.status.kind) },
  revenge: { double: ({ user }) => user.turn.physical || user.turn.special }, pursuit: { chases: true, double: ({ target }) => target.turn.leaving },
  eruption: { power: ({ user }, _, power) => Math.max(1, f(user.hp * power / user.stats[0])) },
  rage: { after: ({ user }) => { user.now.rage = 1; }, builds: "rage" },
  fury_cutter: { builds: "fury", power: ({ user }, _, power) => power * 2 ** Math.min(4, user.now.fury ?? 0), after: ({ user }) => { user.now.fury = (user.now.fury ?? 0) + 1; } },
  rollout: { power: ({ user }, _, power) => power * 2 ** (user.now.lock?.hits ?? 0) * (user.now.curled ? 2 : 1),
    after: ({ user, move }) => { const hits = (user.now.lock?.hits ?? 0) + 1; user.now.lock = hits < 5 ? { move, hits } : undefined; } },
  rampage: { lock: ({ rand16 }) => 2 + rand16() % 2, tires: true },
  uproar: { lock: ({ rand16 }) => 2 + rand16() % 4, loud: true },
  future_sight: { why: ({ theirs }) => theirs.fx.future ? "failed" : null, foresees: true },
};
/** Curse has a type of its own, which no Pokémon can have. */
const typeFor = (user, type) => type !== "mystery" ? type : user.types.includes("ghost") ? "ghost" : "normal";
const ownTypes = ({ user }) => [...new Set(user.mon.moves.map((move) => typeFor(user, MOVE_STATS[move][0])))].filter((type) => !user.types.includes(type));
const resists = ({ user }) => Object.entries(TYPE_CHART[user.now.hitBy] ?? {}).flatMap(([type, by]) => by < 1 && !user.types.includes(type) ? [type] : []);
const COPIED = MOVES.flatMap((_, move) => cantCopy.has(effectOf(move)) ? [] : [move]);
const heard = ({ mine, move }) => mine.team.filter((who) => MOVES[move] === "aromatherapy" || !traitOf(who).deaf);
const gangOf = ({ team }) => team.filter(({ hp, status }) => hp && !status);

const party = (words) => ({ on }) => (on === "mine" ? "我方" : "對手") + words;
/**
 * Everything that can go on with a Pokémon and what the game says when it starts, stops its Pokémon from acting, goes on,
 * hurts and ends: words after the name, or a function of the round and the name. Those with a `label`, for the HP box,
 * are the status conditions, one at a time. `spares`: the types it leaves alone.
 */
export const AILMENTS = {
  sleep: { label: "睡眠", starts: "睡著了！", stops: "正在呼呼大睡！", ends: "醒過來了！" },
  paralysis: { label: "麻痺", starts: "麻痺了，很難使出招式！", stops: "身體麻痺，無法行動！", ends: "的麻痺治好了！" },
  poison: { label: "中毒", starts: "中毒了！", hurts: "受到了毒的傷害！", spares: ["poison", "steel"] },
  toxic: { label: "劇毒", starts: "中了劇毒！", hurts: "受到了毒的傷害！", spares: ["poison", "steel"] },
  burn: { label: "灼傷", starts: "灼傷了！", hurts: "受到了灼傷的傷害！", spares: ["fire"] },
  freeze: { label: "冰凍", starts: "凍住了！", stops: "因為凍住了而無法行動！", ends: "的冰融化了！", spares: ["ice"] },
  confusion: { starts: "混亂了！", lingers: "正在混亂中！", hurts: "在混亂中攻擊了自己！", ends: "從混亂中恢復了！" },
  flinch: { stops: "畏縮了，無法使出招式！" },
  trap: { starts: ({ cause }, name) => `${name} 被 ${moveLabel(cause)} 困住了！`, hurts: ({ cause }, name) => `${name} 受到了 ${moveLabel(cause)} 的傷害！`, ends: ({ cause }, name) => `${name} 從 ${moveLabel(cause)} 中解脫了！` },
  sand: { hurts: "受到了沙暴的攻擊！" },
  hail: { hurts: "受到了冰雹的攻擊！" },
  recoil: { hurts: "受到了反作用力造成的傷害！" },
  crash: { hurts: "勁頭過猛，撞到了地面！" },
  uproar: { starts: "開始吵鬧了！", lingers: "正在吵鬧！", ends: "變安靜了！" },
  rage: { starts: "的怒氣正在上升！" },
  guard: { starts: "擺出了保護自己的架勢！" }, endure: { starts: "擺出了忍耐的架勢！", lingers: "挺住了攻擊！" },
  coat: { starts: "被魔法外衣包圍了！" }, snatch: { starts: "等著搶走對手的招式！" },
  bond: { starts: "想和對手同歸於盡！", hurts: "被拖著一起倒下了！" }, grudge: { starts: "想對對手施加怨念！" },
  reflect: { starts: party("更能承受物理攻擊了！"), ends: party("的反射壁消失了！") }, light_screen: { starts: party("更能承受特殊攻擊了！"), ends: party("的光牆消失了！") },
  safeguard: { starts: party("被神秘之幕包圍了！"), ends: party("的神秘守護消失了！") }, mist: { starts: party("被白霧包圍了！"), ends: party("的白霧散去了！") },
  spikes: { starts: party("的腳下散落著撒菱！"), hurts: "受到了撒菱的傷害！", ends: party("腳下的撒菱消失了！") }, wish: { starts: "許下了願望！" },
  focus: { starts: "變得幹勁十足！" }, root: { starts: "在地上扎了根！" }, charged: { starts: "開始充電了！", ends: "充的電用完了！" },
  mud: { starts: () => "電屬性招式的威力減弱了！" }, wet: { starts: () => "火屬性招式的威力減弱了！" },
  seal: { starts: "封印了對手也會的招式！" }, seed: { starts: "被種下了種子！", hurts: "的體力被寄生種子奪走了！", ends: "擺脫了寄生種子！" },
  held: { starts: "無法逃走了！" }, seen: { starts: "被識破了！" }, aimed: { starts: "被鎖定了！" },
  love: { starts: "著迷了！", lingers: "正對對手著迷！", stops: "因為著迷而無法使出招式！", ends: "不再著迷了！" }, yawn: { starts: "開始想睡了！" },
  taunt: { starts: "中了挑釁！", ends: "不再受到挑釁！" }, torment: { starts: "遭到了無理取鬧！" },
  disable: { starts: ({ cause }, name) => `${name} 的 ${moveLabel(cause)} 被封住了！`, ends: "被封住的招式能用了！" }, encore: { starts: "接受了鼓掌！", ends: "的鼓掌狀態結束了！" },
  perish: { lingers: ({ n }, name) => `${name} 的滅亡計數變成 ${n} 了！`, hurts: "的滅亡時刻到了！" },
  sub: { starts: "製造了替身！", lingers: "的替身承受了攻擊！", ends: "的替身消失了！" },
  hex: { starts: "被下了詛咒！", hurts: "正受到詛咒！" }, toll: { hurts: "削減了自己的體力！" }, memento: { hurts: "耗盡了自己的體力！" },
  loaf: { stops: "正在偷懶！" }, fire: { starts: "的火屬性招式威力提升了！" },
  ooze: { hurts: "吸到了污泥漿！" }, rough: { hurts: "碰到粗糙的皮膚受了傷！" },
  bide: { starts: "正在忍耐！", lingers: "正在忍耐！", ends: "釋放了忍耐的力量！" },
  future: { starts: ({ cause }, name) => `${name} 將 ${moveLabel(cause)} 送往了未來！`, hurts: ({ cause }, name) => `${name} 受到了 ${moveLabel(cause)} 的攻擊！` },
};
/** The weather, for five turns: `power` of the types it changes, `type` of Weather Ball, `thunder` its accuracy, `bars` a
 *  status, and `hurts` all but the types it `spares`, by that key of AILMENTS. */
export const WEATHER = {
  rain: { starts: "開始下雨了！", lingers: "雨還在繼續下著。", ends: "雨停了。", power: { water: 1.5, fire: 0.5 }, type: "water", thunder: 0 },
  sun: { starts: "陽光變強了！", lingers: "陽光十分強烈。", ends: "陽光恢復原樣了。", power: { fire: 1.5, water: 0.5 }, type: "fire", thunder: 50, sunny: true, bars: "freeze" },
  sand: { starts: "颳起了沙暴！", lingers: "沙暴正猛烈地吹著！", ends: "沙暴平息了。", type: "rock", hurts: "sand", spares: ["rock", "ground", "steel"] },
  hail: { starts: "開始下冰雹了！", lingers: "冰雹還在繼續下著！", ends: "冰雹停了。", type: "ice", hurts: "hail", spares: ["ice"] },
};
const always = () => true;
const pinch = (type) => ({ power: (x) => x.type === type && x.user.hp <= f(x.user.stats[0] / 3) ? 1.5 : 1 });
const strong = { attack: ({ physical }) => physical ? 2 : 1 };
/** With another that has `ability` on the field. */
const paired = (ability) => ({ attack: ({ physical, target }) => !physical && target.ability === ability ? 1.5 : 1 });
const spared = (...ailments) => ({ bars: ailments });
const keeps = (...stats) => ({ keeps: stats });
const steady = keeps(ATTACK, DEFENSE, SPEED, SP_ATTACK, SP_DEFENSE, ACCURACY, EVASION);
const brings = (weather) => ({ enters: ({ battle, show, brew }) => { if (battle.weather?.kind !== weather || battle.weather.turns !== Infinity) { show(); brew(weather, Infinity); } } });
/** Of the attacker that touches it, one time in three. */
const touch = (kind) => ({ touched: ({ afflict, other, luck, show, open }) => { if (luck(3) && open(other, kind)) { show(); afflict(other, kind); } } });
const soaks = (type) => ({ shuns: (x) => x.hits && x.type === type, soaked: ({ who, on, mend }) => { if (who.hp < who.stats[0]) mend(on, part(who, 4)); } });
const grounded = ({ types, ability }) => !types.includes("flying") && !ABILITIES[ability]?.floats;
/**
 * What each ability does. Those that aren't here do nothing in these battles. `power`, `attack`, `defense`: times its own
 * when it attacks or is hit, `softens` times the attacker's. `shuns`: moves that don't work on it, by their context, with
 * `hits` an attack and `chart` how well its type does; `soaked`: what it gets from them. `stifles`: on both sides.
 * `bars`: these AILMENTS. `keeps`: these stats from being lowered by the foe. `accuracy`: times. `hides`, `speeds`: in that
 * weather. `sticks`: its item can't be taken. `enters`, `ends`, `touched`, `struck`: what it does as it comes in, at the end of a turn, and when an attack
 * touches or hits it. Those take `{ battle, who, on, other, against, … }` (at() in battle.js): itself, its side, the other
 * side and who is out there. `holds`: whom it keeps in.
 */
export const ABILITIES = {
  overgrow: pinch("grass"), blaze: pinch("fire"), torrent: pinch("water"), swarm: pinch("bug"), huge_power: strong, pure_power: strong,
  hustle: { attack: ({ physical }) => physical ? 1.5 : 1, accuracy: ({ physical }) => physical ? 0.8 : 1 }, compound_eyes: { accuracy: () => 1.3 },
  guts: { hardy: true, attack: ({ physical, user }) => physical && user.status ? 1.5 : 1 }, marvel_scale: { defense: ({ physical, target }) => physical && target.status ? 1.5 : 1 },
  thick_fat: { softens: ({ type }) => type === "fire" || type === "ice" ? 0.5 : 1 }, plus: paired("minus"), minus: paired("plus"),
  battle_armor: { plated: true }, shell_armor: { plated: true }, serene_grace: { graced: true }, shield_dust: { dusty: true }, rock_head: { hard: true }, liquid_ooze: { oozes: true },
  soundproof: { deaf: true, shuns: ({ flags }) => flags.includes("N") }, levitate: { floats: true, shuns: ({ hits, type }) => hits && type === "ground" },
  volt_absorb: soaks("electric"), water_absorb: soaks("water"),
  flash_fire: { shuns: ({ type, target }) => type === "fire" && target.status?.kind !== "freeze", soaked: ({ who, on, tell }) => { if (!who.now.fire) { who.now.fire = true; tell("starts", on, { ailment: "fire" }); } } },
  wonder_guard: { shuns: ({ hits, type, does, chart }) => hits && type && !does.typeless && chart <= 1 }, sturdy: { shuns: ({ does }) => does.fells }, suction_cups: { shuns: ({ does }) => does.drives },
  damp: { stifles: ({ does }) => does.booms },
  limber: spared("paralysis"), immunity: spared("poison", "toxic"), insomnia: spared("sleep"), vital_spirit: spared("sleep"), water_veil: spared("burn"), magma_armor: spared("freeze"),
  own_tempo: spared("confusion"), oblivious: spared("love"), inner_focus: spared("flinch"),
  clear_body: steady, white_smoke: steady, hyper_cutter: keeps(ATTACK), keen_eye: keeps(ACCURACY),
  sand_veil: { hides: "sand" }, swift_swim: { speeds: "rain" }, chlorophyll: { speeds: "sun" },
  drizzle: brings("rain"), drought: brings("sun"), sand_stream: brings("sand"), cloud_nine: { calms: true, enters: ({ show }) => show() }, air_lock: { calms: true, enters: ({ show }) => show() },
  forecast: { forms: true }, sticky_hold: { sticks: true },
  intimidate: { enters: ({ other, against, show, shift }) => { show(); if (!against.now.sub) shift(other, ATTACK, -1, { foes: true }); } },
  trace: { enters: ({ who, on, against, show, tell }) => { if (!against.ability || !against.hp) return; show(); who.ability = against.ability; tell("ability", on, { ability: who.ability }); } },
  natural_cure: { heals: true }, early_bird: { wakes: 2 }, synchronize: { shares: ["poison", "toxic", "burn", "paralysis"] }, pressure: { presses: true }, truant: { loafs: true },
  shed_skin: { ends: ({ who, on, luck, show, tell }) => { if (who.status && luck(3)) { show(); who.status = null; tell("cured", on, { status: null }); } } },
  speed_boost: { ends: ({ who, on, show, shift }) => { if (who.now.fresh < 2 && who.stages[SPEED] < TOP) { show(); shift(on, SPEED, 1); } } },
  rain_dish: { ends: ({ who, on, sky, show, mend }) => { if (sky === "rain" && who.hp < who.stats[0]) { show(); mend(on, part(who, 16)); } } },
  arena_trap: { holds: grounded }, shadow_tag: { holds: always }, magnet_pull: { holds: ({ types }) => types.includes("steel") },
  rough_skin: { touched: ({ other, against, show, hurt }) => { show(); hurt(other, "rough", part(against, 16)); } },
  poison_point: touch("poison"), static: touch("paralysis"), flame_body: touch("burn"),
  effect_spore: { touched: ({ other, rand16, luck, show, afflict, open }) => { const kind = luck(10) && any(["sleep", "poison", "paralysis"], rand16); if (kind && open(other, kind)) { show(); afflict(other, kind); } } },
  cute_charm: { touched: ({ who, other, against, luck, show, tell }) => { if (who.hp && luck(3) && opposites(who, against) && !against.now.love && !traitOf(against).bars?.includes("love")) { show(); against.now.love = {}; tell("starts", other, { ailment: "love" }); } } },
  color_change: { struck: ({ who, on, show, tell }, type) => { if (type && !who.types.includes(type)) { show(); who.types = [type]; tell("types", on, { type }); } } },
};
export const traitOf = ({ ability }) => ABILITIES[ability] ?? {};

const boosts = (type, times = 1.1) => ({ attack: (x) => x.type === type ? times : 1 });
const isOne = ({ mon }, ...species) => species.includes(mon.species);
const below = (n) => ({ hp, stats }) => hp <= f(stats[0] / n);
const tonic = (much) => ({ when: below(2), does: ({ who, on, mend }) => mend(on, much(who)) });
/** Heals an eighth, and confuses one whose nature lowers `stat`, for its taste. */
const tasty = (stat) => ({ when: below(2), does: ({ who, on, mend, confuse }) => {
  mend(on, part(who, 8));
  if (natureEffect(natureOf(who.mon))?.down === stat && !who.confused && !traitOf(who).bars?.includes("confusion")) confuse(on);
} });
const cures = (...kinds) => ({ soon: true, when: ({ status }) => kinds.includes(status?.kind), does: ({ who, on, tell }) => { who.status = null; tell("cured", on, { status: null }); } });
const pinched = (stat) => ({ when: (who) => below(4)(who) && who.stages[stat] < TOP, does: ({ on, shift }) => shift(on, stat, 1) });
const growing = ({ stages }) => [ATTACK, DEFENSE, SPEED, SP_ATTACK, SP_DEFENSE].filter((stat) => stages[stat] < TOP);
/**
 * What each held item does; those that aren't here do nothing in these battles. `attack`, `defense`: times its holder's when it
 * attacks or is hit, by the move's context. `slow`: half the speed. `rushes`: goes first one time in five. `binds`: to its first
 * move. `dodges`: times the accuracy of what is aimed at it. `crit`: steps more likely to be critical. `clings`, `flinches`: % to be left
 * with 1 HP, to make the target flinch. `drinks`: one nth of the damage as HP. `when`: it goes to work at the end of a turn, or at once with
 * `soon`, and `does` this, with what ABILITIES take; then it is used up, unless it `lasts`.
 */
export const HOLDS = {
  silver_powder: boosts("bug"), metal_coat: boosts("steel"), soft_sand: boosts("ground"), hard_stone: boosts("rock"), miracle_seed: boosts("grass"), black_glasses: boosts("dark"),
  black_belt: boosts("fighting"), magnet: boosts("electric"), mystic_water: boosts("water"), sea_incense: boosts("water", 1.05), sharp_beak: boosts("flying"), poison_barb: boosts("poison"),
  never_melt_ice: boosts("ice"), spell_tag: boosts("ghost"), twisted_spoon: boosts("psychic"), charcoal: boosts("fire"), dragon_fang: boosts("dragon"), silk_scarf: boosts("normal"),
  choice_band: { binds: true, attack: ({ physical }) => physical ? 1.5 : 1 },
  soul_dew: { attack: ({ physical, user }) => !physical && isOne(user, "latias", "latios") ? 1.5 : 1, defense: ({ physical, target }) => !physical && isOne(target, "latias", "latios") ? 1.5 : 1 },
  deep_sea_tooth: { attack: ({ physical, user }) => !physical && isOne(user, "clamperl") ? 2 : 1 }, deep_sea_scale: { defense: ({ physical, target }) => !physical && isOne(target, "clamperl") ? 2 : 1 },
  light_ball: { attack: ({ physical, user }) => !physical && isOne(user, "pikachu") ? 2 : 1 }, thick_club: { attack: ({ physical, user }) => physical && isOne(user, "cubone", "marowak") ? 2 : 1 },
  metal_powder: { defense: ({ physical, target }) => physical && isOne(target, "ditto") ? 2 : 1 },
  macho_brace: { slow: true }, quick_claw: { rushes: true }, bright_powder: { dodges: 0.9 }, lax_incense: { dodges: 0.95 }, focus_band: { clings: 10 }, kings_rock: { flinches: 10 }, shell_bell: { drinks: 8 },
  scope_lens: { crit: () => 1 }, lucky_punch: { crit: (user) => isOne(user, "chansey") ? 2 : 0 }, stick: { crit: (user) => isOne(user, "farfetchd") ? 2 : 0 },
  leftovers: { lasts: true, when: ({ hp, stats }) => hp < stats[0], does: ({ who, on, mend }) => mend(on, part(who, 16)) },
  oran_berry: tonic(() => 10), berry_juice: tonic(() => 20), sitrus_berry: tonic(() => 30),
  figy_berry: tasty(ATTACK), wiki_berry: tasty(SP_ATTACK), mago_berry: tasty(SPEED), aguav_berry: tasty(SP_DEFENSE), iapapa_berry: tasty(DEFENSE),
  cheri_berry: cures("paralysis"), chesto_berry: cures("sleep"), pecha_berry: cures("poison", "toxic"), rawst_berry: cures("burn"), aspear_berry: cures("freeze"),
  persim_berry: { soon: true, when: ({ confused }) => confused, does: ({ who, on, tell }) => { who.confused = 0; tell("cured", on, { status: who.status?.kind ?? null }); } },
  lum_berry: { soon: true, when: ({ status, confused }) => status || confused, does: ({ who, on, tell }) => { Object.assign(who, { status: null, confused: 0 }); tell("cured", on, { status: null }); } },
  leppa_berry: { when: ({ pp }) => pp.includes(0), does: ({ who, on, tell }) => { const at = who.pp.indexOf(0), move = who.mon.moves[at]; who.pp[at] = Math.min(10, fullPp(move)); tell("refills", on, { cause: move }); } },
  liechi_berry: pinched(ATTACK), ganlon_berry: pinched(DEFENSE), salac_berry: pinched(SPEED), petaya_berry: pinched(SP_ATTACK), apicot_berry: pinched(SP_DEFENSE),
  lansat_berry: { when: (who) => below(4)(who) && !who.now.focus, does: ({ who, on, tell }) => { who.now.focus = {}; tell("starts", on, { ailment: "focus" }); } },
  starf_berry: { when: (who) => below(4)(who) && growing(who).length, does: ({ who, on, rand16, shift }) => shift(on, any(growing(who), rand16), 2) },
  white_herb: { soon: true, when: ({ stages }) => stages.some((n) => n < 0), does: ({ who, on, tell }) => { who.stages = who.stages.map((n) => Math.max(0, n)); tell("restored", on); } },
  mental_herb: { soon: true, when: ({ now }) => now.love, does: ({ who, on, tell }) => { delete who.now.love; tell("ends", on, { ailment: "love" }); } },
};
export const heldOf = ({ item }) => HOLDS[item] ?? {};
/** What only holds one while the other stays out, what Baton Pass hands on, and what ends by itself, at the end of a turn. */
export const TIES = ["trap", "held", "love", "aimed"];
export const PASSED = ["sub", "focus", "held", "hex", "seed", "aimed", "perish", "root", "mud", "wet"];
export const TIMED = ["disable", "encore", "aimed", "charged", "taunt"];
export const SCREENS = ["reflect", "light_screen", "mist", "safeguard"];

// What moves and conditions do in the battles you play, by pokeemerald's battle scripts. battle.js plays them and names
// no move itself: a new rule is a new entry here.
import { STAT_LABELS, moveLabel } from "./growth.js";
import { GROWTH } from "./editions/growth-data.js";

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

/**
 * What each move does, by its effect in MOVE_STATS. The functions take the move's context, `{ battle, by, user, target,
 * mine, theirs, weather, rand16, … }` (sight() in battle.js).
 *
 * What it brings: `self`: to its user, not the target. `stages`: [stat, steps] each. `status`: a key of AILMENTS, or one
 * of several. `confuse`, `flinch`. `trap`: held and hurt for 2 to 5 turns. `sets`: a mark on its user. `clear`: ends all
 * stat changes. `copy`: takes over the target's. `cost`: half its HP. `heal`: so much HP. `rest`: and sleeps.
 * `weather`: a key of WEATHER. `not`: the type it isn't for. `idle`: nothing, as it says.
 *
 * An attack has these in `side`, by its chance, or always with `sure`. `always`: even when it misses. `after`: once it
 * hit. `hits`: how often. `each`: every hit can miss. `type`, `accuracy`, `power`, `fixed`, `base`, `double`:
 * other than usual. `crit`: steps more likely to be a critical hit. `drain`: takes half the damage as HP. `recoil`: one nth of
 * it. `crash`: hurt by a miss. `spares`: leaves 1 HP. `lock`: goes on for turns, `tires`: then confused, `loud`: nobody
 * sleeps. `builds`: counts its hits in a row. `thaws`, `asleep`: works frozen, asleep. `chases`: hits one that leaves.
 * `why`: why it fails now, a key of FAILS in battle.js.
 */
export const EFFECTS = {
  attack_up: onSelf([ATTACK, 1]), attack_up_2: onSelf([ATTACK, 2]), defense_up: onSelf([DEFENSE, 1]), defense_up_2: onSelf([DEFENSE, 2]),
  defense_curl: { ...onSelf([DEFENSE, 1]), sets: "curled" }, speed_up_2: onSelf([SPEED, 2]), special_attack_up: onSelf([SP_ATTACK, 1]), special_attack_up_2: onSelf([SP_ATTACK, 2]),
  special_defense_up_2: onSelf([SP_DEFENSE, 2]), evasion_up: onSelf([EVASION, 1]), minimize: { ...onSelf([EVASION, 1]), sets: "small" },
  cosmic_power: onSelf([DEFENSE, 1], [SP_DEFENSE, 1]), bulk_up: onSelf([ATTACK, 1], [DEFENSE, 1]), calm_mind: onSelf([SP_ATTACK, 1], [SP_DEFENSE, 1]),
  dragon_dance: onSelf([ATTACK, 1], [SPEED, 1]), curse: { ...onSelf([SPEED, -1], [ATTACK, 1], [DEFENSE, 1]), not: "ghost" },
  belly_drum: { ...onSelf([ATTACK, 2 * TOP]), cost: true },
  attack_down: onFoe([ATTACK, -1]), attack_down_2: onFoe([ATTACK, -2]), defense_down: onFoe([DEFENSE, -1]), defense_down_2: onFoe([DEFENSE, -2]),
  speed_down: onFoe([SPEED, -1]), speed_down_2: onFoe([SPEED, -2]), special_defense_down_2: onFoe([SP_DEFENSE, -2]),
  accuracy_down: onFoe([ACCURACY, -1]), evasion_down: onFoe([EVASION, -1]), tickle: onFoe([ATTACK, -1], [DEFENSE, -1]),
  splash: { self: true, idle: true }, haze: { self: true, clear: true }, psych_up: { self: true, copy: true },
  sleep: { status: "sleep" }, paralyze: { status: "paralysis" }, poison: { status: "poison" }, toxic: { status: "toxic" }, will_o_wisp: { status: "burn" },
  confuse: { confuse: true }, teeter_dance: { confuse: true }, swagger: { ...onFoe([ATTACK, 2]), confuse: true }, flatter: { ...onFoe([SP_ATTACK, 1]), confuse: true },
  restore_hp: { self: true, heal: half }, softboiled: { self: true, heal: half }, morning_sun: { self: true, heal: bySun },
  synthesis: { self: true, heal: bySun }, moonlight: { self: true, heal: bySun }, rest: { self: true, heal: ({ user }) => user.stats[0], rest: true },
  rain_dance: { self: true, weather: "rain" }, sunny_day: { self: true, weather: "sun" }, sandstorm: { self: true, weather: "sand" }, hail: { self: true, weather: "hail" },

  // Damage alone. Those in the second line would do more with held items, money or a target out of reach, which these battles don't have.
  hit: {}, quick_attack: {}, razor_wind: {}, recharge: {}, focus_punch: {}, explosion: {}, spit_up: {}, brick_break: {},
  thief: {}, knock_off: {}, pay_day: {}, earthquake: {}, gust: {}, sky_uppercut: {},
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
  rapid_spin: { after: ({ user, by, tell }) => { if (user.now.trap) { tell("ends", by, { ailment: "trap", cause: user.now.trap.move }); delete user.now.trap; } } },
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
const gangOf = ({ team }) => team.filter(({ hp, status }) => hp && !status);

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
/** What only holds one while the other stays out. */
export const TIES = ["trap"];

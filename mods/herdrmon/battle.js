// A trainer battle by Gen 3's rules, a turn at a time (takeTurn) or all at once (fight): the caller shows `rounds` and
// saves the result. Pure but for the battle itself; it leaves the Pokémon it is given untouched. What moves do is in
// battle-rules.js.
// shortcut: moves that take two turns take one, at half the power, and nobody faints of its own Explosion.
// Add them when a leader's strategy has to matter.
import { TYPE_LABELS, abilityOf, moveLabel, statsOf } from "./growth.js";
import { MOVE_STATS, TYPE_CHART } from "./editions/battle-data.js";
import { monLabel, monTypes } from "./editions/pokedex.js";
import { ABILITY_NAMES } from "./editions/names.js";
import { ITEMS } from "./roster.js";
import {
  ABILITIES, ACCURACY, AILMENTS, ATTACK, DEFENSE, EFFECTS, EVASION, HOLDS, PASSED, SCREENS, SPEED, SP_ATTACK, SP_DEFENSE, STAT_NAMES, TIES, TIMED, TOP, WEATHER, benchOf, heldOf, part, traitOf,
} from "./battle-rules.js";

export { ABILITIES, AILMENTS, HOLDS };
export const TURN_CAP = 200;
const PHYSICAL = new Set(["normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel"]);
const isPhysical = (type) => !type || PHYSICAL.has(type);
const STRUGGLE = [null, 50, 0, 0, "recoil", 0, 0, "CPT"]; // instead of a move, null
const f = Math.floor;
const OTHER = { mine: "foe", foe: "mine" };
const HIT_RATE = [33, 36, 43, 50, 60, 75, 100, 133, 166, 200, 233, 266, 300]; // in %, by accuracy less evasion
const CRIT_RATE = [16, 8, 4, 3, 2]; // one in so many, by the move's steps

/** A move about to be used, as the functions in EFFECTS take it. In a `plain` battle it is damage and nothing else. */
function sight(battle, by, move, rand16 = () => 0x8000) {
  const foe = OTHER[by], [type, power, accuracy, , effect, chance, priority, flags] = MOVE_STATS[move] ?? STRUGGLE;
  const x = { battle, by, foe, mine: battle[by], theirs: battle[foe], user: up(battle[by]), target: up(battle[foe]), weather: weatherOf(battle), move, type, power, accuracy, chance, flags, rand16 };
  const rule = battle.plain ? {} : EFFECTS[effect], does = rule.as?.(x) ?? rule;
  return { ...x, does, priority: battle.plain ? 0 : priority, type: does.type?.(x) ?? type, accuracy: does.accuracy?.(x) ?? accuracy };
}
/** The weather that counts, a key of WEATHER. */
const skyOf = (battle) => [battle.mine, battle.foe].some((side) => traitOf(up(side)).calms) ? undefined : battle.weather?.kind;
const weatherOf = (battle) => WEATHER[skyOf(battle)];

/** Whether it is an attack. */
const strikes = ({ power, does }) => power > 0 || !!(does.power || does.fixed);

const inStages = (n) => Math.max(-TOP, Math.min(TOP, n));
/** How many stages `stat` really moves by. */
const bend = ({ stages }, stat, steps) => inStages(stages[stat] + steps) - stages[stat];
/** A stat with its stage counted, or `stage` instead. */
const statOf = ({ stats, stages }, stat, stage = stages[stat]) => f(stats[stat] * (10 + 5 * Math.max(0, stage)) / (10 - 5 * Math.min(0, stage)));
const speedOf = (battle, by) => {
  const who = up(battle[by]), { speeds } = traitOf(who);
  return f(statOf(who, SPEED) * (speeds && speeds === skyOf(battle) ? 2 : 1) / (heldOf(who).slow ? 2 : 1) / (who.status?.kind === "paralysis" ? 4 : 1));
};
/** Above 0 when yours is the quicker one. */
const leadOf = (battle) => speedOf(battle, "mine") - speedOf(battle, "foe");

const noisy = ({ mine, foe }, who) => !traitOf(who).deaf && [mine, foe].some((side) => up(side).now.lock?.loud);
const immune = (who, kind) => !!traitOf(who).bars?.includes(kind);
/** Why `who` can't get the status `kind`, or null. */
const bars = (battle, who, kind) => immune(who, kind) ? "trait" : AILMENTS[kind].spares?.some((type) => who.types.includes(type)) ? "immune" : who.status || weatherOf(battle)?.bars === kind || (kind === "sleep" && noisy(battle, who)) ? "failed" : null;

/** The ability that keeps a move from working, { ability, owner }, or undefined. */
function shunned(x) {
  const { by, foe, user, target, type, does } = x, seen = { ...x, hits: strikes(x), chart: effectOn(type, target) };
  for (const [owner, who] of [[foe, target], [by, user]]) if (traitOf(who).stifles?.(seen)) return { ability: who.ability, owner };
  return !does.self && traitOf(target).shuns?.(seen) ? { ability: target.ability, owner: foe } : undefined;
}

/** Why a status move changes nothing now, a key of FAILS, or "idle" when it goes ahead all the same; null when it does
 *  something. */
function stops(x) {
  const { battle, theirs, user, target, type, does } = x, { self, stages = [], status, confuse, heal, rest, cost, clear, copy, weather } = does, who = self ? user : target;
  if (shunned(x)) return "trait";
  const why = does.why?.(x);
  if (why) return why;
  if (!self && target.now.sub && !does.through) return "failed";
  const leads = status || does.leads || (rest && "sleep") || (confuse && !stages.length && "confusion");
  if (leads && immune(who, leads)) return "trait";
  if (!self && theirs.fx.safeguard && leads && leads !== "love") return "safeguard";
  if (!self && theirs.fx.mist && stages.length && stages.every(([, steps]) => steps < 0)) return "mist";
  if (!self && !confuse && stages.length && stages.every(([stat, steps]) => steps < 0 && traitOf(who).keeps?.includes(stat))) return does.dies ? null : "trait";
  if (does.calls) return (x.called = does.calls(x)) === undefined ? "failed" : null;
  if (does.says) return "idle";
  if (does.run || does.dies) return null;
  if (weather) return battle.weather?.kind === weather ? "failed" : null;
  // Only paralysis asks the type chart, as in the games: Thunder Wave does nothing to Ground.
  if (status) return status === "paralysis" && !effectOn(type, who) ? "immune" : bars(battle, who, status);
  if (heal) return who.hp === who.stats[0] ? "full" : rest && noisy(battle, who) ? "failed" : null;
  if (confuse && !who.confused) return null;
  if (cost) return who.hp > part(who, 2) && who.stages[ATTACK] < TOP ? null : "failed";
  const changes = clear ? [user, target].some((one) => one.stages.some(Boolean)) : copy ? target.stages.some((n, stat) => n !== user.stages[stat])
    : stages.some(([stat, steps]) => bend(who, stat, steps));
  return changes ? null : confuse ? "failed" : "idle";
}

/** How well a type does against it. One that Foresight has seen through is no ghost to these. */
const effectOn = (type, target) => target.types.reduce((by, other) => by * ((target.now.seen && other === "ghost" && !TYPE_CHART[type]?.[other] ? 1 : TYPE_CHART[type]?.[other]) ?? 1), 1);

/** Hit number `n`, from 0, before types and luck. A critical hit ignores the stages that make it weaker. */
function baseOf(x, crit, n) {
  const { user, target, type, does } = x, power = does.power ? does.power(x, n, x.power) : x.power;
  if (does.base) return does.base(x, n, power);
  const physical = isPhysical(type), [hits, guards] = physical ? [ATTACK, DEFENSE] : [SP_ATTACK, SP_DEFENSE], [mine, theirs] = [traitOf(user), traitOf(target)], seen = { ...x, physical };
  const attack = f(statOf(user, hits, crit ? Math.max(0, user.stages[hits]) : undefined) * (mine.attack?.(seen) ?? 1) * (heldOf(user).attack?.(seen) ?? 1) * (physical ? 1 : theirs.softens?.(seen) ?? 1));
  const defense = f(statOf(target, guards, crit ? Math.min(0, target.stages[guards]) : undefined) * (theirs.defense?.(seen) ?? 1) * (heldOf(target).defense?.(seen) ?? 1));
  const sport = { electric: "mud", fire: "wet" }[type], damped = sport && [user, target].some(({ now }) => now[sport]);
  const base = f(f(f(2 * user.mon.level / 5 + 2) * f(power * (damped ? 0.5 : 1) * (mine.power?.(seen) ?? 1)) * attack / defense) / 50);
  const walled = !crit && x.theirs?.fx[physical ? "reflect" : "light_screen"];
  return f(base / (physical && user.status?.kind === "burn" && !mine.hardy ? 2 : 1) / (walled ? 2 : 1) * (x.weather?.power?.[type] ?? 1) * (user.now.fire && type === "fire" ? 1.5 : 1)) + 2;
}

function damageOf(x, roll, crit = false, n = 0) {
  const { user, target, type, does } = x, effect = does.typeless ? 1 : effectOn(type, target);
  if (does.fixed) return effect && does.fixed(x);
  const base = baseOf(x, crit, n) * (crit ? 2 : 1) * (does.double?.(x) ? 2 : 1) * (user.now.charged && type === "electric" ? 2 : 1);
  return effect && Math.max(1, f(f(f(base * (user.types.includes(type) && !does.typeless ? 1.5 : 1)) * effect) * roll / 100));
}

/** What an attack does on average, 0 when it fails now. */
const meanOf = (x) => x.does.why?.(x) || shunned(x) ? 0 : damageOf(x, 100) * (x.does.hits?.(x) ?? 1);

/** The move that does the most on average, or null, Struggle, when nothing it can still use does damage. */
function choose(battle, by) {
  let best = null, most = 0;
  const user = up(battle[by]);
  for (const [i, move] of user.mon.moves.entries()) {
    const x = sight(battle, by, move), mean = strikes(x) && user.pp[i] > 0 ? meanOf(x) * (x.accuracy || 100) : 0;
    if (mean > most) { best = move; most = mean; }
  }
  return best;
}

/** The foe's move against you: its best, or, when that can't make yours faint now, half the time a status move that
 *  would do something and that it hasn't used. */
function foeMove(battle, rand16) {
  const user = up(battle.foe), usable = usableOf(battle, "foe"), [best] = [choose(battle, "foe")].map((move) => usable.includes(move) ? move : usable[rand16() % usable.length]);
  if (best == null || meanOf(sight(battle, "foe", best)) >= up(battle.mine).hp) return best;
  // A foe only leaves the field when it faints, so one with all its PP is one it hasn't used.
  const tricks = usable.filter((move) => user.pp[user.mon.moves.indexOf(move)] === fullPp(move) && [sight(battle, "foe", move)].every((x) => !strikes(x) && !stops(x)));
  return tricks.length && rand16() & 1 ? tricks[rand16() % tricks.length] : best;
}

// ---- a battle, turn by turn ----------------------------------------------------------------------

const up = ({ team, out }) => team[out];
const nextOf = ({ team }) => team.findIndex(({ hp }) => hp > 0);
/** What is gone once it leaves the field. */
const unbent = (mon, plain) => ({ types: monTypes(mon.species), ability: plain ? null : abilityOf(mon), stages: Array(8).fill(0), confused: 0, now: { fresh: 1 }, turn: {}, own: null });
const lookOf = ({ mon, hp, stats, status }) => ({ mon, hp, maxHp: stats[0], status: status?.kind ?? null });
const sent = (by, who) => ({ sent: true, by, ...lookOf(who) });

/** A battle at its start: `mine` and `foe` are { team: [{ mon, slot, stats, types, hp, pp, status, stages, confused }],
 *  out, fx }, `out` who fights, `slot` its place in the list given, `pp` in the order of its moves, `status` { kind: a key
 *  of AILMENTS, turns: left asleep or gone by badly poisoned } or null, `stages` from -6 to 6 by stat, `confused` the
 *  turns left. `now` is what else goes on with it while it is out, `turn` what happened to it this turn, `own` what it was
 *  before Transform or Mimic, `item` what it holds, `spent` what it used up last, `ate` whether that was its own, `lost` once it was knocked off, `fx` what goes on on that side. `weather` { kind: a key of WEATHER, turns } or null. `plain`: moves are damage alone, as fight() has them. Eggs stay out. */
export function openBattle(mine, foes, plain = false) {
  const side = (list) => ({ out: 0, fx: {}, team: list.flatMap((mon, slot) => {
    if (mon.egg) return [];
    const stats = statsOf(mon);
    return [{ mon, slot, stats, hp: stats[0], pp: mon.moves.map(fullPp), status: null, item: plain ? null : mon.item ?? null, ...unbent(mon, plain) }];
  }) });
  return { plain, weather: null, mine: side(mine), foe: side(foes) };
}

/** true once you won, false once you lost, null while it goes on. */
export const wonBattle = ({ mine, foe }) => nextOf(mine) < 0 ? false : nextOf(foe) < 0 ? true : null;

/** The move yours goes on with whether you like it or not, or undefined. */
export const lockedIn = ({ mine }) => up(mine).now.lock?.move;

/** Why yours can't be called back, or null. */
export function heldBy(battle) {
  const { trap, held, root } = up(battle.mine).now, { ability } = up(battle.foe);
  return traitOf(up(battle.foe)).holds?.(up(battle.mine)) ? `對手的特性「${ABILITY_NAMES[ability]}」讓牠無法替換` : lockedIn(battle) != null ? "招式還沒有結束，不能替換" : trap ? `被${moveLabel(trap.move)}困住了，不能替換` : held ? "無法逃走，不能替換" : root ? "在地上扎了根，不能替換" : null;
}

/** Why `by` can't use `move`, a key of BARRED, or undefined. */
function barOf(battle, by, move) {
  const who = up(battle[by]), { now: { disable, encore, taunt, torment, last, choice } } = who, other = up(battle[OTHER[by]]);
  return disable?.move === move ? "disable" : taunt && !strikes(sight(battle, by, move)) ? "taunt" : other.now.seal && other.mon.moves.includes(move) ? "seal"
    : torment && last === move ? "torment" : encore && encore.move !== move ? "encore"
    : heldOf(who).binds && who.mon.moves.includes(choice) && choice !== move ? "choice" : undefined;
}
const BARRED = { disable: "這招被封住了", taunt: "中了挑釁，只能用攻擊招式", seal: "這招被對手封印了", torment: "不能連續使用同一招", encore: "接受了鼓掌，只能再用同一招", choice: "帶著講究頭帶，只能用同一招" };
/** The same for yours, in words, or null. */
export const barredBy = (battle, move) => BARRED[barOf(battle, "mine", move)] ?? null;

/** Whether `move` hands over to another of yours, for you to pick. */
export const passesOn = ({ mine }, move) => !!EFFECTS[MOVE_STATS[move]?.[4]]?.passes && benchOf(mine).length > 0;

/** What yours can use now, or only null, Struggle, when there is nothing. */
export const movesOf = (battle) => lockedIn(battle) != null ? [lockedIn(battle)] : usableOf(battle, "mine");
function usableOf(battle, by) {
  const { mon, pp } = up(battle[by]), usable = mon.moves.filter((move, i) => pp[i] > 0 && !barOf(battle, by, move));
  return usable.length ? usable : [null];
}

/** Whether yours has fainted, so the next thing to do is to send another. */
export const mustSwitch = ({ mine }) => up(mine).hp === 0;

const fullPp = (move) => MOVE_STATS[move]?.[3] ?? 0;
/** Whether an item of ITEMS would do anything for yours at place `at`. */
export function helps({ mine: { team } }, item, at) {
  const { heal, cure, revive } = ITEMS[item], { mon, hp, stats, status, confused, pp } = team[at];
  if (revive || !hp) return !!revive && !hp;
  return heal ? hp < stats[0] : cure ? !!status || confused > 0 : mon.moves.some((move, i) => pp[i] < fullPp(move));
}

/** Who is out, as beatsOf() takes it. */
export function onField(battle) {
  const shown = (who) => who.hp ? { ...lookOf(who), was: who.hp } : null;
  return { mine: shown(up(battle.mine)), foe: shown(up(battle.foe)) };
}

/** The first two are sent out, and what their abilities do then, as rounds. */
export function opening(battle) {
  const rounds = [sent("foe", up(battle.foe)), sent("mine", up(battle.mine))], { settle } = field(battle, rounds);
  settle(leadOf(battle) < 0 ? "foe" : "mine");
  return rounds;
}

/** Everything that can happen in `battle`, told in `rounds`. `to`: whom Baton Pass hands over to. */
function field(battle, rounds, rand16, to) {
  /** `keep`: with what Baton Pass hands on. */
  const send = (by, at, { fresh = 2, keep = false, dragged } = {}) => {
    const last = up(battle[by]), { now, stages, confused, own } = last, other = up(battle[OTHER[by]]);
    // PP spent on moves it still had count; those of a copy don't.
    if (own) Object.assign(last, { mon: own.mon, stats: own.stats, pp: own.pp.map((left, i) => !now.changed && last.mon.moves[i] === own.mon.moves[i] ? last.pp[i] : left) });
    if (traitOf(last).heals) last.status = null;
    Object.assign(last, unbent(last.mon, battle.plain));
    for (const tie of TIES) if (!keep || !PASSED.includes(tie)) delete other.now[tie];
    if (last.status?.kind === "toxic") last.status.turns = 0; // starts over
    battle[by].out = at;
    const who = up(battle[by]), { spikes } = battle[by].fx;
    if (keep) Object.assign(who, { stages, confused, now: Object.fromEntries(PASSED.filter((key) => now[key]).map((key) => [key, now[key]])) });
    who.now.fresh = fresh; // the turn it comes in isn't its first
    who.turn = { over: true };
    rounds.push({ ...sent(by, who), dragged });
    if (spikes && !who.types.includes("flying") && !traitOf(who).floats) hurt(by, "spikes", part(who, 2 * (5 - spikes)));
    settle(by);
  };
  /** Everything an ability acts on and with, for the one out on `on`. */
  const at = (on) => {
    const who = up(battle[on]), other = OTHER[on];
    return { battle, who, on, other, against: up(battle[other]), sky: skyOf(battle), rand16, tell, hurt, mend, afflict, confuse, shift, brew, show: () => show(on),
      luck: (n) => rand16() % n === n - 1, open: (side, kind) => !bars(battle, up(battle[side]), kind) }; // Safeguard doesn't stop abilities
  };
  /** Names the ability that is at work, unless its owner has just fainted and is gone from the field. */
  const show = (on) => { if (up(battle[on]).hp) tell("trait", on, { ability: up(battle[on]).ability }); };
  /** What the abilities of those that have come in do, `first`'s before the other's, once there are two. */
  const settle = (first) => {
    if (!up(battle.mine).hp || !up(battle.foe).hp) return;
    for (const on of [first, OTHER[first]]) {
      const { now } = up(battle[on]);
      if (now.settled) continue;
      now.settled = true;
      traitOf(up(battle[on])).enters?.(at(on));
    }
    adjust();
  };
  /** What abilities set right whenever something has changed: Castform's form, and ailments they don't allow. */
  const adjust = () => {
    for (const on of ["mine", "foe"]) {
      const who = up(battle[on]), { forms, bars: barred = [] } = traitOf(who), sky = skyOf(battle);
      if (!who.hp) continue;
      const type = sky && sky !== "sand" ? WEATHER[sky].type : "normal";
      if (forms && who.mon.species === "castform" && who.types[0] !== type) { show(on); who.types = [type]; tell("types", on, { type }); }
      if (!barred.includes(who.status?.kind) && !(who.confused && immune(who, "confusion")) && !(who.now.love && immune(who, "love"))) continue;
      show(on);
      if (immune(who, "confusion")) who.confused = 0;
      if (immune(who, "love")) delete who.now.love;
      if (barred.includes(who.status?.kind)) who.status = null;
      tell("cured", on, { status: who.status?.kind ?? null });
    }
    for (const on of ["mine", "foe"]) consume(on, true);
  };
  /** What it holds goes to work when it is time. `soon`: only what doesn't wait for the end of the turn. */
  const consume = (on, soon = false) => {
    const who = up(battle[on]), { item } = who, held = heldOf(who);
    if (!who.hp || (soon && !held.soon) || !held.when?.(who)) return;
    tell("held", on, { item });
    if (!held.lasts) { Object.assign(who, { item: null, spent: item }); if (item === who.mon.item) who.ate = true; }
    held.does(at(on));
  };
  /** Whether a Focus Band leaves it 1 HP. */
  const clings = (on, damage) => { const who = up(battle[on]); return damage >= who.hp && !!heldOf(who).clings && percent(heldOf(who).clings); };
  const clung = (on) => { tell("held", on, { item: up(battle[on]).item }); tell("lingers", on, { ailment: "endure" }); };
  /** As hurt(), for what a Focus Band helps against. */
  const beat = (on, ailment, much, more) => { const kept = clings(on, much); hurt(on, ailment, kept ? up(battle[on]).hp - 1 : much, more); if (kept) clung(on); };
  const brew = (kind, turns = 5) => { battle.weather = { kind, turns }; tell("weather", null, { weather: kind, phase: "starts" }); };
  /** A stat of `on` moves by so many stages. `foes`: by the other's doing. `quiet`: as a side effect, told only when it does. */
  const shift = (on, stat, by, { foes = false, quiet = false } = {}) => {
    const who = up(battle[on]), steps = bend(who, stat, by);
    if (foes && by < 0 && battle[on].fx.mist) return;
    if (foes && by < 0 && traitOf(who).keeps?.includes(stat)) { if (!quiet) show(on); return; }
    who.stages[stat] += steps;
    if (steps || !quiet) tell("stage", on, { stat, steps, up: by > 0 });
  };
  const tell = (what, on, more) => rounds.push({ what, on, ...more });
  /** `on` loses HP: what every round that may make it faint has to say. */
  const lose = (on, much) => {
    const by = OTHER[on], who = up(battle[on]), damage = Math.min(who.hp, much);
    who.hp -= damage;
    if (!who.hp) who.status = null;
    return { by, slot: up(battle[by]).slot, damage, target: (who.own ?? who).mon.species, targetSlot: who.slot, hp: who.hp, maxHp: who.stats[0], fainted: who.hp === 0 };
  };
  const hurt = (on, ailment, much, more) => tell("hurts", on, { ailment, ...more, ...lose(on, much) });
  const mend = (on, much) => { const who = up(battle[on]); who.hp = Math.min(who.stats[0], who.hp + much); tell("heals", on, { hp: who.hp }); };
  const roll = () => 85 + rand16() % 16;
  const percent = (chance) => rand16() % 100 >= 100 - chance;
  const wake = (on, kind) => { up(battle[on]).status = null; tell("ends", on, { ailment: kind }); };
  const afflict = (on, kind, turns = kind === "sleep" ? 2 + rand16() % 4 : 0) => {
    up(battle[on]).status = { kind, turns };
    tell("starts", on, { ailment: kind });
    const back = kind === "toxic" ? "poison" : kind, other = OTHER[on];
    if (!traitOf(up(battle[on])).shares?.includes(kind) || !up(battle[other]).hp || !at(on).open(other, back)) return;
    show(on);
    up(battle[other]).status = { kind: back, turns: 0 };
    tell("starts", other, { ailment: back });
  };
  const confuse = (on) => { up(battle[on]).confused = 2 + rand16() % 4; tell("starts", on, { ailment: "confusion" }); };

  /** Whether it gets to act: its status, flinching, a move it can't use, confusion, paralysis or love may stop it. */
  const ready = ({ by, user, does, move }) => {
    const rests = (ailment) => { tell("stops", by, { ailment }); return false; };
    if (user.status?.kind === "sleep") {
      user.status.turns = Math.max(0, user.status.turns - (traitOf(user).wakes ?? 1));
      if (!user.status.turns || noisy(battle, user)) wake(by, "sleep");
      else if (!rests("sleep") && !does.asleep) return false;
    }
    if (user.status?.kind === "freeze") {
      if (rand16() % 5 && !does.thaws) return rests("freeze");
      wake(by, "freeze");
    }
    if (traitOf(user).loafs && user.now.tired) return rests("loaf");
    if (user.turn.flinch) return rests("flinch");
    const bar = !user.now.lock && barOf(battle, by, move);
    if (["disable", "taunt", "seal"].includes(bar)) { tell("barred", by, { cause: move }); return false; }
    if (user.confused) {
      tell(--user.confused ? "lingers" : "ends", by, { ailment: "confusion" });
      if (user.confused && !(rand16() & 1)) { beat(by, "confusion", damageOf({ user, target: user, type: null, power: 40, does: {} }, roll())); return false; }
    }
    if (user.status?.kind === "paralysis" && !(rand16() % 4)) return rests("paralysis");
    if (!user.now.love) return true;
    tell("lingers", by, { ailment: "love" });
    return rand16() & 1 ? true : rests("love");
  };
  const see = (by, move) => ({ ...sight(battle, by, move, rand16), to, tell, hurt, mend, send });
  /** A turn of `by`, with the move picked for it. */
  const act = (by, picked) => {
    const user = up(battle[by]), move = picked == null ? null : user.now.encore?.move ?? picked, x = see(by, move), place = user.mon.moves.indexOf(move);
    delete user.now.bond;
    delete user.now.grudge;
    const costs = place >= 0 && user.now.lock?.move !== move, awake = ready(x), able = awake && !(costs && !user.pp[place]);
    if (awake && !able) tell("spent", by, { cause: move }); // Spite took the last ones
    if (able && costs) user.pp[place] -= Math.min(user.pp[place], x.flags.includes("T") && traitOf(x.target).presses ? 2 : 1);
    if (able) user.now.last = move;
    if (able && heldOf(user).binds && !user.mon.moves.includes(user.now.choice)) user.now.choice = move;
    const worked = able && perform(x);
    if (!worked) delete user.now.lock;
    for (const run of ["rage", "fury", "guard"]) if (!worked || x.does.builds !== run) delete user.now[run];
    user.turn.over = true;
    adjust();
  };
  /** Uses a move, one of its own or one that another calls; whether it worked. */
  const perform = (x) => {
    const { by, foe, user, target, does, move, flags } = x, used = { by, species: user.mon.species, slot: user.slot, move }, aimed = !does.self;
    const taken = (what) => { rounds.push({ ...used, missed: false, failed: null }); tell(what, foe); perform(see(foe, move)); return true; };
    if (aimed && target.turn.guard && flags.includes("P")) {
      rounds.push({ ...used, missed: false, failed: "guarded" });
      if (does.crash) crash(x);
      if (does.dies) hurt(by, "memento", user.hp);
      return false;
    }
    if (target.turn.coat && flags.includes("M")) { delete target.turn.coat; return taken("bounces"); }
    if (target.turn.snatch && flags.includes("S")) { delete target.turn.snatch; return taken("snatches"); }
    const { accuracy } = traitOf(user), { hides } = traitOf(target);
    const times = (accuracy?.({ physical: strikes(x) && isPhysical(x.type) }) ?? 1) * (hides && hides === skyOf(battle) ? 0.8 : 1) * (heldOf(target).dodges ?? 1);
    const misses = () => !target.now.aimed && x.accuracy > 0 && rand16() % 100 >= (does.steady ? x.accuracy
      : f(x.accuracy * times * HIT_RATE[inStages(user.stages[ACCURACY] - (target.now.seen ? 0 : target.stages[EVASION])) + TOP] / 100));
    const worked = (strikes(x) ? strike : trick)(x, used, misses);
    if (worked && aimed && flags.includes("R")) target.now.struck = move;
    return worked;
  };
  const crash = (x) => { if (effectOn(x.type, x.target) && x.user.hp) hurt(x.by, "crash", Math.min(part(x.target, 2), Math.max(1, f(damageOf(x, roll()) / 2)))); };
  /** An attack; whether it got through. */
  const strike = (x, used, misses) => {
    const { by, foe, theirs, user, target, does, type } = x;
    if (does.stores && !user.now.lock) rounds.push({ ...used, missed: false, failed: null });
    if (does.stores?.(x)) return true;
    const failed = does.why?.(x), missed = !failed && !does.foresees && misses();
    if (!failed && !missed) does.roll?.(x);
    if (failed || does.foresees || x.gift) {
      rounds.push({ ...used, missed: false, failed: failed ?? (x.gift && target.hp === target.stats[0] ? "full" : null) });
      if (!failed && x.gift && target.hp < target.stats[0]) mend(foe, x.gift);
      if (!failed && does.foresees) { theirs.fx.future = { turns: 3, move: x.move, damage: baseOf(x, false, 0) }; tell("starts", by, { ailment: "future", cause: x.move }); }
      return !failed;
    }
    const shuns = !missed && shunned(x);
    if (shuns) { rounds.push({ ...used, missed: false, failed: "trait", ...shuns }); traitOf(target).soaked?.(at(foe)); return false; }
    const hits = does.hits?.(x) ?? 1, odds = CRIT_RATE[Math.min(CRIT_RATE.length - 1, (does.crit ?? 0) + (user.now.focus ? 2 : 0) + (heldOf(user).crit?.(user) ?? 0))];
    const chart = effectOn(type, target), effect = does.typeless ? 1 : does.fixed ? Math.min(1, Math.ceil(chart)) : chart;
    let total = 0, landed = 0, shielded = false;
    for (let n = 0; n < hits && user.hp && (target.hp || !n); n++) {
      if (n && does.each && misses()) break;
      const luck = !missed && effect > 0 && !does.even && !does.fixed, crit = luck && !battle.plain && !traitOf(target).plated && rand16() % odds === odds - 1, { sub } = target.now;
      let damage = missed ? 0 : damageOf(x, luck || battle.plain ? roll() : 100, crit, n);
      const kept = !sub && !does.spares && !target.turn.endure && clings(foe, damage), endures = !sub && damage >= target.hp && (does.spares || target.turn.endure || kept);
      shielded = !!sub;
      if (shielded) sub.hp -= damage = Math.min(sub.hp, damage);
      else if (endures) damage = target.hp - 1;
      const { by: _, slot, ...lost } = lose(foe, shielded ? 0 : damage), hit = { ...lost, effect, crit: crit || undefined, note: missed ? undefined : x.note };
      if (n) tell("again", foe, { by, slot, n: n + 1, ...hit, damage: shielded ? damage : lost.damage });
      else rounds.push({ ...used, damage: shielded ? damage : lost.damage, effect, missed, target: lost.target, targetSlot: lost.targetSlot, hp: lost.hp, maxHp: lost.maxHp, fainted: lost.fainted, crit: hit.crit, note: hit.note });
      if (missed || !effect) break;
      total += shielded ? damage : lost.damage;
      landed++;
      target.now.hitBy = type;
      if (shielded) { tell(sub.hp ? "lingers" : "ends", foe, { ailment: "sub" }); if (!sub.hp) delete target.now.sub; continue; }
      if (kept) clung(foe);
      else if (endures && !does.spares) tell("lingers", foe, { ailment: "endure" });
      target.turn[isPhysical(type) ? "physical" : "special"] = lost.damage;
      if (target.now.lock?.left) target.now.lock.hurt += lost.damage;
      if (target.now.rage && target.hp && bend(target, ATTACK, 1)) { target.stages[ATTACK]++; tell("starts", foe, { ailment: "rage" }); }
      if (target.hp && x.move != null) traitOf(target).struck?.(at(foe), type);
      if (x.flags.includes("C") && lost.damage && user.hp) traitOf(target).touched?.(at(foe));
    }
    if (does.hits && landed) tell("times", foe, { n: landed });
    if (does.always) bring(x, does.always);
    if (missed && does.crash) crash(x);
    if (!landed) return false;
    if (type === "fire" && !shielded && target.status?.kind === "freeze") wake(foe, "freeze");
    const chance = x.chance * (traitOf(user).graced ? 2 : 1), kept = shielded || (traitOf(target).dusty && !does.side?.trap);
    if (does.side && (does.sure || percent(chance)) && (!kept || does.side.self)) bring(x, does.side, true);
    if (does.lock && !user.now.lock) { user.now.lock = { move: x.move, turns: does.lock(x), tires: does.tires, loud: does.loud }; if (does.loud) tell("starts", by, { ailment: "uproar" }); }
    does.after?.(x, shielded);
    if (does.drain) sip(by, Math.max(1, f(total / 2)), !does.pure && traitOf(target).oozes, "drains");
    if (does.recoil && user.hp && (x.move == null || !traitOf(user).hard)) hurt(by, "recoil", Math.max(1, f(total / does.recoil)));
    const { flinches, drinks } = heldOf(user);
    if (flinches && x.flags.includes("K") && !kept && percent(flinches)) bring(x, { flinch: true }, true);
    if (drinks && user.hp && user.hp < user.stats[0]) { tell("held", by, { item: user.item }); mend(by, Math.max(1, f(total / drinks))); }
    if (!target.hp && target.now.grudge && user.now.last != null) { user.pp[user.mon.moves.indexOf(user.now.last)] = 0; tell("grudge", by, { cause: user.now.last }); }
    if (!target.hp && target.now.bond && user.hp) hurt(by, "bond", user.hp);
    return true;
  };
  /** `on` takes in HP it drew from the other, unless that has Liquid Ooze. */
  const sip = (on, much, oozes, what) => {
    const who = up(battle[on]);
    if (!who.hp) return;
    if (oozes) { show(OTHER[on]); hurt(on, "ooze", much); return; }
    who.hp = Math.min(who.stats[0], who.hp + much);
    tell(what, on, { hp: who.hp });
  };
  /** A status move; whether it worked. */
  const trick = (x, used, misses) => {
    const why = stops(x), failed = why === "idle" ? null : why, missed = !failed && !x.does.self && misses();
    const shuns = failed === "trait" && shunned(x), owner = x.does.self ? x.by : x.foe;
    rounds.push({ ...used, missed, failed, ...(failed === "trait" ? shuns || { ability: up(battle[owner]).ability, owner } : {}) });
    if (shuns) traitOf(x.target).soaked?.(at(x.foe));
    if (failed || missed) return false;
    if (x.does.calls) return perform(see(x.by, x.called));
    bring(x, x.does);
    x.does.run?.(x);
    if (x.does.dies) hurt(x.by, "memento", x.user.hp);
    return true;
  };
  /** What a move brings about. As the side effect of an attack it is silent where it does nothing. */
  const bring = (x, brings, side = false) => {
    const { by, foe, user, target, move } = x, { self, stages, status, flinch, trap, sets, heal, rest, cost, clear, copy, weather, says } = brings;
    const on = self ? by : foe, who = self ? user : target, { fx } = battle[on];
    if (!who.hp) return;
    const kind = Array.isArray(status) ? status[rand16() % status.length] : status;
    if (kind && (self || !fx.safeguard) && !bars(battle, who, kind)) afflict(on, kind);
    if (rest) afflict(on, "sleep", 3);
    if (heal) mend(on, heal(x));
    if (cost) { who.hp -= part(who, 2); tell("cost", on, { hp: who.hp }); }
    for (const [stat, by] of stages ?? []) {
      if (self || by > 0 || !who.now.sub) shift(on, stat, by, { foes: !self, quiet: side });
    }
    if (brings.confuse && !who.confused && !fx.safeguard && !immune(who, "confusion")) confuse(on);
    if (flinch && !immune(who, "flinch")) who.turn.flinch = true;
    if (trap && !who.now.trap) { who.now.trap = { move, turns: 3 + rand16() % 4 }; tell("starts", on, { ailment: "trap", cause: move }); }
    if (sets) who.now[sets] = true;
    if (clear) { user.stages.fill(0); target.stages.fill(0); tell("clear", on); }
    if (copy) { user.stages = [...target.stages]; tell("copy", on); }
    if (weather) brew(weather);
    if (says) tell(says, on);
  };
  /** The weather, and `each`, which goes through both sides. */
  const blow = (each) => {
    const { kind, turns } = battle.weather, { hurts } = WEATHER[kind], over = turns === 1;
    battle.weather = over ? null : { kind, turns: turns - 1 };
    tell("weather", null, { weather: kind, phase: over ? "ends" : "lingers" });
    adjust();
    if (over || !hurts || !weatherOf(battle)) return;
    each((on) => { const who = up(battle[on]); if (traitOf(who).hides !== kind && !WEATHER[kind].spares.some((type) => who.types.includes(type))) hurt(on, hurts, part(who, 16)); });
  };
  /** What goes on with `on` at the end of a turn. */
  const windDown = (on) => {
    const who = up(battle[on]), { now } = who, { trap, lock } = now;
    if (now.root && who.hp < who.stats[0]) mend(on, part(who, 16));
    traitOf(who).ends?.(at(on));
    consume(on);
    if (traitOf(who).loafs && now.fresh < 2) now.tired = !now.tired;
    if (now.seed && up(battle[OTHER[on]]).hp) {
      const { hp } = who, { oozes } = traitOf(who);
      hurt(on, "seed", part(who, 8));
      sip(OTHER[on], hp - who.hp, oozes, "heals");
    }
    if (!who.hp) return;
    const { status } = who;
    if (status?.kind === "toxic") hurt(on, "toxic", part(who, 16) * (status.turns = Math.min(15, status.turns + 1)));
    else if (status?.kind === "poison" || status?.kind === "burn") hurt(on, status.kind, part(who, 8));
    if (now.hex && who.hp) hurt(on, "hex", part(who, 4));
    if (trap && who.hp) {
      if (--trap.turns) hurt(on, "trap", part(who, 16), { cause: trap.move });
      else { delete now.trap; tell("ends", on, { ailment: "trap", cause: trap.move }); }
    }
    if (lock?.turns && who.hp) {
      const over = !--lock.turns;
      if (over) delete now.lock;
      if (lock.loud) tell(over ? "ends" : "lingers", on, { ailment: "uproar" });
      if (over && lock.tires && !who.confused) confuse(on);
    }
    if (!who.hp) return;
    for (const key of TIMED) if (now[key] && (!--now[key].turns || (key === "encore" && !who.pp[who.mon.moves.indexOf(now.encore.move)]))) {
      delete now[key];
      if (AILMENTS[key].ends) tell("ends", on, { ailment: key });
    }
    if (now.yawn && !--now.yawn.turns) { delete now.yawn; if (!bars(battle, who, "sleep")) afflict(on, "sleep"); }
    consume(on, true);
  };
  /** What goes on on `on`'s side. */
  const passBy = (on) => {
    const { fx } = battle[on], who = up(battle[on]);
    for (const key of SCREENS) if (fx[key] && !--fx[key].turns) { delete fx[key]; tell("ends", on, { ailment: key }); }
    if (fx.wish && !--fx.wish.turns) { delete fx.wish; if (who.hp && who.hp < who.stats[0]) mend(on, part(who, 2)); }
  };
  const perish = (on) => {
    const who = up(battle[on]), { perish: song } = who.now;
    if (!song) return;
    tell("lingers", on, { ailment: "perish", n: song.turns });
    if (!song.turns--) hurt(on, "perish", who.hp);
  };
  /** An attack from two turns ago arrives. */
  const arrive = (on) => {
    const { fx } = battle[on], { future } = fx, who = up(battle[on]);
    if (!future || --future.turns) return;
    delete fx.future;
    if (!who.hp) return;
    if (rand16() % 100 < MOVE_STATS[future.move][2]) beat(on, "future", f(future.damage * roll() / 100), { cause: future.move });
    else tell("avoids", on, { cause: future.move });
  };
  return { send, settle, act, windDown, passBy, blow, arrive, perish };
}

/**
 * One turn, which changes `battle`: yours uses `move` (null for Struggle; Baton Pass hands over to `to`), or without one
 * `to`, a place in your team, comes in, which takes your turn unless the last one fainted, or you use `item` on `to`, one it helps. The foe does as `foesTurn` says, and its next one comes in when one faints.
 * Returns the rounds, in order: { by: "mine" | "foe", species, slot, move, damage, effect, missed, target, targetSlot,
 * hp, maxHp, fainted, crit, note } for an attack, hp the target's after the hit; { by, species, slot, move, missed, failed } for
 * a status move or an attack that fails; { sent: true, by, mon, hp, maxHp, status } for one that comes in; and { what, on,
 * … }, a key of SAYS or of an ailment and whom it happens to, for everything else, `hp` what it has then, `cause` the
 * move behind it. `by`, `slot` and `fainted` are there whatever makes one faint: who was out against it.
 */
export function takeTurn(battle, { move, to = null, item = null }, rand16, foesTurn = foeMove) {
  const { mine, foe } = battle, rounds = [], { send, settle, act, windDown, passBy, blow, arrive, perish } = field(battle, rounds, rand16, to);
  for (const side of [mine, foe]) up(side).turn = {};
  const treat = () => {
    const who = mine.team[to], { heal, cure, revive, pp } = ITEMS[item], before = who.hp;
    if (heal || revive) who.hp = Math.min(who.stats[0], who.hp + (heal ?? part(who, 2)));
    if (cure) { who.status = null; who.confused = 0; }
    if (pp) who.pp = who.pp.map((left, i) => Math.min(fullPp(who.mon.moves[i]), left + pp));
    rounds.push({ what: "item", on: "mine", item, species: who.mon.species, healed: who.hp - before, ...(to === mine.out ? { hp: who.hp, status: who.status?.kind ?? null } : {}) });
  };
  const swaps = to != null && item == null && move === undefined;
  if (swaps && mustSwitch(battle)) { send("mine", to, { fresh: 1 }); return rounds; }
  const picks = { mine: move ?? null, foe: up(foe).now.lock?.move ?? foesTurn(battle, rand16) }; // the foe doesn't know yet what you do
  const both = () => up(mine).hp > 0 && up(foe).hp > 0;
  let order = ["mine", "foe"];
  const rush = (by) => heldOf(up(battle[by])).rushes && rand16() < 0xFFFF / 5 ? 1 : 0;
  if (item != null) {
    treat();
    up(mine).turn.over = true;
    act("foe", picks.foe);
  } else if (swaps) {
    const chased = sight(battle, "foe", picks.foe).does.chases;
    up(mine).turn.leaving = true;
    if (chased) act("foe", picks.foe);
    if (up(mine).hp) send("mine", to);
    if (!chased && both()) act("foe", picks.foe);
  } else {
    const quicker = rush("mine") - rush("foe") || leadOf(battle) || (rand16() & 1) - 0.5, [ours, theirs] = ["mine", "foe"].map((by) => sight(battle, by, picks[by]).priority);
    if ((ours - theirs || quicker) < 0) order = ["foe", "mine"];
    const second = battle[order[1]].out;
    act(order[0], picks[order[0]]);
    // One that was driven out has no turn left; one that Baton Pass brought in leaves the other's.
    if (both() && battle[order[1]].out === second) act(order[1], picks[order[1]]);
  }
  const lead = leadOf(battle); // speed alone from here on
  if (lead) order = lead > 0 ? ["mine", "foe"] : ["foe", "mine"];
  // Both may faint here; whoever loses the last one first has lost.
  const each = (step) => { for (const on of order) if (wonBattle(battle) == null && up(battle[on]).hp) step(on); };
  for (const on of order) if (wonBattle(battle) == null) passBy(on);
  if (battle.weather && wonBattle(battle) == null) blow(each);
  for (const step of [windDown, arrive, perish]) each(step);
  while (up(foe).hp === 0 && nextOf(foe) >= 0) send("foe", nextOf(foe));
  for (const side of [mine, foe]) up(side).now.fresh--;
  return rounds;
}

/** A whole battle at once, both sides with their best attack, in order and without running out of PP: { won, rounds },
 *  the attacks alone. */
export function fight(mine, foes, rand16) {
  const battle = openBattle(mine, foes, true), rounds = [], attack = () => choose(battle, "foe");
  for (const { pp } of [...battle.mine.team, ...battle.foe.team]) pp.fill(Infinity);
  for (let turn = 0; turn < TURN_CAP && wonBattle(battle) == null; turn++) {
    if (mustSwitch(battle)) takeTurn(battle, { to: nextOf(battle.mine) }, rand16);
    rounds.push(...takeTurn(battle, { move: choose(battle, "mine") }, rand16, attack).filter((round) => !round.sent));
  }
  return { won: wonBattle(battle) === true, rounds };
}

/** What the game says of each `what` in the rounds; AILMENTS has the rest. */
const SAYS = {
  stage: ({ stat, steps, up }, name) => `${name} 的${STAT_NAMES[stat]}${steps ? ["", "", "大幅"][Math.abs(steps)] ?? "極大幅" : "已經無法再"}${up ? "提高" : "降低"}了！`,
  cost: (_, name) => `${name} 削減了自己的體力！`,
  item: ({ item, species, healed }) => `對 ${monLabel(species)} 使用了 ${ITEMS[item].name}！${ITEMS[item].cure ? "狀態恢復正常了！" : ITEMS[item].pp ? "招式的 PP 回復了！" : `體力回復了 ${healed} 點！`}`,
  heals: (_, name) => `${name} 的體力回復了！`,
  clear: () => "雙方的能力變化都消失了！",
  copy: (_, name) => `${name} 複製了對手的能力變化！`,
  shares: ({ hp }, name) => `${name} 和對手平分了體力，剩下 ${hp} 點！`,
  spite: ({ cause, n }, name) => `${name} 的 ${moveLabel(cause)} 少了 ${n} 點 PP！`,
  spent: ({ cause }, name) => `${name} 的 ${moveLabel(cause)} 已經沒有 PP 了！`,
  perish: () => "聽到滅亡之歌的寶可夢，三回合後都會倒下！",
  held: ({ item }, name) => `${name} 的${ITEMS[item].name}發揮了效果！`,
  restored: (_, name) => `${name} 降低的能力恢復了！`,
  refills: ({ cause }, name) => `${name} 的 ${moveLabel(cause)} 回復了 PP！`,
  takes: ({ item }, name) => `${name} 搶走了${ITEMS[item].name}！`,
  knocks: ({ item }, name) => `${name} 的${ITEMS[item].name}被打落了！`,
  swaps: ({ item }, name) => `${name} 和對手交換了道具${item ? `，得到${ITEMS[item].name}` : ""}！`,
  finds: ({ item }, name) => `${name} 找回了${ITEMS[item].name}！`,
  cured: (_, name) => `${name} 的狀態恢復正常了！`,
  bell: ({ on }) => `${on === "mine" ? "我方" : "對手"}的狀態都恢復正常了！`,
  stock: ({ n }, name) => `${name} 蓄力了 ${n} 次！`,
  types: ({ type }, name) => `${name} 變成了${TYPE_LABELS[type]}屬性！`,
  ability: ({ ability }, name) => `${name} 的特性變成了 ${ABILITY_NAMES[ability]}！`,
  trait: ({ ability }, name) => `${name} 的特性「${ABILITY_NAMES[ability]}」發動了！`,
  becomes: ({ mon }, name) => `${name} 變身成了 ${monLabel(mon.species)}！`,
  learns: ({ cause }, name) => `${name} 學會了 ${moveLabel(cause)}！`,
  center: (_, name) => `${name} 變得引人注目了！`,
  bounces: (_, name) => `${name} 把招式反彈了回去！`,
  snatches: (_, name) => `${name} 搶走了對手的招式！`,
  barred: ({ cause }, name) => `${name} 無法使出 ${moveLabel(cause)}！`,
  grudge: ({ cause }, name) => `怨念讓 ${name} 的 ${moveLabel(cause)} 沒有 PP 了！`,
  ohko: () => "一擊必殺！",
  magnitude: ({ n }) => `震級 ${n}！`,
  weather: ({ weather, phase }) => WEATHER[weather][phase],
  idle: () => "但是什麼也沒有發生！",
  drains: (_, name) => `${name} 吸取了對手的體力！`,
  again: ({ n }) => `第 ${n} 次攻擊！`,
  times: ({ n }) => `擊中了 ${n} 次！`,
  avoids: ({ cause }, name) => `${name} 躲開了 ${moveLabel(cause)}！`,
};

const CRITICAL = "擊中了要害！";
const FAILS = { failed: () => "但是失敗了！", full: (name) => `${name} 的體力是滿的！`, immune: (_, name) => `對${name} 沒有效果……`,
  guarded: (_, name) => `${name} 保護了自己！`, mist: (_, name) => `${name} 正受到白霧的保護！`, safeguard: (_, name) => `${name} 正受到神秘守護的保護！`,
  trait: (name, other, { by, owner, ability }) => `${owner === by ? name : other} 的特性「${ABILITY_NAMES[ability]}」讓招式沒有效果！` };

/**
 * `rounds` as the game shows them: beats in order, { kind, by, at, len, text, round, mine, foe }, times in ms. `mine` and
 * `foe` are who is out, { mon, hp, maxHp, was, status }, `was` the HP before this beat; null when nobody is. `out` is who was out
 * before, null at the start of the battle; `won` as wonBattle() has it; `title` the opponent's, and `moveMs(round)` how
 * long a move is shown.
 */
export function beatsOf({ rounds, won, out: before }, title, moveMs) {
  const beats = [], out = { mine: null, foe: null, ...before };
  let at = 0;
  const beat = (kind, len, text, more = {}) => {
    beats.push({ kind, at, len, text, mine: out.mine && { ...out.mine }, foe: out.foe && { ...out.foe }, ...more });
    at += len;
    for (const who of [out.mine, out.foe]) if (who) who.was = who.hp;
  };
  const nameOf = (side) => `${side === "foe" ? "對手的 " : ""}${monLabel(out[side].mon.species)}`;
  const falls = (side) => { beat("faint", 1000, `${nameOf(side)} 倒下了！`, { by: side, fallen: out[side].mon.species }); out[side] = null; };
  if (!before) beat("intro", 1700, `${title} 要求對戰！`);
  for (const round of rounds) {
    const { by, move, missed, failed, damage, effect, crit, note, fainted, hp, what, on, ailment, status } = round, other = OTHER[by];
    const extra = () => { if (note) beat("say", 900, SAYS[note.what](note), { by, round }); if (crit) beat("say", 900, CRITICAL, { by, round }); };
    if (round.sent) {
      if (out[by]) beat("back", 800, `${nameOf(by)}，回來吧！`, { by });
      out[by] = { mon: round.mon, hp, was: hp, maxHp: round.maxHp, status: round.status };
      beat("send", 1100, round.dragged ? `${nameOf(by)} 被拖進了戰鬥！` : by === "mine" ? `去吧！${nameOf(by)}！` : `${title} 派出了 ${monLabel(round.mon.species)}！`, { by });
      continue;
    }
    if (what) {
      const name = out[on] && nameOf(on);
      if (round.mon) out[on].mon = round.mon;
      if (hp != null) out[on].hp = hp;
      if (status !== undefined) out[on].status = status;
      if (AILMENTS[ailment]?.label && what !== "hurts") out[on].status = what === "ends" ? null : ailment;
      const says = SAYS[what] ?? AILMENTS[ailment][what];
      beat(damage != null ? "hit" : "say", 1100, typeof says === "string" ? `${name} ${says}` : says(round, name), { by, round });
      extra();
      if (fainted) falls(on);
      continue;
    }
    const used = `${nameOf(by)} 使出了 ${move == null ? "掙扎" : moveLabel(move)}！`;
    beat("move", missed || failed ? 700 : moveMs(round), used, { by, round });
    if (missed) { beat("miss", 900, "沒有打中！", { by }); continue; }
    if (failed) { beat("miss", 900, FAILS[failed](nameOf(by), out[other] && nameOf(other), round), { by }); continue; }
    if (damage == null) continue; // what a status move does follows
    if (effect === 0) { beat("miss", 1100, `對${nameOf(other)} 沒有效果……`, { by }); continue; }
    out[other].hp = hp;
    beat("hit", effect === 1 ? 700 : 1100, effect > 1 ? "效果絕佳！" : effect < 1 ? "效果不太好……" : used, { by, round });
    extra();
    if (fainted) falls(other);
  }
  if (won != null) beat("end", 2000, won ? `打贏了 ${title}！` : "已經沒有能戰鬥的寶可夢了……");
  return beats;
}

/** The sound effect a beat starts with, or null. */
export function beatSound({ kind, by, round, ...beat }, won) {
  if (kind === "send") return `cry_${beat[by].mon.species}`;
  if (kind === "hit") return round.effect > 1 ? "strong" : round.effect < 1 ? "weak" : "hit";
  return kind === "faint" ? `faint_${beat.fallen}` : kind === "end" && won ? "badge" : null;
}

/** A battle the World plays for a fixed time, small enough to share. `mon` is set when it isn't the agent's own. */
export function playedBattle(address, { mon, foe, until }) {
  const slim = (who) => who ? { species: who.species, shiny: !!who.shiny, level: who.level, moves: who.moves } : null;
  return { address, mon: slim(mon), foe: slim(foe), until };
}

/**
 * Every battle going on at `now`, one per agent: [{ id, mon, person, foe }]. An agent at work fights the one
 * `foeOf` gives; `played` are the World's, whose ends count here too because a hidden World stops writing.
 */
export function liveBattles(people, played, now, foeOf) {
  const agents = people.filter(({ kind }) => kind === "agent"), of = (address) => agents.find((p) => p.address === address);
  const on = (Array.isArray(played) ? played : []).filter((battle) => battle?.foe && now < battle.until);
  const strolls = new Set(on.filter(({ mon }) => !mon).map(({ address }) => address));
  return [
    ...on.map(({ address, mon, foe }) => ({ id: mon ? `you-${address}` : address, mon, person: of(address), foe })),
    ...agents.filter((p) => p.status === "working" && !p.evolving && !strolls.has(p.address))
      .map((p) => ({ id: p.address, mon: null, person: p, foe: foeOf(p) })),
  ].filter(({ mon, person, foe }) => foe && (mon || person));
}

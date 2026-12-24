// A trainer battle by Gen 3's damage rules, a turn at a time (takeTurn) or all at once (fight): the caller shows
// `rounds` and saves the result. Pure but for the battle itself; it leaves the Pokémon it is given untouched.
// Status moves work when their effect is in EFFECTS.
// shortcut: no side effects of attacks, priority, abilities, weather or held items, and multi-hit moves hit once;
// add them here when a leader's strategy has to matter.
import { STAT_LABELS, moveLabel, statsOf } from "./growth.js";
import { MOVE_STATS, TYPE_CHART } from "./editions/battle-data.js";
import { monLabel, monTypes } from "./editions/pokedex.js";
import { ITEMS } from "./roster.js";

export const TURN_CAP = 200;
const PHYSICAL = new Set(["normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel"]);
const STRUGGLE = [null, 50, 0]; // instead of a move, null
const f = Math.floor;
const OTHER = { mine: "foe", foe: "mine" };

// Stats by their place in statsOf(), then accuracy and evasion.
const ATTACK = 1, DEFENSE = 2, SPEED = 3, SP_ATTACK = 4, SP_DEFENSE = 5, ACCURACY = 6, EVASION = 7;
const STAT_NAMES = [...STAT_LABELS, "命中率", "閃避率"], TOP = 6; // stages go from -6 to 6
const HIT_RATE = [33, 36, 43, 50, 60, 75, 100, 133, 166, 200, 233, 266, 300]; // in %, by accuracy less evasion

const onSelf = (...stages) => ({ self: true, stages }), onFoe = (...stages) => ({ stages });
/**
 * What each status move does, by its effect in MOVE_STATS; one that isn't here can't be used. `self`: to its user, not
 * the target. `stages`: [stat, steps] each. `cost`: half its HP. `clear`: ends all stat changes. `copy`: takes over the
 * target's. `not`: the type it isn't for. `status`: a key of AILMENTS. `confuse`: confusion, which goes beside one.
 * `heal`: half its HP. `rest`: all of it, asleep.
 */
export const EFFECTS = {
  attack_up: onSelf([ATTACK, 1]), attack_up_2: onSelf([ATTACK, 2]), defense_up: onSelf([DEFENSE, 1]), defense_up_2: onSelf([DEFENSE, 2]),
  defense_curl: onSelf([DEFENSE, 1]), speed_up_2: onSelf([SPEED, 2]), special_attack_up: onSelf([SP_ATTACK, 1]), special_attack_up_2: onSelf([SP_ATTACK, 2]),
  special_defense_up_2: onSelf([SP_DEFENSE, 2]), evasion_up: onSelf([EVASION, 1]), minimize: onSelf([EVASION, 1]),
  cosmic_power: onSelf([DEFENSE, 1], [SP_DEFENSE, 1]), bulk_up: onSelf([ATTACK, 1], [DEFENSE, 1]), calm_mind: onSelf([SP_ATTACK, 1], [SP_DEFENSE, 1]),
  dragon_dance: onSelf([ATTACK, 1], [SPEED, 1]), curse: { ...onSelf([SPEED, -1], [ATTACK, 1], [DEFENSE, 1]), not: "ghost" },
  belly_drum: { ...onSelf([ATTACK, 2 * TOP]), cost: true },
  attack_down: onFoe([ATTACK, -1]), attack_down_2: onFoe([ATTACK, -2]), defense_down: onFoe([DEFENSE, -1]), defense_down_2: onFoe([DEFENSE, -2]),
  speed_down: onFoe([SPEED, -1]), speed_down_2: onFoe([SPEED, -2]), special_defense_down_2: onFoe([SP_DEFENSE, -2]),
  accuracy_down: onFoe([ACCURACY, -1]), evasion_down: onFoe([EVASION, -1]), tickle: onFoe([ATTACK, -1], [DEFENSE, -1]),
  haze: { self: true, clear: true }, psych_up: { self: true, copy: true },
  sleep: { status: "sleep" }, paralyze: { status: "paralysis" }, poison: { status: "poison" }, toxic: { status: "toxic" }, will_o_wisp: { status: "burn" },
  confuse: { confuse: true }, teeter_dance: { confuse: true }, swagger: { ...onFoe([ATTACK, 2]), confuse: true }, flatter: { ...onFoe([SP_ATTACK, 1]), confuse: true },
  restore_hp: { self: true, heal: true }, softboiled: { self: true, heal: true }, morning_sun: { self: true, heal: true },
  synthesis: { self: true, heal: true }, moonlight: { self: true, heal: true }, rest: { self: true, heal: true, rest: true },
};
/** The status conditions: `label` for the HP box, one at a time, and what the game says when one starts, stops its
 *  Pokémon from acting, goes on, hurts and ends. Confusion has no label and comes on top. */
export const AILMENTS = {
  sleep: { label: "睡眠", starts: "睡著了！", stops: "正在呼呼大睡！", ends: "醒過來了！" },
  paralysis: { label: "麻痺", starts: "麻痺了，很難使出招式！", stops: "身體麻痺，無法行動！" },
  poison: { label: "中毒", starts: "中毒了！", hurts: "受到了毒的傷害！", spares: ["poison", "steel"] },
  toxic: { label: "劇毒", starts: "中了劇毒！", hurts: "受到了毒的傷害！", spares: ["poison", "steel"] },
  burn: { label: "灼傷", starts: "灼傷了！", hurts: "受到了灼傷的傷害！", spares: ["fire"] },
  confusion: { starts: "混亂了！", lingers: "正在混亂中！", hurts: "在混亂中攻擊了自己！", ends: "從混亂中恢復了！" },
};
/** Whether `species` can use `move` in these battles. */
export function supports(species, move) {
  const [, power, , , effect] = MOVE_STATS[move] ?? [], trick = EFFECTS[effect];
  return power > 0 || (!!trick && !monTypes(species).includes(trick.not));
}

const inStages = (n) => Math.max(-TOP, Math.min(TOP, n));
/** How many stages `stat` really moves by. */
const bend = ({ stages }, stat, steps) => inStages(stages[stat] + steps) - stages[stat];
/** A stat with its stage counted. */
const statOf = ({ stats, stages }, stat) => f(stats[stat] * (10 + 5 * Math.max(0, stages[stat])) / (10 - 5 * Math.min(0, stages[stat])));
const speedOf = (who) => f(statOf(who, SPEED) / (who.status?.kind === "paralysis" ? 4 : 1));
/** One `n`th of all its HP. */
const part = ({ stats }, n) => Math.max(1, f(stats[0] / n));

/** Why `trick`, a move of `type`, changes nothing now: "immune", "full" or "failed", or "idle" when it goes ahead all
 *  the same; null when it does something. */
function stops({ self, stages = [], status, confuse, heal, cost, clear, copy }, type, user, target) {
  const who = self ? user : target;
  // Only paralysis asks the type chart, as in the games: Thunder Wave does nothing to Ground.
  if (status) return AILMENTS[status].spares?.some((other) => who.types.includes(other)) || (status === "paralysis" && !effectOn(type, who)) ? "immune" : who.status ? "failed" : null;
  if (heal) return who.hp < who.stats[0] ? null : "full";
  if (confuse && !who.confused) return null;
  if (cost) return who.hp > part(who, 2) && who.stages[ATTACK] < TOP ? null : "failed";
  const changes = clear ? [user, target].some((one) => one.stages.some(Boolean)) : copy ? target.stages.some((n, stat) => n !== user.stages[stat])
    : stages.some(([stat, steps]) => bend(who, stat, steps));
  return changes ? null : confuse ? "failed" : "idle";
}

const effectOn = (type, target) => target.types.reduce((by, other) => by * (TYPE_CHART[type]?.[other] ?? 1), 1);

function damageOf(user, target, type, power, roll) {
  const physical = !type || PHYSICAL.has(type), attack = statOf(user, physical ? ATTACK : SP_ATTACK), defense = statOf(target, physical ? DEFENSE : SP_DEFENSE);
  const base = f(f(f(f(2 * user.mon.level / 5 + 2) * power * attack / defense) / 50) / (physical && user.status?.kind === "burn" ? 2 : 1)) + 2;
  const effect = effectOn(type, target);
  return effect && Math.max(1, f(f(f(base * (user.types.includes(type) ? 1.5 : 1)) * effect) * roll / 100));
}

/** The move that does the most on average, or null, Struggle, when nothing it can still use does damage. */
function choose(user, target) {
  let best = null, most = 0;
  for (const [i, move] of user.mon.moves.entries()) {
    const [type, power, accuracy] = MOVE_STATS[move] ?? [];
    const mean = power && user.pp[i] > 0 ? damageOf(user, target, type, power, 100) * (accuracy || 100) : 0;
    if (mean > most) { best = move; most = mean; }
  }
  return best;
}

/** The foe's move against you: its best, or, when that can't make yours faint now, half the time a status move that
 *  would do something and that it hasn't used. */
function foeMove({ mine, foe }, rand16) {
  const user = up(foe), target = up(mine), best = choose(user, target), [bestType, bestPower] = MOVE_STATS[best] ?? STRUGGLE;
  if (damageOf(user, target, bestType, bestPower, 100) >= target.hp) return best;
  const tricks = user.mon.moves.filter((move, i) => {
    const [type, power, , pp, effect] = MOVE_STATS[move];
    // A foe only leaves the field when it faints, so one with all its PP is one it hasn't used.
    return !power && user.pp[i] === pp && supports(user.mon.species, move) && !stops(EFFECTS[effect], type, user, target);
  });
  return tricks.length && rand16() & 1 ? tricks[rand16() % tricks.length] : best;
}

// ---- a battle, turn by turn ----------------------------------------------------------------------

const up = ({ team, out }) => team[out];
const nextOf = ({ team }) => team.findIndex(({ hp }) => hp > 0);
const unbent = () => ({ stages: Array(8).fill(0), confused: 0 }); // gone once it leaves the field
const lookOf = ({ mon, hp, stats, status }) => ({ mon, hp, maxHp: stats[0], status: status?.kind ?? null });
const sent = (by, who) => ({ sent: true, by, ...lookOf(who) });

/** A battle at its start: `mine` and `foe` are { team: [{ mon, slot, stats, types, hp, pp, status, stages, confused }],
 *  out }, `out` who fights, `slot` its place in the list given, `pp` in the order of its moves, `status` { kind: a key of
 *  AILMENTS, turns: left asleep or gone by badly poisoned } or null, `stages` from -6 to 6 by stat, `confused` the turns
 *  left. Eggs stay out. */
export function openBattle(mine, foes) {
  const side = (list) => ({ out: 0, team: list.flatMap((mon, slot) => {
    if (mon.egg) return [];
    const stats = statsOf(mon);
    return [{ mon, slot, stats, types: monTypes(mon.species), hp: stats[0], pp: mon.moves.map(fullPp), status: null, ...unbent() }];
  }) });
  return { mine: side(mine), foe: side(foes) };
}

/** true once you won, false once you lost, null while it goes on. */
export const wonBattle = ({ mine, foe }) => nextOf(mine) < 0 ? false : nextOf(foe) < 0 ? true : null;

/** What yours can use now: the moves these battles know that have PP left, or only null, Struggle, when there is none. */
export function movesOf({ mine }) {
  const { mon, pp } = up(mine), usable = mon.moves.filter((move, i) => pp[i] > 0 && supports(mon.species, move));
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

/** The first two sent out, as rounds. */
export const opening = ({ mine, foe }) => [sent("foe", up(foe)), sent("mine", up(mine))];

/**
 * One turn, which changes `battle`: yours uses `move` (null for Struggle), or `to`, a place in your team, comes in, which
 * takes your turn unless the last one fainted, or you use `item` on `to`, one it helps. The foe does as `foesTurn` says, and its next one comes in when one faints.
 * Returns the rounds, in order: { by: "mine" | "foe", species, slot, move, damage, effect, missed, target, targetSlot,
 * hp, maxHp, fainted } for an attack, hp the target's after the hit; { by, species, slot, move, missed, failed } for a
 * status move; { sent: true, by, mon, hp, maxHp, status } for one that comes in; and { what, on, … }, a key of SAYS or of
 * an ailment and whom it happens to, for everything else, `hp` what it has then. `by`, `slot` and `fainted` are there
 * whatever makes one faint: who was out against it.
 */
export function takeTurn(battle, { move = null, to = null, item = null }, rand16, foesTurn = foeMove) {
  const { mine, foe } = battle, rounds = [];
  const send = (by, at) => {
    const last = up(battle[by]);
    Object.assign(last, unbent());
    if (last.status?.kind === "toxic") last.status.turns = 0; // starts over
    battle[by].out = at;
    rounds.push(sent(by, up(battle[by])));
  };
  const tell = (what, on, more) => rounds.push({ what, on, ...more });
  const lose = (who, damage) => { who.hp -= damage; if (!who.hp) who.status = null; };
  const hurt = (on, ailment, much) => {
    const by = OTHER[on], who = up(battle[on]), damage = Math.min(who.hp, much);
    lose(who, damage);
    tell("hurts", on, { ailment, by, slot: up(battle[by]).slot, damage, target: who.mon.species, targetSlot: who.slot, hp: who.hp, maxHp: who.stats[0], fainted: who.hp === 0 });
  };
  /** Whether it gets to act: sleep, then confusion, then paralysis may stop it. */
  const ready = (by) => {
    const user = up(battle[by]);
    if (user.status?.kind === "sleep") {
      if (--user.status.turns) { tell("stops", by, { ailment: "sleep" }); return false; }
      user.status = null;
      tell("ends", by, { ailment: "sleep" });
    }
    if (user.confused) {
      tell(--user.confused ? "lingers" : "ends", by, { ailment: "confusion" });
      if (user.confused && !(rand16() & 1)) { hurt(by, "confusion", damageOf(user, user, null, 40, 85 + rand16() % 16)); return false; }
    }
    if (user.status?.kind !== "paralysis" || rand16() % 4) return true;
    tell("stops", by, { ailment: "paralysis" });
    return false;
  };
  /** What poison and burns do at the end of a turn. */
  const suffer = (on) => {
    const who = up(battle[on]), { status } = who;
    if (status?.kind === "toxic") hurt(on, "toxic", part(who, 16) * (status.turns = Math.min(15, status.turns + 1)));
    else if (status?.kind === "poison" || status?.kind === "burn") hurt(on, status.kind, part(who, 8));
  };
  const act = (by, move) => {
    if (!ready(by)) return;
    const user = up(battle[by]), other = OTHER[by], target = up(battle[other]), used = { by, species: user.mon.species, slot: user.slot, move };
    const [type, power, accuracy, , effect] = MOVE_STATS[move] ?? STRUGGLE;
    const misses = () => accuracy > 0 && rand16() % 100 >= f(accuracy * HIT_RATE[inStages(user.stages[ACCURACY] - target.stages[EVASION]) + TOP] / 100);
    if (move != null) user.pp[user.mon.moves.indexOf(move)]--;
    if (!power) return trick(EFFECTS[effect], type, used, misses);
    const missed = misses(), damage = missed ? 0 : Math.min(target.hp, damageOf(user, target, type, power, 85 + rand16() % 16));
    lose(target, damage);
    rounds.push({ ...used, damage, effect: effectOn(type, target), missed,
      target: target.mon.species, targetSlot: target.slot, hp: target.hp, maxHp: target.stats[0], fainted: target.hp === 0 });
  };
  const trick = (does, type, used, misses) => {
    const user = up(battle[used.by]), target = up(battle[OTHER[used.by]]), on = does.self ? used.by : OTHER[used.by], who = up(battle[on]);
    const why = stops(does, type, user, target), failed = why === "idle" ? null : why, missed = !failed && !does.self && misses();
    rounds.push({ ...used, missed, failed });
    if (failed || missed) return;
    const ail = (ailment) => tell("starts", on, { ailment });
    if (does.status) { who.status = { kind: does.status, turns: does.status === "sleep" ? 2 + rand16() % 4 : 0 }; ail(does.status); }
    if (does.rest) { who.status = { kind: "sleep", turns: 3 }; ail("sleep"); }
    if (does.heal) { who.hp = does.rest ? who.stats[0] : Math.min(who.stats[0], who.hp + part(who, 2)); tell("heals", on, { hp: who.hp }); }
    if (does.cost) { who.hp -= part(who, 2); tell("cost", on, { hp: who.hp }); }
    for (const [stat, by] of does.stages ?? []) {
      const steps = bend(who, stat, by);
      who.stages[stat] += steps;
      tell("stage", on, { stat, steps, up: by > 0 });
    }
    if (does.confuse && !who.confused) { who.confused = 2 + rand16() % 4; ail("confusion"); }
    if (does.clear) { user.stages.fill(0); target.stages.fill(0); tell("clear", on); }
    if (does.copy) { user.stages = [...target.stages]; tell("copy", on); }
  };
  const theirs = () => act("foe", foesTurn(battle, rand16));
  const treat = () => {
    const who = mine.team[to], { heal, cure, revive, pp } = ITEMS[item], before = who.hp;
    if (heal || revive) who.hp = Math.min(who.stats[0], who.hp + (heal ?? part(who, 2)));
    if (cure) { who.status = null; who.confused = 0; }
    if (pp) who.pp = who.pp.map((left, i) => Math.min(fullPp(who.mon.moves[i]), left + pp));
    tell("item", "mine", { item, species: who.mon.species, healed: who.hp - before, ...(to === mine.out ? { hp: who.hp, status: who.status?.kind ?? null } : {}) });
  };
  const ours = () => act("mine", move);
  let order = ["mine", "foe"];
  if (item != null) {
    treat();
    theirs();
  } else if (to != null) {
    const free = mustSwitch(battle);
    send("mine", to);
    if (free) return rounds;
    theirs();
  } else {
    const lead = speedOf(up(mine)) - speedOf(up(foe));
    if ((lead || (rand16() & 1) - 0.5) < 0) order = ["foe", "mine"];
    for (const by of order) if (up(mine).hp && up(foe).hp) (by === "mine" ? ours : theirs)();
  }
  // Both may faint here; whoever loses the last one first has lost.
  for (const on of order) if (wonBattle(battle) == null) suffer(on);
  if (up(foe).hp === 0 && nextOf(foe) >= 0) send("foe", nextOf(foe));
  return rounds;
}

/** A whole battle at once, both sides with their best attack, in order and without running out of PP: { won, rounds },
 *  the attacks alone. */
export function fight(mine, foes, rand16) {
  const battle = openBattle(mine, foes), rounds = [], attack = () => choose(up(battle.foe), up(battle.mine));
  for (const { pp } of [...battle.mine.team, ...battle.foe.team]) pp.fill(Infinity);
  for (let turn = 0; turn < TURN_CAP && wonBattle(battle) == null; turn++) {
    if (mustSwitch(battle)) takeTurn(battle, { to: nextOf(battle.mine) }, rand16);
    rounds.push(...takeTurn(battle, { move: choose(up(battle.mine), up(battle.foe)) }, rand16, attack).filter((round) => !round.sent));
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
};

const FAILS = { failed: () => "但是失敗了！", full: (name) => `${name} 的體力是滿的！`, immune: (_, name) => `對${name} 沒有效果……` };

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
    const { by, move, missed, failed, effect, fainted, hp, what, on, ailment, status } = round, other = OTHER[by];
    if (round.sent) {
      if (out[by]) beat("back", 800, `${nameOf(by)}，回來吧！`, { by });
      out[by] = { mon: round.mon, hp, was: hp, maxHp: round.maxHp, status: round.status };
      beat("send", 1100, by === "mine" ? `去吧！${nameOf(by)}！` : `${title} 派出了 ${monLabel(round.mon.species)}！`, { by });
      continue;
    }
    if (what) {
      if (hp != null) out[on].hp = hp;
      if (status !== undefined) out[on].status = status;
      if (AILMENTS[ailment]?.label && what !== "hurts") out[on].status = what === "ends" ? null : ailment;
      beat(what === "hurts" ? "hit" : "say", 1100, SAYS[what]?.(round, nameOf(on)) ?? `${nameOf(on)} ${AILMENTS[ailment][what]}`, { by, round });
      if (fainted) falls(on);
      continue;
    }
    const used = `${nameOf(by)} 使出了 ${move == null ? "掙扎" : moveLabel(move)}！`;
    beat("move", missed || failed ? 700 : moveMs(round), used, { by, round });
    if (missed) { beat("miss", 900, "沒有打中！", { by }); continue; }
    if (failed) { beat("miss", 900, FAILS[failed](nameOf(by), out[other] && nameOf(other)), { by }); continue; }
    if (round.damage == null) continue; // what a status move does follows
    if (effect === 0) { beat("miss", 1100, `對${nameOf(other)} 沒有效果……`, { by }); continue; }
    out[other].hp = hp;
    beat("hit", effect === 1 ? 700 : 1100, effect > 1 ? "效果絕佳！" : effect < 1 ? "效果不太好……" : used, { by, round });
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

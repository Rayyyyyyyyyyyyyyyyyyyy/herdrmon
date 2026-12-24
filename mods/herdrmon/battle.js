// A trainer battle by Gen 3's damage rules, a turn at a time (takeTurn) or all at once (fight): the caller shows
// `rounds` and saves the result. Pure but for the battle itself; it leaves the Pokémon it is given untouched.
// shortcut: no stat changes, status, abilities, weather or held items, and multi-hit moves hit once; add
// them here when a leader's strategy has to matter.
import { moveLabel, statsOf } from "./growth.js";
import { MOVE_STATS, TYPE_CHART } from "./editions/battle-data.js";
import { monLabel, monTypes } from "./editions/pokedex.js";

export const TURN_CAP = 200;
const PHYSICAL = new Set(["normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel"]);
const STRUGGLE = [null, 50, 0]; // instead of a move, null
const f = Math.floor;

const effectOn = (type, target) => target.types.reduce((by, other) => by * (TYPE_CHART[type]?.[other] ?? 1), 1);

function damageOf(user, target, type, power, roll) {
  const physical = !type || PHYSICAL.has(type), attack = user.stats[physical ? 1 : 4], defense = target.stats[physical ? 2 : 5];
  const base = f(f(f(2 * user.mon.level / 5 + 2) * power * attack / defense) / 50) + 2;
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

// ---- a battle, turn by turn ----------------------------------------------------------------------

const up = ({ team, out }) => team[out];
const nextOf = ({ team }) => team.findIndex(({ hp }) => hp > 0);
const sent = (by, { mon, hp, stats }) => ({ sent: true, by, mon, hp, maxHp: stats[0] });

/** A battle at its start: `mine` and `foe` are { team: [{ mon, slot, stats, types, hp, pp }], out }, `out` who fights,
 *  `slot` its place in the list given, `pp` in the order of its moves. Eggs stay out. */
export function openBattle(mine, foes) {
  const side = (list) => ({ out: 0, team: list.flatMap((mon, slot) => {
    if (mon.egg) return [];
    const stats = statsOf(mon);
    return [{ mon, slot, stats, types: monTypes(mon.species), hp: stats[0], pp: mon.moves.map((move) => MOVE_STATS[move]?.[3] ?? 0) }];
  }) });
  return { mine: side(mine), foe: side(foes) };
}

/** true once you won, false once you lost, null while it goes on. */
export const wonBattle = ({ mine, foe }) => nextOf(mine) < 0 ? false : nextOf(foe) < 0 ? true : null;

/** What yours can use now: the moves that do damage and have PP left, or only null, Struggle, when there is none. */
export function movesOf({ mine }) {
  const { mon, pp } = up(mine), usable = mon.moves.filter((move, i) => pp[i] > 0 && MOVE_STATS[move]?.[1]);
  return usable.length ? usable : [null];
}

/** Whether yours has fainted, so the next thing to do is to send another. */
export const mustSwitch = ({ mine }) => up(mine).hp === 0;

/** Who is out, as beatsOf() takes it. */
export function onField(battle) {
  const shown = ({ mon, hp, stats }) => hp ? { mon, hp, was: hp, maxHp: stats[0] } : null;
  return { mine: shown(up(battle.mine)), foe: shown(up(battle.foe)) };
}

/** The first two sent out, as rounds. */
export const opening = ({ mine, foe }) => [sent("foe", up(foe)), sent("mine", up(mine))];

/**
 * One turn, which changes `battle`: yours uses `move` (null for Struggle), or `to`, a place in your team, comes in, which
 * takes your turn unless the last one fainted. The foe uses its best move, and its next one comes in when one faints.
 * Returns the rounds, one per attack: { by: "mine" | "foe", species, slot, move, damage, effect, missed, target, targetSlot,
 * hp, maxHp, fainted }, hp the target's after the hit; and { sent: true, by, mon, hp, maxHp } for one that comes in.
 */
export function takeTurn(battle, { move = null, to = null }, rand16) {
  const { mine, foe } = battle, rounds = [];
  const send = (by, at) => { battle[by].out = at; rounds.push(sent(by, up(battle[by]))); };
  const attack = (by, move) => {
    const user = up(battle[by]), other = by === "mine" ? "foe" : "mine", target = up(battle[other]);
    const [type, power, accuracy] = MOVE_STATS[move] ?? STRUGGLE;
    if (move != null) user.pp[user.mon.moves.indexOf(move)]--;
    const missed = accuracy > 0 && rand16() % 100 >= accuracy;
    const damage = missed ? 0 : Math.min(target.hp, damageOf(user, target, type, power, 85 + rand16() % 16));
    target.hp -= damage;
    rounds.push({ by, species: user.mon.species, slot: user.slot, move, damage, effect: effectOn(type, target), missed,
      target: target.mon.species, targetSlot: target.slot, hp: target.hp, maxHp: target.stats[0], fainted: target.hp === 0 });
    return target.hp > 0;
  };
  const theirs = () => attack("foe", choose(up(foe), up(mine)));
  if (to != null) {
    const free = mustSwitch(battle);
    send("mine", to);
    if (!free) theirs();
    return rounds;
  }
  const ours = () => attack("mine", move);
  const lead = up(mine).stats[3] - up(foe).stats[3], first = (lead || (rand16() & 1) - 0.5) > 0;
  const [quick, slow] = first ? [ours, theirs] : [theirs, ours];
  if (quick()) slow();
  if (up(foe).hp === 0 && nextOf(foe) >= 0) send("foe", nextOf(foe));
  return rounds;
}

/** A whole battle at once, both sides with their best move, in order and without running out of PP: { won, rounds },
 *  the attacks alone. */
export function fight(mine, foes, rand16) {
  const battle = openBattle(mine, foes), rounds = [];
  for (const { pp } of [...battle.mine.team, ...battle.foe.team]) pp.fill(Infinity);
  for (let turn = 0; turn < TURN_CAP && wonBattle(battle) == null; turn++) {
    if (mustSwitch(battle)) takeTurn(battle, { to: nextOf(battle.mine) }, rand16);
    rounds.push(...takeTurn(battle, { move: choose(up(battle.mine), up(battle.foe)) }, rand16).filter((round) => !round.sent));
  }
  return { won: wonBattle(battle) === true, rounds };
}

/**
 * `rounds` as the game shows them: beats in order, { kind, by, at, len, text, round, mine, foe }, times in ms. `mine` and
 * `foe` are who is out, { mon, hp, maxHp, was }, `was` the HP before this beat; null when nobody is. `out` is who was out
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
  if (!before) beat("intro", 1700, `${title} 要求對戰！`);
  for (const round of rounds) {
    const { by, move, missed, effect, fainted, hp } = round, other = by === "mine" ? "foe" : "mine";
    if (round.sent) {
      if (out[by]) beat("back", 800, `${nameOf(by)}，回來吧！`, { by });
      out[by] = { mon: round.mon, hp, was: hp, maxHp: round.maxHp };
      beat("send", 1100, by === "mine" ? `去吧！${nameOf(by)}！` : `${title} 派出了 ${monLabel(round.mon.species)}！`, { by });
      continue;
    }
    const used = `${nameOf(by)} 使出了 ${move == null ? "掙扎" : moveLabel(move)}！`;
    beat("move", missed ? 700 : moveMs(round), used, { by, round });
    if (missed) { beat("miss", 900, "沒有打中！", { by }); continue; }
    if (effect === 0) { beat("miss", 1100, `對${nameOf(other)} 沒有效果……`, { by }); continue; }
    out[other].hp = hp;
    beat("hit", effect === 1 ? 700 : 1100, effect > 1 ? "效果絕佳！" : effect < 1 ? "效果不太好……" : used, { by, round });
    if (!fainted) continue;
    beat("faint", 1000, `${nameOf(other)} 倒下了！`, { by: other, fallen: out[other].mon.species });
    out[other] = null;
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

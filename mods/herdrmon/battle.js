// A trainer battle by Gen 3's damage rules, worked out at once: the caller saves the result and
// replays `rounds`. Pure, and it leaves the Pokémon it is given untouched.
// shortcut: no stat changes, status, abilities, weather or held items, and multi-hit moves hit once; add
// them here when a leader's strategy has to matter.
import { moveLabel, statsOf } from "./growth.js";
import { MOVE_STATS, TYPE_CHART } from "./editions/battle-data.js";
import { monLabel, monTypes } from "./editions/pokedex.js";

export const TURN_CAP = 200;
const PHYSICAL = new Set(["normal", "fighting", "flying", "poison", "ground", "rock", "bug", "ghost", "steel"]);
const STRUGGLE = { move: null, type: null, power: 50, accuracy: 0 }; // when nothing it knows does damage
const f = Math.floor;

const effectOn = (type, target) => target.types.reduce((by, other) => by * (TYPE_CHART[type]?.[other] ?? 1), 1);

function damageOf(user, target, { type, power }, roll) {
  const physical = !type || PHYSICAL.has(type), attack = user.stats[physical ? 1 : 4], defense = target.stats[physical ? 2 : 5];
  const base = f(f(f(2 * user.mon.level / 5 + 2) * power * attack / defense) / 50) + 2;
  const effect = effectOn(type, target);
  return effect && Math.max(1, f(f(f(base * (user.types.includes(type) ? 1.5 : 1)) * effect) * roll / 100));
}

/** The move that does the most on average. */
function choose(user, target) {
  let best = STRUGGLE, most = 0;
  for (const move of user.mon.moves) {
    const [type, power, accuracy] = MOVE_STATS[move] ?? [];
    const mean = power ? damageOf(user, target, { type, power }, 100) * (accuracy || 100) : 0;
    if (mean > most) { best = { move, type, power, accuracy }; most = mean; }
  }
  return best;
}

/**
 * `mine` against `foes`, each in order, the next one in when one faints; eggs stay out. Returns
 * { won, rounds }, one entry per attack: { by: "mine" | "foe", species, slot, move, damage, effect, missed,
 * target, targetSlot, hp, maxHp, fainted }. `move` is null for Struggle; slots index the lists given; hp is
 * the target's after the hit.
 */
export function fight(mine, foes, rand16) {
  const side = (by, list) => ({ by, left: list.flatMap((mon, slot) => {
    if (mon.egg) return [];
    const stats = statsOf(mon);
    return [{ mon, slot, stats, types: monTypes(mon.species), hp: stats[0] }];
  }) });
  const a = side("mine", mine), b = side("foe", foes), rounds = [];
  const attack = (from, to) => {
    const user = from.left[0], target = to.left[0], { move, type, power, accuracy } = choose(user, target);
    const missed = accuracy > 0 && rand16() % 100 >= accuracy;
    const damage = missed ? 0 : Math.min(target.hp, damageOf(user, target, { type, power }, 85 + rand16() % 16));
    target.hp -= damage;
    rounds.push({ by: from.by, species: user.mon.species, slot: user.slot, move, damage, effect: effectOn(type, target), missed,
      target: target.mon.species, targetSlot: target.slot, hp: target.hp, maxHp: target.stats[0], fainted: target.hp === 0 });
    if (target.hp === 0) to.left.shift();
    return target.hp > 0;
  };
  for (let turn = 0; turn < TURN_CAP && a.left.length && b.left.length; turn++) {
    const lead = a.left[0].stats[3] - b.left[0].stats[3], first = (lead || (rand16() & 1) - 0.5) > 0;
    const [quick, slow] = first ? [a, b] : [b, a];
    if (attack(quick, slow)) attack(slow, quick);
  }
  return { won: a.left.length > 0 && !b.left.length, rounds };
}

/**
 * A battle as the game shows it: beats in order, { kind, by, at, len, text, round, mine, foe }, times in ms. `mine` and `foe`
 * are who is out, { mon, hp, maxHp, was }, `was` the HP before this beat; null when nobody is. `title` is the
 * opponent's, and `moveMs(round)` how long a move is shown.
 */
export function beatsOf({ won, rounds, mine, foes }, title, moveMs) {
  const beats = [], out = { mine: null, foe: null }, lists = { mine, foe: foes };
  let at = 0;
  const beat = (kind, len, text, more = {}) => {
    beats.push({ kind, at, len, text, mine: out.mine && { ...out.mine }, foe: out.foe && { ...out.foe }, ...more });
    at += len;
    for (const who of [out.mine, out.foe]) if (who) who.was = who.hp;
  };
  const send = (by, slot) => {
    const mon = lists[by][slot], [maxHp] = statsOf(mon);
    out[by] = { mon, hp: maxHp, was: maxHp, maxHp };
    beat("send", 1100, by === "mine" ? `去吧！${monLabel(mon.species)}！` : `${title} 派出了 ${monLabel(mon.species)}！`, { by });
  };
  beat("intro", 1700, `${title} 要求對戰！`);
  const on = {};
  for (const round of rounds) {
    const { by, slot, targetSlot, move, missed, effect, fainted, hp } = round, other = by === "mine" ? "foe" : "mine";
    const facing = { [by]: slot, [other]: targetSlot }, nameOf = (side) => `${side === "foe" ? "對手的 " : ""}${monLabel(out[side].mon.species)}`;
    for (const side of ["foe", "mine"]) if (on[side] !== facing[side]) { on[side] = facing[side]; send(side, facing[side]); }
    const used = `${nameOf(by)} 使出了 ${move == null ? "掙扎" : moveLabel(move)}！`;
    beat("move", missed ? 700 : moveMs(round), used, { by, round });
    if (missed) { beat("miss", 900, "沒有打中！", { by }); continue; }
    out[other].hp = hp;
    beat("hit", effect === 1 ? 700 : 1100, effect > 1 ? "效果絕佳！" : effect < 1 ? "效果不太好……" : used, { by, round });
    if (!fainted) continue;
    beat("faint", 1000, `${nameOf(other)} 倒下了！`, { by: other, fallen: out[other].mon.species });
    out[other] = null;
  }
  beat("end", 2000, won ? `打贏了 ${title}！` : "已經沒有能戰鬥的寶可夢了……");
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

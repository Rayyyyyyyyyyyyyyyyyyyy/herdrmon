// Battles against trainers: the eight Gym Leaders, the Elite Four and the Champion, one after another, those of the
// story, and whoever stands on the road.
// Pure edits of the roster, like roster.js; battle.js works out the fight.
import { fight, openBattle } from "./battle.js";
import { MAX_LEVEL, battleExp, evolutionOf, makeMon, wildForm } from "./growth.js";
import emerald from "./editions/emerald.js";
import { monLabel } from "./editions/pokedex.js";
import { LEADERS, ROAD_WILD, STORY_PARTIES } from "./editions/battle-data.js";
import { BADGES, edit, gain, hasRoster, itemName, itemsText, midTask, randomItem, reward, say } from "./roster.js";
import { dayOf, inSafari, landPool } from "./scenes.js";
import { hash, pick } from "./shiny.js";
import { STORY, nextStory } from "./story.js";

const place = (name, town, items) => ({ name, town, items });
const townOf = (leader) => emerald.towns.find((town) => town.leader === leader).name;
const cityOf = (city) => emerald.locations.find(({ key }) => key === city).name;
const HALL = cityOf("ever_grande");
const PLACES = {
  roxanne: place("杜娟", townOf("roxanne"), { rare_candy: 1, protein: 1 }),
  brawly: place("藤樹", townOf("brawly"), { rare_candy: 1, macho_brace: 1 }),
  wattson: place("鐵旋", townOf("wattson"), { rare_candy: 2, thunder_stone: 1 }),
  flannery: place("亞莎", townOf("flannery"), { rare_candy: 2, fire_stone: 1 }),
  norman: place("千里", townOf("norman"), { rare_candy: 2, exp_share: 1 }),
  winona: place("娜琪", townOf("winona"), { rare_candy: 3, carbos: 2 }),
  tate_and_liza: place("小楓與小南", cityOf("mossdeep"), { rare_candy: 3, moon_stone: 1, sun_stone: 1 }),
  juan: place("亞當", cityOf("sootopolis"), { master_ball: 1, water_stone: 1 }),
  sidney: place("花月", HALL, { rare_candy: 3, link_cable: 1 }),
  phoebe: place("芙蓉", HALL, { rare_candy: 3, link_cable: 1 }),
  glacia: place("波妮", HALL, { rare_candy: 3, link_cable: 1 }),
  drake: place("源治", HALL, { rare_candy: 3, dragon_scale: 1 }),
  wallace: place("米可利", HALL, { master_ball: 1, rare_candy: 5, lucky_egg: 1, gold_bottle_cap: 1 }),
};
const forFight = ({ species, level, iv, moves, item = null }) => ({ species, level, moves, item, pid: 0, ivs: Array(6).fill(iv), evs: Array(6).fill(0) });
/** Everyone in order: { key, name, town, items, party: mons for battle.js }. */
export const LEAGUE = Object.freeze(LEADERS.map(({ key, party }) => ({ key, ...PLACES[key], party: party.map(forFight) })));
/** Whom you battle in the story: { key: the event's id, name, title, look, party }. */
export const STORY_FOES = Object.freeze(STORY_PARTIES.map(({ key, party }) => {
  const { name, look, battle } = STORY.find(({ id }) => id === key);
  return { key, name, title: battle.title, look, party: party.map(forFight) };
}));
const storyFoe = (key) => STORY_FOES.find((foe) => foe.key === key);
const opponent = (key) => storyFoe(key) ?? LEAGUE.find((leader) => leader.key === key);

/** Who to challenge next; undefined once the Champion is beaten. */
export const nextLeader = (roster) => LEAGUE.find(({ key }) => !roster.gym.badges[key]);
/** The Elite Four and the Champion, once beaten, battle again as often as you like. */
export const isRematch = (roster, key) => !!roster.gym.badges[key] && LEAGUE.findIndex((leader) => leader.key === key) >= BADGES;
/** Why `key` can't be challenged now: "won", "locked" or "rest"; null when you can. */
export const leaderBlock = (roster, key) => storyFoe(key) ? (roster.storyWon === key ? "won" : nextStory(roster)?.id === key ? null : "locked")
  : isRematch(roster, key) ? null : roster.gym.badges[key] ? "won" : nextLeader(roster)?.key !== key ? "locked" : roster.gym.rest ? "rest" : null;

/** Half as much again as a wild battle, for each foe to the one that beat it, shared as always. */
function trainerExp(r, mine, foes, rounds, env, ctx) {
  for (const { slot, target, targetSlot } of rounds.filter(({ by, fainted }) => by === "mine" && fainted)) {
    const mon = r.mons[mine[slot].id]; // gone when released while the battle was on
    if (mon) reward(r, mon, target, Math.floor(battleExp(target, foes[targetSlot].level) * 1.5), env, ctx);
  }
}

/** The battle against a leader or one of the story, with the whole party, to play turn by turn; null when refused. */
export function startChallenge(roster, key) {
  const mine = roster.team.map((id) => roster.mons[id]);
  return leaderBlock(roster, key) || mine.every(({ egg }) => egg) ? null : { ...openBattle(mine, opponent(key).party), rounds: [] };
}

/** What a challenge that is over changes, with all its `rounds`. The roster may have moved on since it began. Returns
 *  { roster, evolved }. A rematch and a battle of the story give experience only, and losing one costs no rest. */
export function settleChallenge(roster, key, { won, mine: { team }, rounds }, env) {
  if (leaderBlock(roster, key)) return { roster, evolved: [] };
  const leader = opponent(key), foes = leader.party, ctx = { evolved: [] }, again = isRematch(roster, key);
  const mine = Object.fromEntries(team.map(({ mon, slot }) => [slot, mon]));
  const next = edit(roster, (r) => {
    for (const { species } of foes) r.dex.seen[species] ??= env.at;
    // What was used up is gone, won or lost; what was knocked off, taken or swapped is back.
    for (const { mon, ate } of team) if (ate && r.mons[mon.id]?.item === mon.item) {
      r.mons[mon.id].item = null;
      say(r, `${monLabel(mon.species)} 用掉了攜帶的${itemName(mon.item)}。`, env.at);
    }
    if (storyFoe(key)) {
      if (won) r.storyWon = key;
      say(r, won ? `打贏了 ${leader.name}！隊伍得到了經驗值。` : `這次輸給了 ${leader.name}。可以馬上再去找他挑戰。`, env.at);
      if (won) trainerExp(r, mine, foes, rounds, env, ctx);
      return;
    }
    if (again) {
      say(r, won ? `再次打贏了 ${leader.name}！隊伍得到了經驗值。` : `這次輸給了 ${leader.name}。可以馬上再挑戰。`, env.at);
      if (won) trainerExp(r, mine, foes, rounds, env, ctx);
      return;
    }
    if (!won) {
      r.gym.rest = true;
      say(r, `挑戰 ${leader.name} 輸了。隊伍要先休息，完成一個任務再來。`, env.at);
      return;
    }
    r.gym.badges[key] = env.at;
    say(r, `打贏了 ${leader.name}！得到 ${itemsText(leader.items)}！`, env.at);
    gain(r, leader.items);
    trainerExp(r, mine, foes, rounds, env, ctx);
  });
  return { roster: next, evolved: ctx.evolved };
}

// ---- trainers on the road -----------------------------------------------------------------------

export const RIVAL_MS = 30 * 60000;
/** Who stands on this road this half hour, worked out from the clock: { key, look, roll }. Null off the
 *  roads, before a starter, and once you have battled. */
export function rivalOn(X, roster, { spaceId, road, now }) {
  const key = `${spaceId}:${road}:${Math.floor(now / RIVAL_MS)}`;
  if (!hasRoster(roster) || !Object.hasOwn(ROAD_WILD, road) || inSafari(X, road) || roster.rivals[key]) return null;
  // Brendan and May are the player's own looks.
  return { key, road, look: pick(X.trainers.filter((name) => name !== "brendan" && name !== "may"), `look:${key}`), roll: hash(`spot:${key}`) };
}

/** `species` at `level` as a trainer would have it: evolved as far as levels alone take it. */
export function grownMon(species, level, rand16) {
  const make = (kind) => makeMon({ id: null, species: kind, level, how: "wild", at: 0 }, rand16);
  let mon = make(species);
  for (let to; (to = evolutionOf(mon, { by: "level", hour: 12 }));) mon = { ...make(to), pid: mon.pid, ivs: mon.ivs };
  return mon;
}

/** One to three of the road's Pokémon, from three levels below your party's average to one above. */
export function rivalParty(X, roster, { key, road }, now) {
  let n = 0;
  const rand16 = () => hash(`${n++}:${key}`) & 0xFFFF, pool = landPool(X, road, dayOf(now));
  const levels = roster.team.map((id) => roster.mons[id]).filter((mon) => !mon.egg).map(({ level }) => level);
  const average = Math.round(levels.reduce((a, b) => a + b, 0) / levels.length);
  return Array.from({ length: 1 + rand16() % 3 }, () => {
    const species = pool[rand16() % pool.length], level = Math.min(MAX_LEVEL, Math.max(2, average - 3 + rand16() % 5));
    return grownMon(wildForm(species, level, rand16()), level, rand16);
  });
}

/** Battle that trainer with everyone who isn't in the middle of a task. Same result as challenge(); battle is
 *  null when nobody is free. */
export function battleRival(roster, X, rival, env) {
  const mine = roster.team.map((id) => roster.mons[id]).filter(({ id, egg }) => !egg && !midTask(roster, id)), ctx = { evolved: [] };
  if (!mine.length || roster.rivals[rival.key]) return { roster, evolved: [], battle: null };
  const foes = rivalParty(X, roster, rival, env.at), { won, rounds } = fight(mine, foes, env.rand16);
  const next = edit(roster, (r) => {
    r.rivals = { ...Object.fromEntries(Object.entries(r.rivals).filter(([, at]) => env.at - at < RIVAL_MS)), [rival.key]: env.at };
    for (const { species } of foes) r.dex.seen[species] ??= env.at;
    if (!won) return say(r, "輸給了路上的訓練家。沒有損失，再練練吧！", env.at);
    trainerExp(r, mine, foes, rounds, env, ctx);
    const key = randomItem(env.rand16);
    gain(r, { [key]: 1 });
    say(r, `打贏了路上的訓練家！得到 ${itemName(key)}！`, env.at);
  });
  return { roster: next, evolved: ctx.evolved, battle: { won, rounds, mine, foes } };
}

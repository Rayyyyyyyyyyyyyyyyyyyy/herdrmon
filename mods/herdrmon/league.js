// Battles against trainers: the eight Gym Leaders, the Elite Four and the Champion, one after another.
// Pure edits of the roster, like roster.js; battle.js works out the fight.
import { fight } from "./battle.js";
import { battleExp } from "./growth.js";
import { LEADERS } from "./editions/battle-data.js";
import { edit, gain, itemsText, reward, say } from "./roster.js";

const place = (name, town, items) => ({ name, town, items });
const HALL = "EVER GRANDE CITY";
const PLACES = {
  roxanne: place("Roxanne", "RUSTBORO CITY", { rare_candy: 1, protein: 1 }),
  brawly: place("Brawly", "DEWFORD TOWN", { rare_candy: 1, macho_brace: 1 }),
  wattson: place("Wattson", "MAUVILLE CITY", { rare_candy: 2, thunder_stone: 1 }),
  flannery: place("Flannery", "LAVARIDGE TOWN", { rare_candy: 2, fire_stone: 1 }),
  norman: place("Norman", "PETALBURG CITY", { rare_candy: 2, exp_share: 1 }),
  winona: place("Winona", "FORTREE CITY", { rare_candy: 3, carbos: 2 }),
  tate_and_liza: place("Tate & Liza", "MOSSDEEP CITY", { rare_candy: 3, moon_stone: 1, sun_stone: 1 }),
  juan: place("Juan", "SOOTOPOLIS CITY", { master_ball: 1, water_stone: 1 }),
  sidney: place("Sidney", HALL, { rare_candy: 3, link_cable: 1 }),
  phoebe: place("Phoebe", HALL, { rare_candy: 3, link_cable: 1 }),
  glacia: place("Glacia", HALL, { rare_candy: 3, link_cable: 1 }),
  drake: place("Drake", HALL, { rare_candy: 3, dragon_scale: 1 }),
  wallace: place("Wallace", HALL, { master_ball: 1, rare_candy: 5, lucky_egg: 1 }),
};
export const BADGES = 8;
/** Everyone in order: { key, name, town, items, party: mons for battle.js }. */
export const LEAGUE = Object.freeze(LEADERS.map(({ key, party }) => ({ key, ...PLACES[key],
  party: party.map(({ species, level, iv, moves }) => ({ species, level, moves, pid: 0, ivs: Array(6).fill(iv), evs: Array(6).fill(0) })) })));

export const badgeCount = (roster) => LEAGUE.slice(0, BADGES).filter(({ key }) => roster.gym.badges[key]).length;
/** Who to challenge next; undefined once the Champion is beaten. */
export const nextLeader = (roster) => LEAGUE.find(({ key }) => !roster.gym.badges[key]);
/** Why `key` can't be challenged now: "won", "locked" or "rest"; null when you can. */
export const leaderBlock = (roster, key) => roster.gym.badges[key] ? "won" : nextLeader(roster)?.key !== key ? "locked" : roster.gym.rest ? "rest" : null;

/** Half as much again as a wild battle, for each foe to the one that beat it, shared as always. */
function trainerExp(r, mine, foes, rounds, env, ctx) {
  for (const { slot, target, targetSlot } of rounds.filter(({ by, fainted }) => by === "mine" && fainted)) {
    reward(r, r.mons[mine[slot].id], target, Math.floor(battleExp(target, foes[targetSlot].level) * 1.5), env, ctx);
  }
}

/** Take on a leader with the whole party. Returns { roster, evolved, battle }, with battle null when refused
 *  and else { won, rounds, mine, foes } to replay. */
export function challenge(roster, key, env) {
  const leader = LEAGUE.find((other) => other.key === key);
  if (!leader || leaderBlock(roster, key)) return { roster, evolved: [], battle: null };
  const mine = roster.team.map((id) => roster.mons[id]), foes = leader.party, ctx = { evolved: [] };
  const { won, rounds } = fight(mine, foes, env.rand16);
  const next = edit(roster, (r) => {
    for (const { species } of foes) r.dex.seen[species] ??= env.at;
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
  return { roster: next, evolved: ctx.evolved, battle: { won, rounds, mine, foes } };
}

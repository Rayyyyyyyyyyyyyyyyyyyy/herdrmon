// Your own Pokémon: a party of six, the bag (everyone else you caught), the Day Care, items and the
// Pokédex. Sessions and sub-agents only borrow them: `duty` says who is out for which actor.
// Pure functions over one JSON value, shared("herdrmon.trainer"); every edit returns a new value.
// Bar runs settle(); dialogs run the player's own edits. Host calls live in the callers.
import { befriend, addEvs, battleExp, catches, compatibility, evolutionOf, evolve, foeLevel, gainExp, growthOf, hatch, learnable, makeEgg, makeMon, trainEvs, undoEvolution, wildForm, MAX_LEVEL, expAt } from "./growth.js";
import { POKEDEX, monLabel, monTypes } from "./editions/pokedex.js";
import { LEADERS } from "./editions/battle-data.js";

export const ROSTER_KEY = "herdrmon.trainer";
export const TEAM_SIZE = 6;
export const ROSTER_CAP = 420; // Emerald's 14 Boxes of 30
export const WILD_CAP = 10;
export const STROLL_BATTLE_GAP_MS = 2 * 60000;
export const BADGES = 8;
export const LEGEND_BALLS = 10; // throws before a legendary leaves
const LEGEND_LEVEL = 50, LEGEND_ODDS = 40;
const LEAVE_MS = 10000, LOG_SIZE = 12, DAY_MS = 86400000;

const STONE = "進化石", HELD = "攜帶道具", MEDICINE = "使用道具", BALL = "捕捉道具", BATTLE = "對戰用";
const vitamin = (name, stat) => ({ name, kind: MEDICINE, stat, weight: 4, text: "努力值 +10（上限 100）" });
// The games take 10 off; here one Berry clears the stat.
const emptier = (name, stat, of) => ({ name, kind: MEDICINE, clears: stat, weight: 2, text: `${of}的努力值歸零，親密度提高` });
const stone = (name) => ({ name, kind: STONE, weight: 3, text: "讓特定寶可夢進化" });
const tradeItem = (name, also = "") => ({ name, kind: HELD, weight: 1, text: `${also}攜帶後搭配連接線進化` });
// Held in battles (HOLDS in battle-rules.js), and found together as often as GEAR_WEIGHT says.
const gear = (name, text) => ({ name, kind: HELD, weight: 0, gear: true, text }), GEAR_WEIGHT = 20;
const once = (name, text) => gear(name, `${text}（用完就沒了）`);
const typed = (name, type, by = 10) => gear(name, `${type}屬性招式的攻擊 +${by}%`);
export const ITEMS = Object.freeze({
  rare_candy: { name: "神奇糖果", kind: MEDICINE, weight: 6, text: "升 1 級" },
  hp_up: vitamin("HP 增強劑", 0), protein: vitamin("攻擊增強劑", 1), iron: vitamin("防禦增強劑", 2),
  carbos: vitamin("速度增強劑", 3), calcium: vitamin("特攻增強劑", 4), zinc: vitamin("特防增強劑", 5),
  pomeg_berry: emptier("榴石果", 0, "HP"), kelpsy_berry: emptier("藻根果", 1, "攻擊"), qualot_berry: emptier("比巴果", 2, "防禦"),
  tamato_berry: emptier("茄番果", 3, "速度"), hondew_berry: emptier("哈密果", 4, "特攻"), grepa_berry: emptier("萄葡果", 5, "特防"),
  gold_bottle_cap: { name: "金色王冠", kind: MEDICINE, weight: 2, text: "六項個體值全部變成 31" },
  pokeblock: { name: "寶可方塊", kind: MEDICINE, weight: 3, text: "美麗 +20" },
  fire_stone: stone("火之石"), water_stone: stone("水之石"), thunder_stone: stone("雷之石"),
  leaf_stone: stone("葉之石"), moon_stone: stone("月之石"), sun_stone: stone("日之石"),
  link_cable: { name: "連接線", kind: STONE, weight: 4, text: "代替通訊交換，讓寶可夢進化" },
  exp_share: { name: "學習裝置", kind: HELD, weight: 1, text: "在隊伍中待命也能拿到全部經驗值" },
  lucky_egg: { name: "幸運蛋", kind: HELD, weight: 1, text: "經驗值 ×1.5" },
  macho_brace: { name: "強制鍛鍊器", kind: HELD, weight: 1, text: "努力值 ×2，對戰時速度減半" },
  soothe_bell: { name: "安撫之鈴", kind: HELD, weight: 1, text: "親密度更快上升" },
  everstone: { name: "不變之石", kind: HELD, weight: 1, text: "攜帶時不會進化" },
  kings_rock: tradeItem("王者之證", "攻擊有 10% 機率讓對手畏縮；"), metal_coat: tradeItem("金屬膜", "鋼屬性招式的攻擊 +10%；"), dragon_scale: tradeItem("龍之鱗片"),
  up_grade: tradeItem("升級資料"), deep_sea_tooth: tradeItem("深海之牙", "珍珠貝的特攻 ×2；"), deep_sea_scale: tradeItem("深海鱗片", "珍珠貝的特防 ×2；"),
  silk_scarf: typed("絲綢圍巾", "一般"), charcoal: typed("木炭", "火"), mystic_water: typed("神秘水滴", "水"), sea_incense: typed("海潮薰香", "水", 5), miracle_seed: typed("奇跡種子", "草"),
  magnet: typed("磁鐵", "電"), never_melt_ice: typed("不融冰", "冰"), black_belt: typed("黑帶", "格鬥"), poison_barb: typed("毒針", "毒"), soft_sand: typed("柔軟沙子", "地面"),
  sharp_beak: typed("銳利鳥嘴", "飛行"), twisted_spoon: typed("彎曲的湯匙", "超能力"), silver_powder: typed("銀粉", "蟲"), hard_stone: typed("硬石頭", "岩石"), spell_tag: typed("詛咒之符", "幽靈"),
  dragon_fang: typed("龍之牙", "龍"), black_glasses: typed("黑色眼鏡", "惡"),
  choice_band: gear("講究頭帶", "物理攻擊 ×1.5，但只能一直用同一招"), quick_claw: gear("先制之爪", "有 20% 機率先出手"), focus_band: gear("氣勢頭帶", "會倒下的攻擊有 10% 機率剩 1 點體力"),
  scope_lens: gear("焦點鏡", "更容易擊中要害"), leftovers: gear("吃剩的東西", "每回合回復 1/16 的體力"), shell_bell: gear("貝殼之鈴", "攻擊時回復傷害 1/8 的體力"),
  bright_powder: gear("光粉", "對手的命中率 -10%"), lax_incense: gear("悠閒薰香", "對手的命中率 -5%"),
  light_ball: gear("電氣球", "皮卡丘的特攻 ×2"), thick_club: gear("粗骨頭", "卡拉卡拉和嘎啦嘎啦的物理攻擊 ×2"), lucky_punch: gear("吉利拳", "吉利蛋很容易擊中要害"),
  stick: gear("大蔥", "大蔥鴨很容易擊中要害"), metal_powder: gear("金屬粉", "百變怪的防禦 ×2"), soul_dew: gear("心之水滴", "拉帝亞斯和拉帝歐斯的特攻與特防 ×1.5"),
  berry_juice: once("樹果汁", "體力剩一半時回復 20 點"),
  white_herb: once("白色香草", "恢復降低的能力"), mental_herb: once("心靈香草", "從著迷中恢復"),
  super_potion: { name: "好傷藥", kind: BATTLE, weight: 6, heal: 50, text: "回復 50 點體力" },
  hyper_potion: { name: "厲害傷藥", kind: BATTLE, weight: 3, heal: 200, text: "回復 200 點體力" },
  full_heal: { name: "萬靈藥", kind: BATTLE, weight: 3, cure: true, text: "治好異常狀態與混亂" },
  revive: { name: "活力碎片", kind: BATTLE, weight: 3, revive: true, text: "讓倒下的寶可夢回復一半體力" },
  elixir: { name: "ＰＰ多項小補劑", kind: BATTLE, weight: 2, pp: 10, text: "全部招式的 PP 各回復 10" },
  master_ball: { name: "大師球", kind: BALL, weight: 0, text: "到「野生」丟出，必定抓到" }, // a prize, never found
});
export const itemName = (key) => ITEMS[key]?.name ?? key;
export const forBattle = (key) => ITEMS[key].kind === BATTLE;
export const forMon = (key) => ITEMS[key].kind !== BALL && !forBattle(key);
export const itemsText = (items) => Object.entries(items).map(([key, n]) => `${itemName(key)} ×${n}`).join("、");
/** What the Pokédex pays when you have caught `need` species, each once. */
export const MILESTONES = Object.freeze([
  { need: 10, items: { rare_candy: 2, link_cable: 1 } },
  { need: 25, items: { rare_candy: 3, fire_stone: 1, water_stone: 1, leaf_stone: 1, thunder_stone: 1 } },
  { need: 50, items: { master_ball: 1, exp_share: 1 } },
  { need: 100, items: { master_ball: 1, lucky_egg: 1 } },
  { need: 150, items: { rare_candy: 5, moon_stone: 1, sun_stone: 1, link_cable: 2 } },
  { need: 200, items: { master_ball: 1, macho_brace: 1, soothe_bell: 1 } },
  { need: 300, items: { master_ball: 1, rare_candy: 10 } },
  { need: 386, items: { master_ball: 3, rare_candy: 20 } },
]);
const DROPS = Object.entries(ITEMS), DROP_TOTAL = DROPS.reduce((n, [, item]) => n + item.weight, 0), GEAR = DROPS.flatMap(([key, item]) => item.gear ? [key] : []);
export function randomItem(rand16) {
  let roll = rand16() % (DROP_TOTAL + GEAR_WEIGHT);
  return DROPS.find(([, item]) => (roll -= item.weight) < 0)?.[0] ?? GEAR[rand16() % GEAR.length];
}

const record = (v) => v && typeof v === "object" && !Array.isArray(v);
export function readRoster(raw) {
  if (!record(raw) || raw.version !== 1 || !record(raw.mons)) raw = {};
  const mons = raw.mons ?? {}, known = (id) => Object.hasOwn(mons, id);
  return {
    version: 1, nextId: raw.nextId ?? 1, mons,
    team: (raw.team ?? []).filter(known).slice(0, TEAM_SIZE),
    daycare: { ids: (raw.daycare?.ids ?? []).filter(known), egg: raw.daycare?.egg ?? null },
    duty: raw.duty ?? {}, items: raw.items ?? {}, dex: { seen: raw.dex?.seen ?? {}, caught: raw.dex?.caught ?? {} },
    // Foes of older saves may not fit their level.
    wild: (raw.wild ?? []).map((foe) => ({ ...foe, species: wildForm(foe.species, foe.level, Number(foe.id)) })), log: raw.log ?? [], logged: raw.logged ?? 0,
    prizes: raw.prizes ?? [], gym: { badges: raw.gym?.badges ?? {}, rest: raw.gym?.rest ?? false }, rivals: raw.rivals ?? {},
  };
}
export const badgeCount = (roster) => LEADERS.slice(0, BADGES).filter(({ key }) => roster.gym.badges[key]).length;
export const hasRoster = (roster) => Object.keys(roster.mons).length > 0;
export const bagOf = (roster) => Object.values(roster.mons)
  .filter((mon) => !roster.team.includes(mon.id) && !roster.daycare.ids.includes(mon.id));
const ivTotal = (mon) => mon.ivs.reduce((a, b) => a + b, 0);
const BOX_ORDER = {
  level: (a, b) => b.level - a.level,
  dex: (a, b) => POKEDEX.indexOf(a.species) - POKEDEX.indexOf(b.species),
  ivs: (a, b) => ivTotal(b) - ivTotal(a),
};
/** The bag as the PC lists it, newest first within every order. An egg gives nothing away: it goes last and
 *  matches no filter. */
export function boxList(roster, { sort = "recent", type = null, shiny = false, evolves = false } = {}) {
  const order = BOX_ORDER[sort], newest = (a, b) => b.met.at - a.met.at || b.id - a.id;
  return bagOf(roster)
    .filter((mon) => mon.egg ? !type && !shiny && !evolves
      : (!type || monTypes(mon.species).includes(type)) && (!shiny || mon.shiny) && (!evolves || !!growthOf(mon.species).evo))
    .sort((a, b) => sort === "recent" ? newest(a, b) : !!a.egg - !!b.egg || (a.egg ? 0 : order(a, b)) || newest(a, b));
}
export const onDuty = (roster, id) => Object.values(roster.duty).some((duty) => duty.mon === id);
/** The Pokémon out for an actor: a mon, null for a rental, undefined when nobody was assigned yet. */
export const dutyMon = (roster, key) => {
  const duty = roster.duty[key];
  return duty ? roster.mons[duty.mon] ?? null : undefined;
};
/** The party members no session has called on. */
export const restingTeam = (roster) => {
  const out = new Set(Object.values(roster.duty).map(({ mon }) => mon));
  return roster.team.map((id) => roster.mons[id]).filter((mon) => mon && !mon.egg && !out.has(mon.id));
};
export const nameOf = (mon) => mon.egg ? "蛋" : monLabel(mon.species);

export const edit = (roster, change) => { const next = JSON.parse(JSON.stringify(roster)); return change(next) === false ? roster : next; };
export const say = (r, text, at) => { r.log = [...r.log, { n: ++r.logged, text, at }].slice(-LOG_SIZE); };
const caught = (r, species, at) => { r.dex.seen[species] ??= at; r.dex.caught[species] ??= at; };
/** A new party member; callers make sure there is room. */
function add(r, mon, at) {
  r.mons[mon.id] = mon;
  if (!mon.egg) caught(r, mon.species, at);
  r.team.push(mon.id);
}

export function chooseStarter(roster, species, { at, rand16, shiny = false }) {
  if (hasRoster(roster)) return roster;
  return edit(roster, (r) => { add(r, makeMon({ id: String(r.nextId++), species, level: 5, shiny, how: "starter", at }, rand16), at); });
}

// ---- evolution ----------------------------------------------------------------------------------

function tryEvolve(r, mon, cause, at, ctx) {
  const to = evolutionOf(mon, cause);
  if (!to) return false;
  const from = mon.species;
  evolve(mon, to);
  if (growthOf(from).evo.some(([method, need]) => method === "trade_item" && need === mon.item)) mon.item = null;
  caught(r, to, at);
  ctx.evolved.push(mon.id);
  say(r, `${monLabel(from)} 進化成 ${monLabel(to)} 了！`, at);
  const shed = growthOf(from).evo.find(([method]) => method === "level_shedinja")?.[2];
  if (shed && r.team.length < TEAM_SIZE) {
    const extra = { ...JSON.parse(JSON.stringify(mon)), id: String(r.nextId++), species: shed, item: null, evo: null, learn: [] };
    extra.exp = expAt(shed, extra.level);
    add(r, extra, at);
    say(r, `空的精靈球裡出現了 ${monLabel(shed)}！`, at);
  }
  return true;
}
function afterLevels(r, mon, gained, { at, hour }, ctx) {
  if (!gained) return;
  say(r, `${monLabel(mon.species)} 升到 Lv. ${mon.level} 了！`, at);
  if (mon.learn.length) say(r, `${monLabel(mon.species)} 想學新招式，到「我的寶可夢」決定。`, at);
  tryEvolve(r, mon, { by: "level", hour }, at, ctx);
}
/** B was pressed during the evolution: back to the old species until the next level. */
export const cancelMonEvolution = (roster, id) => edit(roster, (r) => record(r.mons[id]) ? undoEvolution(r.mons[id]) : false);

// ---- one finished task = one battle and 256 steps ------------------------------------------------

/** `mon` beat a foe worth `exp`: levels, moves and evolutions follow, for the party too. */
export function reward(r, mon, species, exp, env, ctx) {
  const share = (m, amount) => {
    trainEvs(m, species);
    afterLevels(r, m, gainExp(m, Math.max(1, amount) * (m.item === "lucky_egg" ? 1.5 : 1)), env, ctx);
  };
  share(mon, exp);
  // The party grows together: the others get half, or all of it with an EXP Share.
  const others = r.team.includes(mon.id) ? r.team.map((id) => r.mons[id]).filter((m) => m !== mon && !m.egg) : [];
  for (const m of others) share(m, m.item === "exp_share" ? exp : Math.floor(exp / 2));
}

function battle(r, mon, foe, env, ctx) {
  const wildLevel = foe.level ?? foeLevel(mon?.level ?? 5, env.rand16());
  foe = { ...foe, species: wildForm(foe.species, wildLevel, r.nextId) };
  r.dex.seen[foe.species] ??= env.at;
  if (mon) reward(r, mon, foe.species, battleExp(foe.species, wildLevel), env, ctx);
  // A species you already have only waits now and then, so the list doesn't fill with Zigzagoon.
  if (foe.stays || foe.shiny || !r.dex.caught[foe.species] || env.rand16() % 8 === 0) {
    r.wild.push({ id: String(r.nextId++), species: foe.species, level: wildLevel, shiny: !!foe.shiny, ball: foe.ball, at: env.at });
    const oldest = r.wild.findIndex((other) => !other.shiny && !other.balls);
    if (r.wild.filter((other) => !other.balls).length > WILD_CAP && oldest >= 0) r.wild.splice(oldest, 1);
    say(r, `遇到野生的 ${monLabel(foe.species)}${foe.shiny ? " ★" : ""}！到「我的寶可夢」決定要不要抓。`, env.at);
  }
  if (env.rand16() % 4 === 0) {
    const key = randomItem(env.rand16);
    gain(r, { [key]: 1 });
    say(r, `撿到 ${itemName(key)}！`, env.at);
  }
}

/** With all eight Badges a finished task may also draw a legendary you don't have: Groudon in a drought,
 *  Kyogre in the rain, else one of the others. It waits beside the ordinary foes, with `balls` throws left. */
function meetLegend(r, ball, env) {
  if (!env.legends?.length || badgeCount(r) < BADGES || env.rand16() % LEGEND_ODDS) return;
  const left = env.legends.filter((species) => !r.dex.caught[species] && !r.wild.some((foe) => foe.species === species));
  if (!left.length) return;
  const weather = { drought: "groudon", rain: "kyogre" }, others = left.filter((species) => !Object.values(weather).includes(species));
  const pool = others.length ? others : left, called = weather[env.weather];
  const species = left.includes(called) ? called : pool[env.rand16() % pool.length];
  r.dex.seen[species] ??= env.at;
  r.wild.push({ id: String(r.nextId++), species, level: LEGEND_LEVEL, shiny: env.shiny(), ball: ball === "master" ? "ultra" : ball, at: env.at, balls: LEGEND_BALLS });
  say(r, `傳說的 ${monLabel(species)} 出現了！到「我的寶可夢」丟球，最多 ${LEGEND_BALLS} 次。`, env.at);
}

function walk(r, env) {
  const team = r.team.map((id) => r.mons[id]);
  for (const mon of team) {
    if (!mon.egg) { befriend(mon, 1); continue; }
    if (--mon.egg > 0) continue;
    hatch(mon, env.at);
    caught(r, mon.species, env.at);
    say(r, `蛋孵化了，是 ${monLabel(mon.species)}${mon.shiny ? " ★" : ""}！`, env.at);
  }
  const guests = r.daycare.ids.map((id) => r.mons[id]);
  for (const mon of guests) gainExp(mon, 256, { auto: true });
  if (guests.length === 2 && !r.daycare.egg && env.rand16() * 100 / 65535 < compatibility(guests[0], guests[1])) {
    r.daycare.egg = makeEgg({ id: String(r.nextId++), parents: guests, shiny: env.shiny(), at: env.at }, env.rand16);
    say(r, "培育屋發現了一顆蛋！", env.at);
  }
  // Pokérus: 3 in 65,536 to catch, one in three to pass to a neighbour, gone after 1–4 days.
  const well = team.filter((mon) => !mon.egg);
  const infect = (mon, days) => { mon.pokerus = { until: env.at + days * DAY_MS }; say(r, `${monLabel(mon.species)} 染上寶可病毒了，努力值加倍！`, env.at); };
  if ([0x4000, 0x8000, 0xC000].includes(env.rand16())) {
    const mon = well[env.rand16() % well.length];
    if (mon && !mon.pokerus) infect(mon, env.rand16() % 4 + 1);
  }
  const sick = team.findIndex((mon) => mon.pokerus?.until > env.at);
  if (sick >= 0 && env.rand16() % 3 === 0) {
    for (const next of [team[sick - 1], team[sick + 1]]) if (next && !next.egg && !next.pokerus) infect(next, env.rand16() % 4 + 1);
  }
}

/**
 * Bring `duty` in line with who is working, and pay out finished tasks. Runs every Bar tick and
 * returns the same object when nothing happened.
 *   actors: [{ key, role: "main" | "sub", status, fainted, foe: () => { species, shiny, ball, level? } }]
 *   env:    { at, hour, rand16, shiny(), reachable(key), weather?, legends?: species }
 * A task counts on working → done | idle. `working` lives in the state, so a reload or a second
 * copy of the bar can't pay twice.
 */
export function settle(roster, actors, env) {
  if (!hasRoster(roster)) return { roster, evolved: [] };
  const live = new Map(actors.map((actor) => [actor.key, actor]));
  const busy = new Set(Object.values(roster.duty).map((duty) => duty.mon).filter(Boolean));
  const free = (r, role) => (role === "main" ? r.team.map((id) => r.mons[id]) : bagOf(r).sort((a, b) => (a.usedAt ?? 0) - (b.usedAt ?? 0)))
    .find((mon) => !mon.egg && !busy.has(mon.id));
  // A rental steps aside as soon as one of yours is free, but never in the middle of a task.
  const wantsMon = (duty, actor) => !duty.mon && !duty.working && !actor.fainted;
  const gone = (key, duty) => !live.has(key) && env.reachable(key) && (!duty.goneAt || env.at - duty.goneAt >= LEAVE_MS);
  const changed = (key, actor) => {
    const duty = roster.duty[key];
    return !duty || !!duty.goneAt || !!duty.fainted !== !!actor.fainted
      || (!actor.fainted && duty.working !== (actor.status === "working")) || (wantsMon(duty, actor) && !!free(roster, actor.role));
  };
  // Copying the state is the costly part, so look before editing: most ticks change nothing.
  if (!Object.entries(roster.duty).some(([key, duty]) => gone(key, duty)) && ![...live].some(([key, actor]) => changed(key, actor))) {
    return { roster, evolved: [] };
  }

  const ctx = { evolved: [] };
  const next = edit(roster, (r) => {
    for (const [key, duty] of Object.entries(r.duty)) {
      if (!gone(key, duty)) continue;
      // A restart or a reconnect hides actors for a moment; only a real absence sends them home.
      if (!duty.goneAt) duty.goneAt = env.at;
      else { busy.delete(duty.mon); delete r.duty[key]; }
    }
    for (const actor of live.values()) {
      const { key, status, fainted } = actor, working = !fainted && status === "working";
      const duty = r.duty[key] ??= { mon: null, working: false };
      delete duty.goneAt;
      if (wantsMon(duty, actor)) {
        const mon = free(r, actor.role);
        if (mon) { duty.mon = mon.id; mon.usedAt = env.at; busy.add(mon.id); }
      }
      if (fainted && !duty.fainted && duty.mon) befriend(r.mons[duty.mon], -1);
      if (fainted) duty.fainted = true; else delete duty.fainted;
      const finished = duty.working && !fainted && (status === "done" || status === "idle");
      duty.working = working;
      if (finished) {
        const foe = actor.foe();
        battle(r, r.mons[duty.mon] ?? null, foe, env, ctx);
        walk(r, env);
        meetLegend(r, foe.ball, env);
        r.gym.rest = false;
      }
    }
  });
  return { roster: next, evolved: ctx.evolved };
}

// ---- wild Pokémon in the grass, no task needed ---------------------------------------------------

const wildFor = (mon, pool, { rand16, odds, ball = "poke" }) => {
  const draw = rand16(), level = foeLevel(mon.level, rand16());
  return { species: wildForm(pool[draw % pool.length], level, draw), level, shiny: odds > 0 && rand16() % odds === 0, ball };
};
/** Who jumps out at the player, and which party member answers: the first one not in the middle of a task, or else the
 *  first. Its task pays for its own foe when it ends, so nothing is paid twice. */
export function wildInGrass(roster, pool, { rand16, odds, ball = "poke" }) {
  const able = roster.team.map((id) => roster.mons[id]).filter(({ egg }) => !egg), mon = able.find(({ id }) => !midTask(roster, id)) ?? able[0];
  if (!mon || !pool?.length) return null;
  return { by: mon.id, foe: { ...wildFor(mon, pool, { rand16, odds, ball }), stays: true } };
}
/** Pay out that battle like a finished task's, but without the 256 steps. The foe always waits in 野生. */
export function battleInGrass(roster, { by, foe }, env) {
  const ctx = { evolved: [] };
  const next = edit(roster, (r) => r.mons[by] ? battle(r, r.mons[by], foe, env, ctx) : false);
  return { roster: next, evolved: ctx.evolved };
}

/** A Pokémon between tasks meets a wild one on its stroll. At most one battle per STROLL_BATTLE_GAP_MS;
 *  the time is saved with it, so a reload or a second view can't pay twice. Null when none is due. */
export function battleOnStroll(roster, id, pool, env) {
  const mon = roster.mons[id];
  if (!mon || midTask(roster, id) || !pool?.length || env.at - (mon.foughtAt ?? -Infinity) < STROLL_BATTLE_GAP_MS) return null;
  const foe = wildFor(mon, pool, env), ctx = { evolved: [] };
  const next = edit(roster, (r) => { r.mons[id].foughtAt = env.at; battle(r, r.mons[id], foe, env, ctx); });
  return { roster: next, evolved: ctx.evolved, foe };
}

/** How the field draws one of yours. After an evolution the line spans that step, which is what
 *  evolution.js needs to animate it, or to hold the old species when B stopped it. */
export function partnerOfMon(mon) {
  const line = mon.evo ? [mon.evo.from, mon.evo.level, mon.evo.to] : [mon.species];
  return {
    partnerKey: `mon:${mon.id}`, monId: mon.id, customFile: null, customName: null, customized: false,
    line, species: mon.evo?.to ?? mon.species, displaySpecies: monLabel(mon.evo?.to ?? mon.species),
  };
}

// ---- what the player does -----------------------------------------------------------------------

/** Throw one ball at each waiting foe in `ids`: caught ones go to the PC, the others are gone, except a
 *  legendary with throws left. A shiny is always caught. Foes stay when the PC is full. `master` uses up a Master Ball for each instead of the ball that came
 *  with it. `thrown` tells the view what happened. */
export function throwBalls(roster, ids, { at, rand16, master = false }) {
  const thrown = [];
  const next = edit(roster, (r) => {
    for (const foe of r.wild.filter(({ id }) => ids.includes(id))) {
      if (Object.keys(r.mons).length >= ROSTER_CAP || (master && !r.items.master_ball)) break;
      if (master) spend(r, "master_ball");
      const { id, species, level, shiny } = foe, ball = master ? "master" : foe.ball, got = shiny || catches(species, ball, rand16);
      const left = got ? 0 : (foe.balls ?? 1) - 1;
      if (left) foe.balls = left;
      else r.wild = r.wild.filter((other) => other.id !== id);
      if (got) {
        r.mons[id] = makeMon({ id, species, level, shiny, how: "wild", at }, rand16);
        caught(r, species, at);
      }
      thrown.push({ foe: { ...foe, ball }, got, left });
    }
    return thrown.length > 0;
  });
  return { roster: next, thrown };
}
export const letGo = (roster, id) => edit(roster, (r) => {
  if (!r.wild.some((foe) => foe.id === id)) return false;
  r.wild = r.wild.filter((foe) => foe.id !== id);
});

const movable = (r, id) => record(r.mons[id]) && !onDuty(r, id);
export const toBag = (roster, id) => edit(roster, (r) => {
  // At least one Pokémon that can fight stays in the party, as in the games.
  const others = r.team.filter((other) => other !== id && !r.mons[other].egg);
  if (!movable(r, id) || !r.team.includes(id) || !others.length) return false;
  r.team = r.team.filter((other) => other !== id);
});
export const toTeam = (roster, id) => edit(roster, (r) => {
  if (!movable(r, id) || r.team.includes(id) || r.daycare.ids.includes(id) || r.team.length >= TEAM_SIZE) return false;
  r.team.push(id);
});
export const midTask = (roster, id) => Object.values(roster.duty).some((duty) => duty.mon === id && duty.working);
/** `id`, from the bag or the party, trades places with party member `outId`, sessions included.
 *  Between tasks only: a task pays whoever started it. */
export const swapIn = (roster, id, outId) => edit(roster, (r) => {
  const slot = r.team.indexOf(outId), from = r.team.indexOf(id);
  if (slot < 0 || id === outId || !record(r.mons[id]) || r.daycare.ids.includes(id) || midTask(r, outId) || midTask(r, id)) return false;
  // A bag mon on duty is with a sub-agent; two party members only trade when a session changes hands.
  if (from < 0 ? onDuty(r, id) : !onDuty(r, outId)) return false;
  // An egg can't take over a session, nor the place of the last Pokémon that can fight.
  if (r.mons[id].egg && (onDuty(r, outId) || !r.team.some((other) => other !== outId && !r.mons[other].egg))) return false;
  r.team[slot] = id;
  if (from >= 0) r.team[from] = outId;
  for (const duty of Object.values(r.duty)) duty.mon = duty.mon === outId ? id : duty.mon === id ? outId : duty.mon;
});
export const moveUp = (roster, id) => edit(roster, (r) => {
  const i = r.team.indexOf(id);
  if (i < 1) return false;
  [r.team[i - 1], r.team[i]] = [r.team[i], r.team[i - 1]];
});
/** Lets one go for good. It leaves what it held and a Rare Candy. */
export const release = (roster, id) => edit(roster, (r) => {
  if (!movable(r, id) || r.team.includes(id) || r.daycare.ids.includes(id)) return false;
  for (const key of [r.mons[id].item, "rare_candy"]) if (key) r.items[key] = (r.items[key] ?? 0) + 1;
  delete r.mons[id];
});
export const toDaycare = (roster, id) => edit(roster, (r) => {
  if (!movable(r, id) || r.mons[id].egg || r.team.includes(id) || r.daycare.ids.includes(id) || r.daycare.ids.length >= 2) return false;
  r.daycare.ids.push(id);
});
export const fromDaycare = (roster, id) => edit(roster, (r) => {
  if (!r.daycare.ids.includes(id)) return false;
  r.daycare.ids = r.daycare.ids.filter((other) => other !== id);
});
/** What is full, so that you can't take an egg along: "team", "mons" or null. */
export const eggBlock = (roster) => roster.team.length >= TEAM_SIZE ? "team" : Object.keys(roster.mons).length >= ROSTER_CAP ? "mons" : null;
export const takeEgg = (roster) => edit(roster, (r) => {
  if (!r.daycare.egg || eggBlock(r)) return false;
  add(r, r.daycare.egg);
  r.daycare.egg = null;
});
/** Settle the first waiting move: forget `slot` for it, or give up on it with slot = null. */
export const decideMove = (roster, id, slot) => edit(roster, (r) => {
  const mon = r.mons[id];
  if (!mon?.learn.length) return false;
  const move = mon.learn.shift();
  if (slot != null) mon.moves[slot] = move;
});
/** Know `move` instead of the one in `slot`, or in the first free slot. Free, and it can always go back. */
export const setMove = (roster, id, slot, move) => edit(roster, (r) => {
  const mon = r.mons[id];
  if (!mon || mon.egg || mon.learn.length || !(slot >= 0 && slot <= Math.min(mon.moves.length, 3))) return false;
  if (!Object.values(learnable(mon)).flat().includes(move)) return false;
  mon.moves[slot] = move;
});

export const gain = (r, items) => { for (const [key, n] of Object.entries(items)) r.items[key] = (r.items[key] ?? 0) + n; };
export const caughtCount = (roster) => Object.keys(roster.dex.caught).length;
/** The first milestone you haven't collected, reached or not; null when all are. */
export const nextMilestone = (roster) => MILESTONES.find(({ need }) => !roster.prizes.includes(need)) ?? null;
export const claimPrize = (roster, need, at) => edit(roster, (r) => {
  const prize = MILESTONES.find((other) => other.need === need);
  if (!prize || r.prizes.includes(need) || caughtCount(r) < need) return false;
  r.prizes.push(need);
  gain(r, prize.items);
  say(r, `圖鑑收集到 ${need} 種，得到 ${itemsText(prize.items)}！`, at);
});

const spend = (r, key) => { if (--r.items[key] <= 0) delete r.items[key]; };
/** One less of an item for battles; battle.js says what it does. */
export const useUp = (roster, key) => edit(roster, (r) => forBattle(key) && r.items[key] > 0 ? spend(r, key) : false);
/** Use an item, or give a held one. Returns the same roster when it would have no effect. */
export function applyItem(roster, id, key, { at, hour }) {
  const item = ITEMS[key], ctx = { evolved: [] };
  const next = edit(roster, (r) => {
    const mon = r.mons[id];
    if (!item || !forMon(key) || !(r.items[key] > 0) || !mon || mon.egg || r.daycare.ids.includes(id)) return false;
    if (item.kind === HELD) {
      if (mon.item === key) return false;
      if (mon.item) r.items[mon.item] = (r.items[mon.item] ?? 0) + 1;
      mon.item = key;
    } else if (item.kind === STONE) {
      if (!tryEvolve(r, mon, { by: key, hour }, at, ctx)) return false;
    } else if (key === "rare_candy") {
      if (mon.level >= MAX_LEVEL) return false;
      afterLevels(r, mon, gainExp(mon, expAt(mon.species, mon.level + 1) - mon.exp), { at, hour }, ctx);
    } else if (key === "pokeblock") {
      if (mon.beauty >= 255) return false;
      mon.beauty = Math.min(255, mon.beauty + 20);
    } else if (key === "gold_bottle_cap") {
      if (mon.ivs.every((iv) => iv === 31)) return false;
      mon.ivs = Array(6).fill(31);
    } else if (item.clears != null) {
      if (!mon.evs[item.clears]) return false;
      mon.evs[item.clears] = 0;
      befriend(mon, [10, 5, 2]);
    } else {
      const before = mon.evs[item.stat];
      addEvs(mon, mon.evs.map((_, i) => i === item.stat ? 10 : 0), 100);
      if (mon.evs[item.stat] === before) return false;
      befriend(mon, [5, 3, 2]);
    }
    spend(r, key);
  });
  return { roster: next, evolved: ctx.evolved };
}
export const takeItem = (roster, id) => edit(roster, (r) => {
  const mon = r.mons[id];
  if (!mon?.item) return false;
  r.items[mon.item] = (r.items[mon.item] ?? 0) + 1;
  mon.item = null;
});

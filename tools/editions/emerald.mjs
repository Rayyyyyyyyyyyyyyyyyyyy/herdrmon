// Where Emerald's art comes from in the pokeemerald decompilation.
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { gunzipSync } from "node:zlib";
import ed, { speciesOf } from "../../mods/herdrmon/editions/emerald.js";
import { isWaterMon } from "../../mods/herdrmon/editions/pokedex.js";
import { isTerrainTile } from "../../mods/herdrmon/scene-choreography.js";
import { BALL_WEIGHTS } from "../../mods/herdrmon/balls.js";
import { GUIDE } from "../../mods/herdrmon/story.js";

const P = "graphics/object_events/pics";
const story = [GUIDE.look];
const people = [...new Set([...ed.trainers, ...ed.townsfolk, ...story, "hiker", "scientist_1", "artist", "fisherman", "sailor", "cameraman", "nurse", "steven", "prof_birch", "archie", "maxie", "swimmer_m", "swimmer_f"])];
const where = { brendan: `${P}/people/brendan/walking.png`, may: `${P}/people/may/walking.png`, archie: `${P}/people/team_aqua/archie.png`, maxie: `${P}/people/team_magma/maxie.png`,
  aqua_member_m: `${P}/people/team_aqua/aqua_member_m.png`, aqua_member_f: `${P}/people/team_aqua/aqua_member_f.png` };
const leaders = [...new Set([...ed.towns, ...ed.locations].flatMap((entry) => [entry.leader, entry.coLeader]).filter(Boolean))];
for (const leader of leaders) where[leader] = `${P}/people/gym_leaders/${leader}.png`;
const walkers = Object.fromEntries([...people, ...leaders].map((k) => [k, where[k] ?? `${P}/people/${k}.png`]));

export const SURF_RATES = [60, 30, 5, 4, 1];
export const encounterMapOf = (entry) => entry.encounterMap ?? entry.layout.replace(/^LAYOUT_/, "MAP_");

export function readWaterWild(source, entries = [...ed.towns, ...ed.locations]) {
  const headers = source.wild_encounter_groups?.find(({ label, for_maps }) => label === "gWildMonHeaders" && for_maps);
  const rates = headers?.fields?.find(({ type }) => type === "water_mons")?.encounter_rates;
  if (!Array.isArray(headers?.encounters) || String(rates) !== String(SURF_RATES)) {
    throw new Error("wild_encounters.json: invalid gWildMonHeaders water fields");
  }
  const required = new Set(entries.map(encounterMapOf));
  const byMap = new Map();
  for (const { map, water_mons: water } of headers.encounters) {
    if (!required.has(map) || !water) continue;
    if (!Array.isArray(water.mons) || water.mons.length !== SURF_RATES.length || byMap.has(map)) {
      throw new Error(`invalid water encounter table: ${map}`);
    }
    const slots = water.mons.map(({ species: symbol, min_level: min, max_level: max }, i) => {
      const species = String(symbol).replace(/^SPECIES_/, "").toLowerCase();
      if (!isWaterMon(species) || !Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min || max > 100) {
        throw new Error(`invalid water encounter slot: ${map}[${i}] ${symbol}`);
      }
      return { species, min, max, rate: SURF_RATES[i] };
    });
    byMap.set(map, { slots });
  }
  return byMap;
}

export function sparseMapPaths(layouts, edition = ed) {
  const byId = new Map((layouts ?? []).map((layout) => [layout.id, layout]));
  const paths = new Set();
  for (const entry of [...(edition.towns ?? []), ...(edition.locations ?? [])]) {
    const layout = byId.get(entry.layout);
    if (!layout) throw new Error(`layout metadata not found: ${entry.layout}`);
    for (const file of [layout.blockdata_filepath, layout.border_filepath]) {
      if (!file) throw new Error(`layout path missing for ${entry.layout}`);
      paths.add(`/${String(file).replace(/\/[^/]+$/, "")}/`);
    }
  }
  return [...paths];
}

export function assertRequiredMapWalks(manifest, edition = ed) {
  const strictScenes = Number(manifest?.sceneVer) >= 2;
  for (const [bucket, entries] of [["towns", edition.towns ?? []], ["locations", edition.locations ?? []]]) {
    for (const entry of entries) {
      const map = manifest?.[bucket]?.[entry.key];
      if (!map) throw new Error(`baked map missing: ${bucket}.${entry.key}`);
      if (!Array.isArray(map.walk) || map.walk.length === 0) {
        throw new Error(`baked map walk component is empty: ${bucket}.${entry.key}`);
      }
      if (!strictScenes || !entry.scene) continue;
      if (map.scene?.kind !== entry.scene.kind) {
        throw new Error(`compiled scene missing: ${bucket}.${entry.key}.${entry.scene.kind}`);
      }
      const walk = new Set(map.walk.map(([x, y]) => `${x},${y}`));
      for (const name of Object.keys(entry.scene.anchors ?? {})) {
        if (!map.scene.anchors?.[name]) {
          throw new Error(`compiled scene anchor missing: ${bucket}.${entry.key}.${name}`);
        }
      }
      for (const [name, anchor] of Object.entries(map.scene.anchors ?? {})) {
        if (!walk.has(`${anchor.x},${anchor.y}`)) {
          throw new Error(`compiled scene anchor is not walkable: ${bucket}.${entry.key}.${name}`);
        }
      }
      for (const name of Object.keys(entry.scene.terrainAnchors ?? {})) {
        if (!map.scene.terrainAnchors?.[name]) {
          throw new Error(`compiled scene terrain anchor missing: ${bucket}.${entry.key}.${name}`);
        }
      }
      for (const [name, anchor] of Object.entries(map.scene.terrainAnchors ?? {})) {
        if (!isTerrainTile(map, anchor.terrain, anchor)) {
          throw new Error(`compiled scene anchor is not ${anchor.terrain}: ${bucket}.${entry.key}.${name}`);
        }
      }
      for (const name of Object.keys(entry.scene.zones ?? {})) {
        if (!map.scene.zones?.[name]) {
          throw new Error(`compiled scene zone missing: ${bucket}.${entry.key}.${name}`);
        }
      }
      for (const [name, zone] of Object.entries(map.scene.zones ?? {})) {
        const min = entry.scene.zones?.[name]?.min ?? 1;
        if (!Array.isArray(zone) || zone.length < min || zone.some(({ x, y }) => !walk.has(`${x},${y}`))) {
          throw new Error(`compiled scene zone is invalid: ${bucket}.${entry.key}.${name}`);
        }
      }
      for (const name of Object.keys(entry.scene.effects ?? {})) {
        if (!map.scene.effects?.[name]) {
          throw new Error(`compiled scene effect missing: ${bucket}.${entry.key}.${name}`);
        }
      }
      for (const [name, effectSpec] of Object.entries(map.scene.effects ?? {})) {
        if (!walk.has(`${effectSpec.base?.x},${effectSpec.base?.y}`)) {
          throw new Error(`compiled scene effect anchor is not walkable: ${bucket}.${entry.key}.${name}`);
        }
      }
    }
  }
  return true;
}

// Every move's animation as tools/move-films recorded it, and the pictures it needs.
export const readFilms = () => JSON.parse(gunzipSync(readFileSync(new URL("./emerald-films.json.gz", import.meta.url))));
// Rayquaza's cutscene as tools/ray-scene recorded it (see lib/ray-scene.mjs).
export const readRayScene = () => JSON.parse(gunzipSync(readFileSync(new URL("./emerald-ray-scene.json.gz", import.meta.url))));
const films = readFilms(), ANIMS = "graphics/battle_anims";
// Who waits in the League, in its order.
const TRAINER_ART = { ...Object.fromEntries(["roxanne", "brawly", "wattson", "flannery", "norman", "winona", "tate_and_liza", "juan"].map((key) => [key, `leader_${key}`])),
  ...Object.fromEntries(["sidney", "phoebe", "glacia", "drake"].map((key) => [key, `elite_four_${key}`])), wallace: "champion_wallace" };
// Battle backgrounds: the folder and, where it isn't the folder's own, the palette. Gym leaders share one hall.
const SCENES = { tall_grass: ["tall_grass"], water: ["water"], leader: ["building", "leader"],
  ...Object.fromEntries(["sidney", "phoebe", "glacia", "drake", "wallace"].map((key) => [key, ["stadium", key]])) };

// The summary screen: the tilemaps of each page, one over the other, and each type's plate with the palette it is in
// (sMoveTypeToOamPaletteNum in src/pokemon_summary_screen.c).
const SUMMARY = {
  dir: "graphics/summary_screen",
  pages: { info: ["page_info"], skills: ["page_info", "page_skills"], moves: ["page_info", "page_battle_moves"], egg: ["page_info_egg"] },
  types: { ...Object.fromEntries([["normal", "ground", "rock", "steel", "fire", "electric", "dark"], ["flying", "poison", "ghost", "water", "psychic", "ice"], ["bug", "grass", "dragon"]]
    .flatMap((types, n) => types.map((type) => [type, [type, n + 1]]))), fighting: ["fight", 1] },
};

export default {
  ...ed,
  decomp: {
    name: "pokeemerald",
    url: "https://github.com/pret/pokeemerald",
    revision: "3dfc6a03000c10c66923850a0e8b38539349a284",
    paths: [
      "/data/layouts/layouts.json",
      "/data/tilesets/primary/general/", "/data/tilesets/primary/building/", "/data/tilesets/secondary/",
      "!/data/tilesets/**/anim/",
      "/src/data/object_events/", "/src/data/wild_encounters.json", "/src/data/field_effects/", "/src/event_object_movement.c", "/src/pokemon_icon.c",
      `/${P}/people/`, `/${P}/pokemon/`, "/graphics/object_events/palettes/",
      "/graphics/pokemon/", "!/graphics/pokemon/**/footprint.png",
      "!/graphics/pokemon/unown/[b-z]/**", "!/graphics/pokemon/unown/*_mark/**",
      "/graphics/text_window/", "/graphics/field_effects/pics/", "/graphics/balls/", "/graphics/battle_anims/sprites/particles.png",
      "/graphics/bag/bag_male.png", "/graphics/bag/bag.pal", "/graphics/items/icons/", "/graphics/items/icon_palettes/",
      "/graphics/pokemon_storage/wallpapers/", "!/graphics/pokemon_storage/wallpapers/icons/",
      "/graphics/pokemon_storage/hand_cursor.png", "/graphics/rayquaza_scene/",
      ...new Set(Object.values(SCENES).map(([dir]) => `/graphics/battle_environment/${dir}/`)),
      ...new Set([...Object.values(films.pics).flat(2), ...films.backs.flat()].filter(Boolean).map((file) => posix.normalize(`/${ANIMS}/${file}`))),
      ...Object.values(TRAINER_ART).map((name) => `/graphics/trainers/front_pics/${name}.png`),
      ...["healthbox_singles_opponent", "healthbox_singles_player", "hpbar"].map((name) => `/graphics/battle_interface/${name}.png`),
      ...["textbox.png", "textbox_0.pal", "textbox_1.pal", "textbox_map.bin"].map((name) => `/graphics/battle_interface/${name}`),
      "/graphics/party_menu/", ...["menu.png", "menu.bin", "menu_male.pal"].map((name) => `/graphics/bag/${name}`),
      ...["tiles.png", ...Object.values(SUMMARY.pages).flat().map((name) => `${name}.bin`)].map((name) => `/${SUMMARY.dir}/${name}`),
      ...[...Object.values(SUMMARY.types).map(([name]) => `${name}.png`), "move_types_1.pal", "move_types_2.pal", "move_types_3.pal"].map((name) => `/graphics/types/${name}`),
    ],
  },
  // The song behind each soundtrack track, in the tracklist's order (tools/build-music.mjs).
  songs: `intro intro_battle title route122 encounter_interviewer littleroot encounter_may help vs_wild victory_wild
    caught route101 birch_lab oldale poke_center encounter_male encounter_female vs_trainer victory_trainer petalburg
    follow_me route104 petalburg_woods encounter_aqua vs_aqua_magma victory_aqua_magma rustboro school gym vs_gym_leader
    victory_gym_leader sailing dewford encounter_girl slateport oceanic_museum b_tower_rs route110 trick_house cycling
    game_corner roulette verdanturf route113 encounter_twins fallarbor cave_of_origin encounter_hiker cable_car mt_chimney
    route111 surf route119 fortree route120 safari_zone encounter_rich lilycove lilycove_museum encounter_brendan
    vs_rival evolution contest_lobby contest contest_results contest_winner poke_mart mt_pyre encounter_suspicious encounter_intense
    mt_pyre_exterior aqua_magma_hideout awaken_legend encounter_magma vs_aqua_magma_leader weather_groudon abnormal_weather underwater sootopolis rayquaza_appears
    vs_kyogre_groudon encounter_swimmer ever_grande sealed_chamber vs_regi abandoned_ship victory_road encounter_cool encounter_elite_four vs_elite_four
    encounter_champion vs_champion victory_league hall_of_fame hall_of_fame_room credits end b_frontier b_tower b_dome_lobby
    b_dome b_factory b_pike b_arena b_palace b_pyramid b_pyramid_top vs_frontier_brain littleroot_test`.trim().split(/\s+/).map((name) => `mus_${name}`),
  moveSounds: () => JSON.parse(readFileSync(new URL("./emerald-move-sounds.json", import.meta.url), "utf8")),
  // The mod's sound effects (sfx.js): [song, seconds in, loudness] each, in step with balls.js for the throws.
  sounds: {
    catch: [["se_ball_throw", 0], ["se_ball_open", 0.2], ["se_ball_bounce_1", 0.6, 0.6], ["se_ball_bounce_1", 1, 0.6], ["se_ball_bounce_1", 1.4, 0.6], ["se_rg_ball_click", 1.8], ["mus_rg_caught_intro", 2.2, 0.8]],
    escape: [["se_ball_throw", 0], ["se_ball_open", 0.2], ["se_ball_bounce_1", 0.6, 0.6], ["se_ball_bounce_1", 1, 0.6], ["se_ball_open", 1.4]],
    hit: [["se_effective", 0]], strong: [["se_super_effective", 0]], weak: [["se_not_effective", 0]],
    badge: [["mus_obtain_badge", 0]], evolved: [["mus_evolved", 0]],
  },
  // Tall grass for `plant` in `locations`: the share of the land that is wild with it, the metatiles of the grass and of the plain
  // ground it is drawn on, and those that never get any: stairs and a doorstep.
  tallGrass: { share: 0.7, tile: 13, ground: 1, never: [9, 175, 207, 211] },
  surfVariants: {
    encounters: "src/data/wild_encounters.json",
    pools: { towns: ["petalburg", "dewford", "slateport", "pacifidlog"], locations: ["route117", "legends"] },
    faces: { down: [0], up: [2], left: [4], right: ["flip", 4], mount_down: [1], mount_up: [3], mount_left: [5], mount_right: ["flip", 5] },
    blob: { file: "graphics/field_effects/pics/surf_blob.png", faces: { down: [0], up: [1], left: [2], right: ["flip", 2] } },
  },
  sparseMapPaths: (layouts) => sparseMapPaths(layouts, ed),
  walkers,
  story,
  balls: Object.fromEntries(Object.keys(BALL_WEIGHTS).map((ball) => [ball, `graphics/balls/${ball}.png`])),
  ballFrame: { w: 16, h: 16, closed: 0, half: 1, open: 2 },
  // Bag screen (Files / Changes "Bag" styles): the Bag sprite sheet and item icons recoloured with
  // their own palettes. [icon, palette] per baked key.
  bag: { sheet: "graphics/bag/bag_male.png", pal: "graphics/bag/bag.pal", frame: 64 },
  egg: "graphics/pokemon/egg/icon.png",
  summary: SUMMARY,
  // The battle scenes (battle-scene.js): backgrounds, move animations, and the trainers' portraits.
  // The Badge case behind the terminals: Hoenn's eight Badges, which the game itself has only in grey, 16 px wide.
  // And the Linking Cord, an item of later games: [picture, the square of it to keep].
  sprites: { url: "https://raw.githubusercontent.com/PokeAPI/sprites/d7b009d97244ac1454f6ef44ed808ad5b9f8edab/sprites",
    badges: [17, 18, 19, 20, 21, 22, 23, 24].map((n) => `badges/${n}`), items: { link_cable: ["items/linking-cord", 22, 22, 84], gold_bottle_cap: ["items/gold-bottle-cap", 5, 5, 20] } },
  battle: { dir: "graphics/battle_environment", scenes: SCENES, anims: ANIMS, films: readFilms, trainers: TRAINER_ART },
  rayScene: readRayScene,
  // PC Boxes: Emerald's sixteen standard wallpapers (in the game's default box order) and the hand.
  // [frame, bg] tile counts are graphics_file_rules.mk's -num_tiles (null keeps the whole sheet).
  pc: {
    dir: "graphics/pokemon_storage/wallpapers",
    wallpapers: {
      forest: [55, null], city: [52, null], desert: [null, null], savanna: [45, 23],
      crag: [49, null], volcano: [56, null], snow: [57, null], cave: [55, null],
      beach: [46, 23], seafloor: [54, null], river: [51, 11], sky: [45, null],
      polkadot: [54, null], pokecenter: [35, null], machine: [33, null], plain: [18, null],
    },
    hand: { sheet: "graphics/pokemon_storage/hand_cursor.png", frame: 32 },
  },
  items: Object.fromEntries([
    ["potion"], ["poke_ball"], ["escape_rope"], ["full_heal"], ["tm_case"],
    ["super_potion", "potion"], ["hyper_potion", "potion"], ["revive"], ["elixir", "ether"],
    ...["normal", "fire", "water", "grass", "electric", "psychic", "ice", "dragon", "dark", "steel", "rock", "ground", "poison", "fighting", "flying", "ghost"]
      .map((type) => [`tm_${type}`, "tm", `${type}_tm_hm`]),
    // What you can own (ITEMS in roster.js).
    ...["protein", "iron", "carbos", "calcium", "zinc"].map((key) => [key, "vitamin"]), ["pokeblock", "pokeblock_case", "pokeblock_case"],
    ...["rare_candy", "hp_up", "fire_stone", "water_stone", "thunder_stone", "leaf_stone", "moon_stone", "sun_stone", "exp_share", "lucky_egg", "macho_brace",
      "soothe_bell", "everstone", "kings_rock", "metal_coat", "dragon_scale", "up_grade", "deep_sea_tooth", "deep_sea_scale", "master_ball",
      ...["pomeg", "kelpsy", "qualot", "tamato", "hondew", "grepa"].map((name) => `${name}_berry`), "berry_juice", "bright_powder", "quick_claw", "choice_band", "silver_powder", "soul_dew", "focus_band", "scope_lens", "leftovers", "light_ball", "soft_sand", "hard_stone", "miracle_seed",
      "magnet", "mystic_water", "sharp_beak", "poison_barb", "never_melt_ice", "spell_tag", "twisted_spoon", "charcoal", "dragon_fang", "silk_scarf",
      "sea_incense", "lax_incense", "lucky_punch", "metal_powder", "thick_club", "stick"].map((key) => [key]),
    ["white_herb", "in_battle_herb"], ["mental_herb", "in_battle_herb"], ["shell_bell", "shell_bell", "shell"],
    ...["black_glasses", "black_belt"].map((key) => [key, key, "black_type_enhancing_item"]),
  ].map(([key, icon = key, palette = key]) => [key, [`graphics/items/icons/${icon}.png`, `graphics/items/icon_palettes/${palette}.pal`]])),
  ballOpen: "graphics/balls/open.png",
  // The fourth particle: the stars of a catch (MakeCaptureStars in battle_anim_throw.c).
  caughtStar: { file: "graphics/battle_anims/sprites/particles.png", frame: 3 },
  // Bigger overworld sprites: [file, frame width, frame height, optional facing metadata].
  bigWalkers: {
    rayquaza: [`${P}/pokemon/rayquaza.png`, 64, 64],
    kyogre: [`${P}/pokemon/kyogre.png`, 32, 32, { faces: { down: [0, 1], up: [0, 1], left: [2, 3], right: ["flip", 2, 3] } }],
    groudon: [`${P}/pokemon/groudon.png`, 32, 32, { faces: { down: [0, 1], up: [0, 1], left: [2, 3], right: ["flip", 2, 3] } }],
    wingull: [`${P}/pokemon/wingull.png`, 16, 16],
  },
  // Field effects: [file, frame width].
  effects: {
    exclamation: ["graphics/field_effects/pics/emotion_exclamation.png", 16],
    question: ["graphics/field_effects/pics/emotion_question.png", 16],
    heart: ["graphics/field_effects/pics/emotion_heart.png", 16],
    tall_grass: ["graphics/field_effects/pics/tall_grass.png", 16],
    water_surfacing: ["graphics/field_effects/pics/water_surfacing.png", 16],
    ripple: ["graphics/field_effects/pics/ripple.png", 16],
    sparkle: ["graphics/field_effects/pics/sparkle.png", 16],
    pokeball_glow: ["graphics/field_effects/pics/pokeball_glow.png", 8],
    fly_bird: ["graphics/field_effects/pics/bird.png", 32],
  },
  // Player trainer (Brendan / May): walking + running sheets in Red, Green, and Blue outfits,
  // plus type-colored Running Shoes overlays for non-Fire/Grass/Water Pokémon.
  playerVariants: {
    brendan: {
      walk: `${P}/people/brendan/walking.png`,
      run: `${P}/people/brendan/running.png`,
      surf: `${P}/people/brendan/surfing.png`,
      palRed: "graphics/object_events/palettes/ruby_sapphire_brendan.pal",
      palBase: "graphics/object_events/palettes/brendan.pal",
    },
    may: {
      walk: `${P}/people/may/walking.png`,
      run: `${P}/people/may/running.png`,
      surf: `${P}/people/may/surfing.png`,
      palRed: "graphics/object_events/palettes/ruby_sapphire_may.pal",
      palBase: "graphics/object_events/palettes/may.pal",
    },
  },
  shoePalettes: {
    normal: [[216, 208, 176], [152, 144, 112]],
    fighting: [[208, 64, 48], [144, 36, 24]],
    flying: [[168, 144, 240], [112, 88, 184]],
    poison: [[184, 80, 184], [128, 48, 136]],
    ground: [[224, 192, 104], [168, 136, 56]],
    rock: [[184, 160, 56], [128, 112, 32]],
    bug: [[168, 184, 32], [112, 128, 16]],
    ghost: [[144, 104, 192], [88, 64, 136]],
    steel: [[184, 184, 208], [120, 120, 152]],
    electric: [[248, 208, 48], [184, 136, 16]],
    psychic: [[248, 88, 136], [184, 48, 96]],
    ice: [[136, 224, 240], [72, 168, 192]],
    dragon: [[128, 80, 248], [80, 40, 184]],
    dark: [[104, 88, 80], [64, 52, 48]],
  },
  species: () => speciesOf(ed),
};

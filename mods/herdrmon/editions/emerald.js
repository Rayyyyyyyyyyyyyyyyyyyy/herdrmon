// Pokémon Emerald: Hoenn. Everything an edition decides, as plain data: the build script reads it
// to know which art to bake, the mod reads it to cast the scene. Another edition (Crystal, Red…)
// is another file with the same shape.

import { POKEDEX, EVOLUTIONS } from "./pokedex.js";

export const MAIN_AGENTS = ["claude", "codex", "cursor", "opencode", "antigravity", "copilot", "amp", "pi", "grok"];

export default {
  key: "emerald",
  title: "EMERALD",
  region: "豐緣",
  money: "₽",
  pokedex: POKEDEX,
  evolutions: EVOLUTIONS,
  mainAgents: MAIN_AGENTS,

  // Spaces become towns, in the order Herdr first sees them (a space keeps its town).
  // The field shows `route`, the wild road beside the town; the town map is the fallback.
  towns: [
    { key: "littleroot", name: "未白鎮", layout: "LAYOUT_LITTLEROOT_TOWN", route: "route103" },
    { key: "oldale", name: "古玫鎮", layout: "LAYOUT_OLDALE_TOWN", route: "route103" },
    { key: "petalburg", name: "橙華市", layout: "LAYOUT_PETALBURG_CITY", route: "route104", leader: "norman" },
    { key: "rustboro", name: "卡那茲市", layout: "LAYOUT_RUSTBORO_CITY", route: "route104_north", leader: "roxanne" },
    { key: "dewford", name: "武鬥鎮", layout: "LAYOUT_DEWFORD_TOWN", route: "route109", leader: "brawly" },
    { key: "slateport", name: "凱那市", layout: "LAYOUT_SLATEPORT_CITY", route: "route109", steps: [[18, 7], [18, 8]] }, // under the arch
    { key: "mauville", name: "紫堇市", layout: "LAYOUT_MAUVILLE_CITY", route: "route118", leader: "wattson" },
    { key: "verdanturf", name: "綠茵鎮", layout: "LAYOUT_VERDANTURF_TOWN", route: "route117_field" },
    { key: "fallarbor", name: "秋葉鎮", layout: "LAYOUT_FALLARBOR_TOWN", route: "route114" },
    { key: "lavaridge", name: "釜炎鎮", layout: "LAYOUT_LAVARIDGE_TOWN", route: "route111", leader: "flannery" },
    { key: "fortree", name: "茵鬱市", layout: "LAYOUT_FORTREE_CITY", route: "route120", leader: "winona" },
    { key: "pacifidlog", name: "暮水鎮", layout: "LAYOUT_PACIFIDLOG_TOWN", route: "route127" },
  ],

  // Which maps lead to which, both ways: [map, side of it, tile?] at each end. Without a tile it is all the land and water
  // on that side; a tile is counted from the corner of the `crop`, like `scene.anchors`. The roads are one ring, joined
  // where the game has towns, caves and roads between them, and the Safari Zone is a way out of it.
  links: [
    [["route103", "down"], ["route104", "right"]],
    [["route104", "up"], ["route104_north", "down"]],
    [["route104_north", "up"], ["route115", "down"]],
    [["route115", "up"], ["route114", "down"]],
    [["route114", "right"], ["route111", "left"]],
    [["route111", "down"], ["route117_field", "up"]],
    [["route117_field", "right"], ["route118", "left"]],
    [["route118", "up"], ["route120", "down"]],
    [["route120", "right"], ["route127", "left"]],
    [["route127", "down"], ["route109", "right"]],
    [["route109", "up"], ["route103", "right"]],
    [["route120", "up"], ["safari_southeast", "down"]],
    [["safari_southeast", "left"], ["safari_northwest", "right"]],
  ],

  // Cities of Hoenn without a space or a map of their own.
  cities: { mossdeep: "綠嶺市", sootopolis: "琉璃市", ever_grande: "彩悠市" },

  // Activity and interaction locations. These are independent of stable space→town assignment.
  locations: [
    { key: "route117", name: "117 號道路 · 培育屋", layout: "LAYOUT_ROUTE117", encounterMap: "MAP_ROUTE117" },
    // The wild maps: each `crop` is the largest stretch of the layout in one piece that is at least half tall grass, deep
    // sand, cave floor and open water, with 80 tiles of land or more (docs/wild-maps-spec.md). `walkOn` adds ground for one map,
    // `steps` single tiles, counted from the corner of the `crop`; `shores` keeps the land on both sides of the water.
    // `plant` adds tall grass until 70% of the land is wild, but not on the metatiles it lists: bridges and doorsteps.
    { key: "route103", name: "103 號道路", layout: "LAYOUT_ROUTE103", crop: [0, 5, 49, 10], shores: true, plant: [] },
    { key: "route104", name: "104 號道路", layout: "LAYOUT_ROUTE104", crop: [7, 54, 23, 26], plant: [] },
    { key: "route104_north", name: "104 號道路 · 北側", layout: "LAYOUT_ROUTE104", crop: [2, 6, 36, 16], shores: true, walkOn: [43], plant: [836, 838, 839, 844, 846, 847, 848, 849] }, // the bridge (43)
    { key: "route111", name: "111 號道路", layout: "LAYOUT_ROUTE111", crop: [14, 39, 23, 46], walkOn: [6] }, // deep sand (6)
    { key: "route114", name: "114 號道路", layout: "LAYOUT_ROUTE114", crop: [7, 13, 26, 25], walkOn: [12], steps: [[18, 20], [19, 20], [20, 20], [21, 20], [22, 20]], plant: [659, 704, 705, 712, 713] }, // hilltops (12); the bridge stays bare
    { key: "route115", name: "115 號道路", layout: "LAYOUT_ROUTE115", crop: [2, 32, 15, 44], shores: true, walkOn: [12], plant: [] },
    // Route 117 above is the Day Care's, and all of it.
    { key: "route117_field", name: "117 號道路", layout: "LAYOUT_ROUTE117", encounterMap: "MAP_ROUTE117", crop: [17, 8, 15, 10], plant: [] },
    { key: "route118", name: "118 號道路", layout: "LAYOUT_ROUTE118", crop: [13, 6, 29, 12], shores: true, plant: [] },
    { key: "route120", name: "120 號道路", layout: "LAYOUT_ROUTE120", crop: [16, 38, 24, 22] },
    // Water routes: no land Pokémon of their own, so no trainers either. Shallow water (23) lies between the land and the sea.
    { key: "route109", name: "109 號水路", layout: "LAYOUT_ROUTE109", crop: [0, 0, 37, 60] },
    { key: "route127", name: "127 號水路", layout: "LAYOUT_ROUTE127", walkOn: [23] },
    // The Safari Zone: its own Pokémon, but no trainers (`safari`).
    { key: "safari_southeast", name: "狩獵地帶 · 東南區", layout: "LAYOUT_SAFARI_ZONE_SOUTHEAST", safari: true, crop: [14, 19, 19, 18], plant: [792] },
    { key: "safari_northwest", name: "狩獵地帶 · 西北區", layout: "LAYOUT_SAFARI_ZONE_NORTHWEST", safari: true, crop: [21, 6, 17, 14], plant: [792] },
    {
      key: "gym",
      name: "卡那茲道館",
      layout: "LAYOUT_RUSTBORO_CITY_GYM",
      town: "rustboro",
      leader: "roxanne",
      compact: true,
      interior: true,
      scene: {
        kind: "gym",
        choreography: true,
        allowEncounters: false,
        // Local map coordinates: Roxanne's pinned object and the adjacent platform floor.
        anchors: { leader: [5, 2], player: [5, 3], partner: [4, 3], entrance: [5, 18] },
        unique: ["leader", "player", "partner", "entrance"],
      },
    },
    {
      key: "gym_petalburg",
      name: "橙華道館",
      layout: "LAYOUT_PETALBURG_CITY_GYM",
      town: "petalburg",
      leader: "norman",
      compact: true,
      interior: true,
      crop: [0, 0, 9, 8],
      walkFrom: [4, 2],
      scene: {
        kind: "gym",
        choreography: true,
        allowEncounters: false,
        anchors: { leader: [4, 2], player: [4, 3], partner: [3, 3], entrance: [4, 7] },
        unique: ["leader", "player", "partner", "entrance"],
      },
    },
    {
      key: "gym_dewford",
      name: "武鬥道館",
      layout: "LAYOUT_DEWFORD_TOWN_GYM",
      town: "dewford",
      leader: "brawly",
      compact: true,
      interior: true,
      walkFrom: [4, 3],
      scene: {
        kind: "gym",
        choreography: true,
        allowEncounters: false,
        anchors: { leader: [4, 3], player: [4, 4], partner: [3, 4], entrance: [5, 5] },
        unique: ["leader", "player", "partner", "entrance"],
      },
    },
    {
      key: "gym_mauville",
      name: "紫堇道館",
      layout: "LAYOUT_MAUVILLE_CITY_GYM",
      town: "mauville",
      leader: "wattson",
      compact: true,
      interior: true,
      walkFrom: [5, 2],
      scene: {
        kind: "gym",
        choreography: true,
        allowEncounters: false,
        anchors: { leader: [5, 2], player: [5, 3], partner: [4, 3], entrance: [5, 5] },
        unique: ["leader", "player", "partner", "entrance"],
      },
    },
    {
      key: "gym_lavaridge",
      name: "釜炎道館",
      layout: "LAYOUT_LAVARIDGE_TOWN_GYM_1F",
      town: "lavaridge",
      leader: "flannery",
      compact: true,
      interior: true,
      walkFrom: [13, 9],
      scene: {
        kind: "gym",
        choreography: true,
        allowEncounters: false,
        anchors: { leader: [13, 9], player: [13, 10], partner: [12, 10], entrance: [13, 12] },
        unique: ["leader", "player", "partner", "entrance"],
      },
    },
    {
      key: "gym_fortree",
      name: "茵鬱道館",
      layout: "LAYOUT_FORTREE_CITY_GYM",
      town: "fortree",
      leader: "winona",
      compact: true,
      interior: true,
      walkFrom: [15, 2],
      scene: {
        kind: "gym",
        choreography: true,
        allowEncounters: false,
        anchors: { leader: [15, 2], player: [15, 3], partner: [14, 3], entrance: [15, 5] },
        unique: ["leader", "player", "partner", "entrance"],
      },
    },
    {
      key: "gym_mossdeep",
      name: "綠嶺道館",
      layout: "LAYOUT_MOSSDEEP_CITY_GYM",
      town: "mossdeep",
      leader: "tate",
      coLeader: "liza",
      compact: true,
      interior: true,
      walkFrom: [23, 8],
      scene: {
        kind: "gym",
        choreography: true,
        allowEncounters: false,
        anchors: { leader: [23, 8], coLeader: [24, 8], player: [23, 9], partner: [22, 9], entrance: [21, 8] },
        visualOffsets: { leader: [0, -64], coLeader: [0, -64] },
        unique: ["leader", "player", "partner", "entrance", "coLeader"],
      },
    },
    {
      key: "gym_sootopolis",
      name: "琉璃道館",
      layout: "LAYOUT_SOOTOPOLIS_CITY_GYM_1F",
      town: "sootopolis",
      leader: "juan",
      compact: true,
      interior: true,
      walkFrom: [8, 2],
      scene: {
        kind: "gym",
        choreography: true,
        allowEncounters: false,
        anchors: { leader: [8, 2], player: [8, 3], partner: [7, 3], entrance: [11, 3] },
        unique: ["leader", "player", "partner", "entrance"],
      },
    },
    {
      key: "center",
      name: "寶可夢中心",
      layout: "LAYOUT_POKEMON_CENTER_1F",
      compact: true,
      interior: true,
      scene: {
        kind: "center",
        choreography: true,
        allowEncounters: false,
        // Actors derive from the first floor tile in front of the counter; Nurse Joy is offset
        // visually back to her pinned post while keeping her logical base collision-safe.
        anchors: { nurse: [7, 4], partner: [6, 5], player: [8, 5], machineBase: [7, 4], entrance: [7, 7] },
        unique: ["nurse", "partner", "player", "entrance"],
        visualOffsets: { nurse: [0, -64] },
        effects: {
          machineBalls: {
            base: "machineBase",
            baseLocal: [7.5, 4.5],
            offsets: [[-3, -1.9], [-2.25, -1.9], [-1.5, -1.9], [-0.75, -1.9], [0, -1.9], [0.75, -1.9]],
            visualRect: [4, 2, 5, 2],
          },
        },
      },
    },
    {
      key: "house",
      name: "休息小屋",
      layout: "LAYOUT_HOUSE_WITH_BED",
      compact: true,
      interior: true,
      scene: {
        kind: "house",
        choreography: true,
        allowEncounters: false,
        anchors: { player: [4, 6], entrance: [5, 7] },
        unique: ["player", "entrance"],
        zones: {
          rest: { rect: [0, 2, 3, 6], min: 5 },
          roam: { rect: [3, 2, 7, 6], min: 30 },
        },
      },
    },
    {
      key: "lab",
      name: "小田卷博士研究所",
      layout: "LAYOUT_LITTLEROOT_TOWN_PROFESSOR_BIRCHS_LAB",
      compact: true,
      interior: true,
      scene: { kind: "lab", allowEncounters: false, anchors: { entrance: [6, 11] } },
    },
    {
      key: "mart",
      name: "友好商店",
      layout: "LAYOUT_MART",
      compact: true,
      interior: true,
      scene: { kind: "mart", allowEncounters: false, anchors: { entrance: [5, 7] } },
    },
    {
      key: "arena",
      name: "對戰競技場",
      layout: "LAYOUT_BATTLE_FRONTIER_BATTLE_ARENA_BATTLE_ROOM",
      compact: true,
      interior: true,
      scene: {
        kind: "arena",
        choreography: true,
        allowEncounters: false,
        anchors: { entrance: [8, 10] },
        zones: {
          player: { rect: [0, 3, 2, 8], min: 16 },
          focused: { rect: [2, 3, 5, 8], min: 40 },
          neutral: { rect: [7, 3, 3, 8], min: 24 },
          opposing: { rect: [10, 3, 5, 8], min: 40 },
        },
      },
    },
    {
      key: "arena_dome",
      name: "對戰巨蛋",
      layout: "LAYOUT_BATTLE_FRONTIER_BATTLE_DOME_BATTLE_ROOM",
      compact: true,
      interior: true,
      scene: {
        kind: "arena",
        choreography: true,
        allowEncounters: false,
        anchors: { entrance: [10, 9] },
        zones: {
          player: { rect: [0, 3, 2, 7], min: 14 },
          focused: { rect: [2, 3, 6, 7], min: 40 },
          neutral: { rect: [8, 5, 4, 5], min: 20 },
          opposing: { rect: [12, 3, 6, 7], min: 42 },
        },
      },
    },
    {
      key: "arena_factory",
      name: "對戰工廠",
      layout: "LAYOUT_BATTLE_FRONTIER_BATTLE_FACTORY_BATTLE_ROOM",
      compact: true,
      interior: true,
      scene: {
        kind: "arena",
        choreography: true,
        allowEncounters: false,
        anchors: { entrance: [6, 1] },
        zones: {
          player: { rect: [0, 3, 1, 9], min: 9 },
          focused: { rect: [1, 3, 4, 9], min: 36 },
          neutral: { rect: [5, 3, 3, 9], min: 27 },
          opposing: { rect: [8, 3, 5, 9], min: 45 },
        },
      },
    },
    {
      key: "arena_tower",
      name: "對戰塔",
      layout: "LAYOUT_BATTLE_FRONTIER_BATTLE_TOWER_BATTLE_ROOM",
      compact: true,
      interior: true,
      scene: {
        kind: "arena",
        choreography: true,
        allowEncounters: false,
        anchors: { entrance: [3, 8] },
        zones: {
          player: { rect: [0, 3, 1, 4], min: 4 },
          focused: { rect: [1, 2, 3, 6], min: 18 },
          neutral: { rect: [4, 2, 2, 6], min: 12 },
          opposing: { rect: [6, 2, 3, 6], min: 18 },
        },
      },
    },
    {
      key: "legends",
      encounterMap: "MAP_SOOTOPOLIS_CITY",
      name: "琉璃市 · 傳說",
      layout: "LAYOUT_SOOTOPOLIS_CITY_LEGENDS_BATTLE",
      compact: true,
      scene: {
        kind: "legends",
        choreography: true,
        allowEncounters: false,
        // Canonical Emerald object-event staging from SootopolisCity/map.json. Kyogre's event
        // base (34,44) is a blocked 2×2 shadow, so collision validation uses the water immediately
        // above it and a two-tile visual offset to preserve its exact on-screen position.
        terrainAnchors: {
          groudon: { terrain: "ground", at: [28, 44] },
          observer: { terrain: "water", at: [31, 40] },
          rayquaza: { terrain: "air", at: [31, 41] },
          kyogre: { terrain: "water", at: [34, 42] },
        },
        unique: ["groudon", "rayquaza", "kyogre", "observer"],
        footprints: { groudon: [2, 2], rayquaza: [4, 4], kyogre: [2, 2] },
        visualOffsets: { kyogre: [0, 64] },
      },
    },
  ],
  sanctuaryLocation: "route117",

  // An agent is a trainer with a partner Pokémon. The partner comes from the program and evolves
  // as the agent finishes tasks (its level): [species, level it evolves at, next species, …].
  // The 9 main agents get the 9 Gen 1–3 starters; all other agents get other Gen 1–3 Pokémon.
  partners: {
    // 9 main agents → 9 Gen 1–3 starters
    claude: ["charmander", 16, "charmeleon", 36, "charizard"],
    codex: ["mudkip", 16, "marshtomp", 36, "swampert"],
    cursor: ["treecko", 16, "grovyle", 36, "sceptile"],
    opencode: ["squirtle", 16, "wartortle", 36, "blastoise"],
    // Antigravity CLI (agy) is Google's default CLI agent now, so it took Gemini CLI's starter.
    antigravity: ["bulbasaur", 16, "ivysaur", 32, "venusaur"],
    copilot: ["totodile", 18, "croconaw", 30, "feraligatr"],
    amp: ["cyndaquil", 14, "quilava", 36, "typhlosion"],
    pi: ["torchic", 16, "combusken", 36, "blaziken"],
    grok: ["chikorita", 16, "bayleef", 32, "meganium"],

    // Other agents → other Gen 1–3 Pokémon
    kiro: ["beldum", 20, "metang", 45, "metagross"],
    goose: ["wingull", 25, "pelipper"],
    aider: ["eevee", 25, "espeon"],
    droid: ["porygon", 20, "porygon2"],
    kimi: ["ralts", 20, "kirlia", 30, "gardevoir"],
    hermes: ["pidgey", 18, "pidgeotto", 36, "pidgeot"],
    gemini: ["dratini", 30, "dragonair", 55, "dragonite"],
    crush: ["larvitar", 30, "pupitar", 55, "tyranitar"],
    omp: ["pichu", 15, "pikachu", 30, "raichu"],
    pig: ["spoink", 32, "grumpig"],
    "dsh-tui": ["magikarp", 20, "gyarados"],
    mastracode: ["abra", 16, "kadabra", 36, "alakazam"],
    qoder: ["aron", 32, "lairon", 42, "aggron"],
    muse: ["swablu", 35, "altaria"],
    "command-code": ["magnemite", 30, "magneton"],
    "prime-agent": ["scyther", 25, "scizor"],
    ollama: ["mareep", 15, "flaaffy", 30, "ampharos"],
    agent: ["kecleon"], // any other agent: the colour-changing Pokémon, which adapts
  },

  // Who the trainer is: agents get trainer classes, plain shells are townsfolk whose look follows
  // what runs in them. Keys are overworld sprites (walkers below).
  trainers: ["brendan", "may", "expert_m", "expert_f", "psychic_m", "hex_maniac", "black_belt", "gentleman", "beauty", "camper", "picnicker", "rich_boy", "school_kid_m", "lass", "bug_catcher", "maniac"],
  townsfolk: ["boy_1", "girl_1", "man_1", "lass", "school_kid_m", "camper", "picnicker"],
  // A shell's program (Herdr's program key, or its name) → who stands there.
  jobs: [
    [/^(cargo|npm|pnpm|yarn|bun|make|gradle|mvn|go|rustc|cmake|ninja|bazel|xcodebuild|vite|webpack|turbo)$/, "hiker"],
    [/^(vitest|jest|pytest|mocha|rspec|playwright|cypress|test)$/, "scientist_1"],
    [/^(nvim|vim|vi|emacs|helix|hx|nano|micro|kak|code)$/, "artist"],
    [/^(tail|less|journalctl|lnav|stern|logs|watch|htop|btop|top)$/, "fisherman"],
    [/^(docker|podman|kubectl|k9s|helm|terraform|ssh|mosh)$/, "sailor"],
    [/^(git|lazygit|tig|gh|jj)$/, "cameraman"],
    [/doctor/, "nurse"],
  ],

  // Sub-agents are the trainer's other Pokémon, sent out of their balls. Wild Pokémon jump out of
  // the tall grass while an agent works. Both are drawn from Hoenn's routes.
  party: ["zigzagoon", "wurmple", "taillow", "lotad", "seedot", "shroomish", "slakoth", "whismur", "makuhita", "azurill",
    "nosepass", "skitty", "sableye", "mawile", "aron", "meditite", "plusle", "minun", "gulpin", "carvanha", "wailmer",
    "numel", "torkoal", "spoink", "trapinch", "cacnea", "zangoose", "seviper", "lunatone", "solrock", "barboach",
    "corphish", "kecleon", "shuppet", "duskull", "tropius", "chimecho", "snorunt", "spheal", "bagon", "feebas", "lileep", "anorith"],
  wild: ["poochyena", "zigzagoon", "wurmple", "taillow", "lotad", "seedot", "ralts", "surskit", "shroomish", "nincada",
    "whismur", "marill", "geodude", "oddish", "electrike", "gulpin", "numel", "spinda", "swablu", "tentacool", "magikarp", "wingull",
    // Hoenn's other routes, caves and Safari Zone.
    "slakoth", "makuhita", "nosepass", "skitty", "sableye", "mawile", "aron", "meditite", "plusle", "minun", "roselia",
    "carvanha", "wailmer", "torkoal", "spoink", "trapinch", "cacnea", "zangoose", "seviper", "lunatone", "solrock",
    "barboach", "corphish", "baltoy", "shuppet", "duskull", "tropius", "chimecho", "absol", "snorunt", "spheal", "bagon",
    "beldum", "feebas", "clamperl", "luvdisc", "relicanth", "kecleon", "castform", "volbeat", "illumise", "lileep", "anorith",
    "abra", "machop", "zubat", "magnemite", "voltorb", "koffing", "grimer", "sandshrew", "psyduck", "goldeen", "staryu",
    "horsea", "corsola", "chinchou", "skarmory", "phanpy", "pikachu", "jigglypuff", "vulpix", "ponyta", "rhyhorn", "doduo",
    "girafarig", "heracross", "pinsir", "natu", "wobbuffet",
    // Rare guests from Kanto and Johto, so every way to evolve can happen.
    "eevee", "growlithe", "poliwag", "slowpoke", "gastly", "onix", "scyther", "porygon", "tyrogue", "togepi", "sunkern",
    "chansey", "larvitar", "dratini", "ditto"],
  // Who moved in beside each road's own Pokémon (ROAD_WILD in battle-data.js), on land and on the water: with them, evolution,
  // eggs and `legends` you can get all 386.
  roadGuests: {
    route103: ["pidgey", "rattata", "sentret", "whismur", "nidoran_f", "nidoran_m", "meowth", "azurill", "skitty", "pikachu", "eevee"],
    route104: ["caterpie", "weedle", "ralts", "slakoth", "shroomish", "spearow", "hoppip", "farfetchd", "bulbasaur", "togepi"],
    route104_north: ["bellsprout", "paras", "venonat", "ledyba", "nincada", "treecko", "abra", "dratini", "mankey"],
    route111: ["geodude", "numel", "diglett", "cubone", "phanpy", "larvitar", "torkoal", "vulpix", "growlithe", "ponyta", "slugma", "magby", "spinda", "charmander", "cyndaquil", "torchic"],
    route114: ["lunatone", "solrock", "cleffa", "zubat", "skarmory", "bagon", "snorunt", "swinub", "sneasel", "delibird", "smoochum"],
    route115: ["aron", "nosepass", "onix", "mawile", "sableye", "beldum", "makuhita", "machop", "meditite", "aerodactyl", "lileep", "anorith", "shuckle"],
    route117_field: ["roselia", "plusle", "minun", "ditto", "chansey", "castform", "tyrogue", "zangoose", "smeargle", "chikorita"],
    route118: ["magnemite", "voltorb", "elekid", "koffing", "grimer", "gulpin", "porygon", "murkrow", "drowzee", "mr_mime"],
    route120: ["tropius", "heracross", "scyther", "yanma", "exeggcute", "tangela", "shuppet", "duskull", "gastly", "misdreavus", "chimecho", "spoink", "unown", "dunsparce"],
    safari_southeast: ["teddiursa", "pineco", "houndour", "miltank", "girafarig", "wobbuffet", "wynaut", "snorlax"],
    safari_northwest: ["natu", "lickitung", "kangaskhan", "tauros", "sudowoodo", "ekans"],
  },
  waterGuests: {
    route103: ["magikarp", "squirtle", "horsea"],
    route104: ["mudkip"],
    route104_north: ["surskit", "poliwag"],
    route109: ["krabby", "staryu", "luvdisc", "corsola", "wailmer", "lapras"],
    route114: ["barboach", "corphish"],
    route115: ["slowpoke", "mantine", "qwilfish"],
    route118: ["feebas", "carvanha", "remoraid"],
    route127: ["clamperl", "relicanth", "chinchou", "omanyte", "kabuto", "seel", "shellder", "spheal"],
    safari_northwest: ["totodile"],
  },
  // They only wait for a trainer with all eight Badges.
  legends: ["articuno", "zapdos", "moltres", "mewtwo", "mew", "raikou", "entei", "suicune", "lugia", "ho_oh", "celebi",
    "regirock", "regice", "registeel", "latias", "latios", "kyogre", "groudon", "rayquaza", "jirachi", "deoxys"],

  // The weather of the whole region follows every agent at once.
  //  drought (Groudon): several agents working at the same time;
  //  rain    (Kyogre):  several agents waiting on you;
  //  Rayquaza flies across the sky when all the work is done and the skies clear.
  legendaries: { drought: "groudon", rain: "kyogre", clear: "rayquaza" },
  extraMons: ["rayquaza", "kyogre", "groudon", "latias", "latios", "jirachi", "deoxys"],

  // The soundtrack, for the music player: one long MP3 (this rip, 320 kbps), its tracks as
  // [start in seconds, name], and which track is each town's theme and each moment's (by number, from 1).
  soundtrack: {
    source: "https://www.youtube.com/watch?v=iLd1OoCQNLs",
    match: /emerald.*soundtrack.*\.mp3$/i,
    tracks: [
      [0, "Intro Video"],
      [38, "The Pokemon"],
      [55, "Title Screen"],
      [157, "Game Introduction"],
      [266, "TV Show"],
      [294, "Littleroot Town"],
      [413, "May's Theme"],
      [489, "Help"],
      [514, "Wild Battle"],
      [618, "Battle Won"],
      [657, "Battle Won w/ Intro"],
      [698, "Route 101"],
      [777, "Birch's Lab"],
      [846, "Oldale Town"],
      [934, "Poke Center"],
      [1022, "Boy Encounter"],
      [1063, "Girl Encounter"],
      [1098, "Trainer Battle"],
      [1277, "Trainer Defeated"],
      [1319, "Petalburg City"],
      [1393, "Show me around"],
      [1454, "Route 104"],
      [1544, "Caves and Forests"],
      [1637, "Team Aqua Encounter"],
      [1707, "Team A/M Battle"],
      [1908, "Team A/M Defeated"],
      [1937, "Rustboro City"],
      [2070, "Trainer School"],
      [2156, "Gym"],
      [2235, "Gym Leader Battle"],
      [2386, "Gym Leader Defeated"],
      [2487, "Sailing"],
      [2554, "Dewford Town"],
      [2698, "Tuber Encounter"],
      [2739, "Slateport City"],
      [2914, "Slateport Museum"],
      [3069, "Battle Tent"],
      [3160, "Route 110"],
      [3245, "Trick House"],
      [3343, "Bicycle"],
      [3453, "Casino"],
      [3605, "Reel Time"],
      [3640, "Verdanturf Town"],
      [3744, "Route 113"],
      [3891, "Kid Encounter"],
      [3920, "Fallarbor Town"],
      [4039, "Meteor Falls"],
      [4137, "Hiker Encounter"],
      [4180, "Cablecar"],
      [4195, "Chimney Mountain"],
      [4390, "Desert"],
      [4484, "Surfing"],
      [4637, "Route 119"],
      [4778, "Fortree City"],
      [4854, "Route 120"],
      [4980, "Safari Zone"],
      [5032, "Sailor Encounter"],
      [5079, "Lilycove City"],
      [5202, "Lilycove Museum"],
      [5391, "Brendan's Theme"],
      [5466, "Rival Battle"],
      [5595, "Evolution"],
      [5655, "Contest Lobby"],
      [5730, "Pokemon Contest"],
      [5824, "Contest Results"],
      [5866, "Contest Won"],
      [5897, "Shop"],
      [5992, "Mt. Pyre"],
      [6111, "Electric Encounter"],
      [6150, "Psychic Encounter"],
      [6200, "Mt. Pyre Peak"],
      [6355, "Team A/M Hideout"],
      [6448, "Legend Awakes"],
      [6462, "Team Magma Encounter"],
      [6516, "Team Leader Battle"],
      [6662, "The Drought"],
      [6772, "The Flood"],
      [6855, "Dive"],
      [7015, "Sootopolis City"],
      [7135, "Rayquaza Theme"],
      [7164, "Legendary Battle"],
      [7263, "Swimmer Encounter"],
      [7298, "Evergrande City"],
      [7437, "Sealed Chamber"],
      [7521, "Regi Battle"],
      [7622, "Shipwreck"],
      [7711, "Victory Road"],
      [7821, "Ace Encounter"],
      [7891, "Elite 4 Encounter"],
      [7946, "Elite 4 Battle"],
      [8070, "Champ Encounter"],
      [8139, "Champ Battle"],
      [8271, "Champ Defeated"],
      [8344, "Hall of Fame"],
      [8424, "You're the Champ"],
      [8506, "Ending Credits"],
      [8681, "The End"],
      [8896, "Battle Frontier"],
      [8990, "Battle Tower"],
      [9101, "Battle Dome Lobby"],
      [9146, "Dome Tournament"],
      [9244, "Battle Factory"],
      [9382, "Battle Tube"],
      [9500, "Battle Arena"],
      [9592, "Battle Palace"],
      [9737, "Battle Pyramid"],
      [9892, "Top of the Pyramid"],
      [9925, "Frontier Battle"],
      [10120, "Littleroot Town Test"],
    ],

    // The song each map plays in the game; Route 118 has none of its own and borrows Route 119's.
    towns: { littleroot: 6, oldale: 14, petalburg: 20, rustboro: 27, dewford: 33, slateport: 35, mauville: 27,
      verdanturf: 43, fallarbor: 46, lavaridge: 14, fortree: 54, pacifidlog: 58,
      route103: 12, route104: 22, route104_north: 22, route109: 22, route111: 51, route114: 38, route115: 22, route117_field: 38, route118: 53, route120: 55,
      route127: 55, safari_southeast: 56, safari_northwest: 56 },
    // Under Rayquaza's cutscene, by the picture it starts at: the flood, and Rayquaza as it takes flight.
    film: [[0, 77], [159, 80]],
    battles: { leader: 30, elite: 90, champion: 92 },
    moments: { wild: 9, center: 15, evolution: 62, drought: 76, rain: 77, rayquaza: 80, champion: 94 },
  },
};

// Every species an edition shows, for the art build.
export function speciesOf(ed) {
  const set = new Set([...(ed.pokedex ?? []), ...ed.party, ...ed.wild, ...ed.extraMons]);
  for (const line of Object.values(ed.partners)) for (const x of line) if (typeof x === "string") set.add(x);
  return [...set];
}

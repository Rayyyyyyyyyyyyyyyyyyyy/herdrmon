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
    { key: "littleroot", name: "未白鎮", layout: "LAYOUT_LITTLEROOT_TOWN", route: "route101" },
    { key: "oldale", name: "古玫鎮", layout: "LAYOUT_OLDALE_TOWN", route: "route103" },
    { key: "petalburg", name: "橙華市", layout: "LAYOUT_PETALBURG_CITY", route: "route102", leader: "norman" },
    { key: "rustboro", name: "卡那茲市", layout: "LAYOUT_RUSTBORO_CITY", route: "route116", leader: "roxanne" },
    { key: "dewford", name: "武鬥鎮", layout: "LAYOUT_DEWFORD_TOWN", route: "route104", leader: "brawly" },
    { key: "slateport", name: "凱那市", layout: "LAYOUT_SLATEPORT_CITY", route: "route110", steps: [[18, 7], [18, 8]] }, // under the arch
    { key: "mauville", name: "紫堇市", layout: "LAYOUT_MAUVILLE_CITY", route: "route118", leader: "wattson" },
    { key: "verdanturf", name: "綠茵鎮", layout: "LAYOUT_VERDANTURF_TOWN", route: "route117" },
    { key: "fallarbor", name: "秋葉鎮", layout: "LAYOUT_FALLARBOR_TOWN", route: "route113" },
    { key: "lavaridge", name: "釜炎鎮", layout: "LAYOUT_LAVARIDGE_TOWN", route: "route112", leader: "flannery" },
    { key: "fortree", name: "茵鬱市", layout: "LAYOUT_FORTREE_CITY", route: "route120", leader: "winona" },
    { key: "pacifidlog", name: "暮水鎮", layout: "LAYOUT_PACIFIDLOG_TOWN", route: "route121" },
  ],

  // Which maps lead to which, both ways, as in the game: [map, side of it, tile?] at each end. Without a tile it is all the
  // land and water on that side; a tile is counted from the corner of the `crop`, like `scene.anchors`.
  links: [
    [["littleroot", "up"], ["route101", "down"]],
    [["route101", "up"], ["oldale", "down"]],
    [["oldale", "up"], ["route103", "down"]],
    [["route103", "right"], ["route110", "left", [3, 40]]], // further down in the game, on the part left out
    [["oldale", "left"], ["route102", "right"]],
    [["route102", "left"], ["petalburg", "right"]],
    [["petalburg", "left"], ["route104", "right"]],
    [["route104", "up", [11, 1]], ["petalburg_woods", "down", [16, 37]]],
    [["petalburg_woods", "up", [14, 6]], ["route104_north", "down", [11, 29]]],
    [["route104_north", "up"], ["rustboro", "down"]],
    [["rustboro", "right"], ["route116", "left"]],
    [["rustboro", "up"], ["route115", "down"]],
    [["route115", "up", [27, 38]], ["route114", "down", [8, 64]]], // through Meteor Falls
    [["route114", "right"], ["fallarbor", "left"]],
    [["route116", "up", [47, 9]], ["verdanturf", "up", [8, 2]]], // Rusturf Tunnel
    [["verdanturf", "right"], ["route117", "left"]],
    [["route117", "right"], ["mauville", "left"]],
    [["mauville", "down"], ["route110", "up"]],
    [["route110", "down", [9, 41]], ["slateport", "up"]], // the rest of Route 110 is left out
    [["route104", "down"], ["route105", "up"]],
    [["route105", "down"], ["route106", "up"]],
    [["route106", "down"], ["dewford", "up"]],
    [["route106", "up", [48, 17]], ["granite_cave", "down", [37, 11]]],
    [["granite_cave", "down", [17, 12]], ["granite_cave_steven", "up", [7, 4]]], // the floors below are left out
    [["dewford", "right"], ["route107", "left"]],
    [["route107", "right"], ["route108", "left"]],
    [["route108", "right"], ["route109", "left"]],
    [["route109", "up"], ["slateport", "down"]],
    [["mauville", "up"], ["route111", "down"]],
    [["route111", "left", [0, 68]], ["route112", "right"]],
    [["route111", "left", [0, 9]], ["route113", "right"]],
    [["route112", "left", [18, 8]], ["lavaridge", "right"]],
    [["route113", "left"], ["fallarbor", "right"]],
    [["mauville", "right"], ["route118", "left"]],
    [["route118", "up"], ["route119", "down", [24, 42]]], // the rest of Route 119 is left out
    [["route119", "right"], ["fortree", "left"]],
    [["fortree", "right"], ["route120", "up"]], // the start of Route 120 is left out
    [["route120", "right"], ["route121", "left"]],
    [["route121", "right"], ["lilycove", "left"]],
    [["lilycove", "right"], ["route124", "left"]],
    [["route124", "right"], ["mossdeep", "left"]],
    [["mossdeep", "up"], ["route125", "down"]],
    [["route124", "down"], ["route126", "up"]],
    [["route126", "right"], ["route127", "left"]],
    [["mossdeep", "down"], ["route127", "up"]],
    [["route127", "down"], ["route128", "up"]],
    [["route128", "right"], ["ever_grande", "down", [28, 56]]], // up the waterfall
    [["route128", "down"], ["route129", "up"]],
    [["route129", "left"], ["route130", "right"]],
    [["route130", "left"], ["route131", "right"]],
    [["route131", "left"], ["pacifidlog", "right"]],
    [["pacifidlog", "left"], ["route132", "right"]],
    [["route132", "left"], ["route133", "right"]],
    [["route133", "left"], ["route134", "right"]],
    [["route134", "left"], ["slateport", "right"]],
    [["route126", "up", [45, 65]], ["sootopolis", "down", [29, 53]]], // by diving under the crater
    [["route121", "down"], ["route122", "up"]],
    [["route122", "down"], ["route123", "up"]],
    [["route123", "left", [3, 6]], ["route118", "right"]], // the west of Route 123 is left out
  ],

  // Activity and interaction locations. These are independent of stable space→town assignment.
  locations: [
    { key: "route117", name: "117 號道路 · 培育屋", layout: "LAYOUT_ROUTE117", encounterMap: "MAP_ROUTE117" },
    // Wild roads for `towns[].route`; `crop` keeps the grassy stretch of the long ones, at least 40 tiles wide: the World shows about 37.
    // `steps` pass behind treetops and roofs, which are no ground elsewhere, to land that nothing else leads to.
    // `shores` keeps the land on both sides of a road's water, where only the largest piece would stay.
    // Route 101 is only 20 wide, so it is drawn again on both sides (`repeat`); nobody walks there.
    { key: "route101", name: "101 號道路", layout: "LAYOUT_ROUTE101", repeat: true },
    { key: "route102", name: "102 號道路", layout: "LAYOUT_ROUTE102" },
    { key: "route103", name: "103 號道路", layout: "LAYOUT_ROUTE103", shores: true, steps: [[62, 9], [63, 10], [64, 10], [65, 10], [66, 10], [67, 10], [68, 5]] },
    { key: "route104", name: "104 號道路", layout: "LAYOUT_ROUTE104", crop: [0, 38, 40, 42] },
    // The far side of Petalburg Woods; the bridge over the pond (43) joins its two banks.
    { key: "route104_north", name: "104 號道路 · 北側", layout: "LAYOUT_ROUTE104", crop: [0, 0, 40, 30], walkOn: [43] },
    { key: "route110", name: "110 號道路", layout: "LAYOUT_ROUTE110", crop: [0, 0, 40, 45] },
    // Between Mauville City and Routes 112 and 113: no town's own road.
    { key: "route111", name: "111 號道路", layout: "LAYOUT_ROUTE111", walkOn: [6] }, // deep sand (6)
    { key: "route112", name: "112 號道路", layout: "LAYOUT_ROUTE112", crop: [0, 38, 40, 22] },
    { key: "route113", name: "113 號道路", layout: "LAYOUT_ROUTE113", crop: [15, 0, 60, 20] },
    { key: "route114", name: "114 號道路", layout: "LAYOUT_ROUTE114", walkOn: [12], steps: [[17, 11], [18, 11], [25, 33], [26, 33], [27, 33], [28, 33], [29, 33]] }, // hilltops (12)
    // The way up from Rustboro City and, across the water, the mouth of Meteor Falls.
    { key: "route115", name: "115 號道路", layout: "LAYOUT_ROUTE115", shores: true, walkOn: [12], steps: [[10, 18], [13, 18], [8, 23], [9, 26], [15, 24], [9, 6], [7, 12]] },
    { key: "route116", name: "116 號道路", layout: "LAYOUT_ROUTE116", crop: [0, 0, 60, 20], steps: [[25, 6], [25, 9], [31, 10], [34, 10]] },
    { key: "route118", name: "118 號道路", layout: "LAYOUT_ROUTE118", shores: true },
    { key: "route119", name: "119 號道路", layout: "LAYOUT_ROUTE119", crop: [0, 0, 40, 80] },
    { key: "route120", name: "120 號道路", layout: "LAYOUT_ROUTE120", crop: [0, 38, 40, 30] },
    { key: "route121", name: "121 號道路", layout: "LAYOUT_ROUTE121" },
    { key: "route123", name: "123 號道路", layout: "LAYOUT_ROUTE123", crop: [76, 0, 64, 20] },
    // Water routes: no land Pokémon of their own, so no trainers or swarms either.
    { key: "route105", name: "105 號水路", layout: "LAYOUT_ROUTE105" },
    { key: "route106", name: "106 號水路", layout: "LAYOUT_ROUTE106" },
    { key: "route107", name: "107 號水路", layout: "LAYOUT_ROUTE107" },
    // Its only land is the way up to the Abandoned Ship: shallow water (23) and stairs (27).
    { key: "route108", name: "108 號水路", layout: "LAYOUT_ROUTE108", walkFrom: [29, 6], walkOn: [23, 27] },
    { key: "route109", name: "109 號水路", layout: "LAYOUT_ROUTE109" },
    // The foot of Mt. Pyre and, across the water, the way down to Route 123.
    { key: "route122", name: "122 號水路", layout: "LAYOUT_ROUTE122", shores: true },
    // Shallow water (23) lies between the land and the sea here, and in the cities below.
    { key: "route124", name: "124 號水路", layout: "LAYOUT_ROUTE124", walkOn: [23] },
    { key: "route125", name: "125 號水路", layout: "LAYOUT_ROUTE125", walkOn: [23] },
    // No land here meets the sea: `steps` climb the top (12) of a rock near the way in from Route 124.
    { key: "route126", name: "126 號水路", layout: "LAYOUT_ROUTE126", walkFrom: [50, 2], walkOn: [12], steps: [[51, 2], [52, 2], [52, 3]] },
    { key: "route127", name: "127 號水路", layout: "LAYOUT_ROUTE127", walkOn: [23] },
    { key: "route128", name: "128 號水路", layout: "LAYOUT_ROUTE128", walkOn: [23] },
    // Only rocks here too, each climbed from the piece of sea that joins both ways out; more `steps` give the cast room.
    { key: "route129", name: "129 號水路", layout: "LAYOUT_ROUTE129", walkFrom: [53, 5], walkOn: [12], steps: [[53, 7], [53, 6]] },
    { key: "route130", name: "130 號水路", layout: "LAYOUT_ROUTE130", walkFrom: [68, 30], walkOn: [12], steps: [[68, 29], [69, 29], [71, 28], [76, 29], [69, 31], [76, 31]] },
    { key: "route131", name: "131 號水路", layout: "LAYOUT_ROUTE131", walkFrom: [51, 35], walkOn: [12], steps: [[51, 34], [49, 35], [50, 35]] },
    { key: "route132", name: "132 號水路", layout: "LAYOUT_ROUTE132", walkOn: [23] },
    { key: "route133", name: "133 號水路", layout: "LAYOUT_ROUTE133", walkOn: [23] },
    { key: "route134", name: "134 號水路", layout: "LAYOUT_ROUTE134", walkOn: [23] },
    // Between the two parts of Route 104.
    { key: "petalburg_woods", name: "橙華森林", layout: "LAYOUT_PETALBURG_WOODS" },
    // Cave floor (8). The first floor is in two pieces: this is the one behind the way in.
    { key: "granite_cave", name: "石之洞窟", layout: "LAYOUT_GRANITE_CAVE_1F", interior: true, walkFrom: [37, 11], walkOn: [8] },
    { key: "granite_cave_steven", name: "石之洞窟 · 深處", layout: "LAYOUT_GRANITE_CAVE_STEVENS_ROOM", interior: true, walkOn: [8] },
    // Cities to walk into, but no space's own: those are in `towns`.
    { key: "lilycove", name: "水靜市", layout: "LAYOUT_LILYCOVE_CITY", walkOn: [23] },
    { key: "mossdeep", name: "綠嶺市", layout: "LAYOUT_MOSSDEEP_CITY", walkOn: [23], steps: [[44, 32], [45, 32], [61, 7], [62, 7], [63, 7], [64, 7], [66, 7], [68, 26], [69, 26], [70, 26]] },
    { key: "sootopolis", name: "琉璃市", layout: "LAYOUT_SOOTOPOLIS_CITY", shores: true, walkOn: [12] },
    { key: "ever_grande", name: "彩悠市", layout: "LAYOUT_EVER_GRANDE_CITY" },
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
    // Where story events happen (`place` in story.js). The speaker keeps their place from the game's map.json.
    // `walkOn` is ground that counts as walkable on this map only: mountain tops (12) and cave floors (8).
    { key: "mt_chimney", name: "煙囪山", layout: "LAYOUT_MT_CHIMNEY", crop: [0, 0, 40, 20], walkOn: [12],
      scene: { kind: "story", anchors: { speaker: [13, 6], player: [12, 6] } } },
    { key: "mt_pyre", name: "送神山", layout: "LAYOUT_MT_PYRE_SUMMIT", crop: [3, 0, 40, 20],
      scene: { kind: "story", anchors: { speaker: [20, 6], player: [19, 6] } } },
    { key: "seafloor_cavern", name: "海底洞窟", layout: "LAYOUT_SEAFLOOR_CAVERN_ROOM9", crop: [0, 26, 27, 20], walkOn: [8],
      scene: { kind: "story", anchors: { speaker: [9, 16], player: [10, 16] },
        // Two tiles nearer than in the game, or a World of the usual height would cut it off.
        terrainAnchors: { mon: { terrain: "water", at: [17, 14] } } } },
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
  // The rest of `wild` where it fits, beside each road's own Pokémon (ROAD_WILD in battle-data.js).
  roadGuests: {
    route101: ["sunkern", "jigglypuff", "pikachu", "togepi", "doduo", "slakoth"],
    route102: ["surskit", "poliwag", "psyduck", "goldeen", "corphish", "shroomish", "eevee"],
    route103: ["tentacool", "staryu", "wailmer", "luvdisc", "chinchou", "corsola"],
    route104: ["magikarp", "horsea", "clamperl", "relicanth", "spheal", "snorunt"],
    route110: ["magnemite", "voltorb", "koffing", "grimer", "porygon", "carvanha"],
    route112: ["machop", "vulpix", "growlithe", "ponyta", "torkoal", "spoink", "meditite"],
    route113: ["swablu", "lunatone", "solrock", "beldum"],
    route116: ["geodude", "nosepass", "zubat", "aron", "makuhita", "sableye", "mawile", "onix"],
    route117: ["roselia", "ditto", "chansey", "castform", "tyrogue", "zangoose", "seviper"],
    route118: ["barboach", "feebas", "slowpoke", "lileep", "anorith", "dratini"],
    route120: ["tropius", "heracross", "pinsir", "scyther", "bagon", "larvitar", "phanpy"],
    route121: ["duskull", "chimecho", "gastly", "wobbuffet", "natu", "girafarig", "rhyhorn"],
  },
  // One of these swarms on one road each day: everything the roads, evolution and eggs can't give you.
  outbreaks: ["bulbasaur", "charmander", "squirtle", "chikorita", "cyndaquil", "totodile", "treecko", "torchic", "mudkip",
    "caterpie", "weedle", "pidgey", "rattata", "spearow", "ekans", "nidoran_f", "nidoran_m", "paras", "venonat",
    "diglett", "meowth", "mankey", "bellsprout", "farfetchd", "seel", "shellder", "drowzee", "krabby", "exeggcute",
    "cubone", "lickitung", "tangela", "kangaskhan", "mr_mime", "tauros", "lapras", "omanyte", "kabuto", "aerodactyl",
    "snorlax", "sentret", "hoothoot", "ledyba", "spinarak", "cleffa", "mareep", "sudowoodo", "hoppip", "aipom", "yanma",
    "wooper", "murkrow", "misdreavus", "unown", "pineco", "dunsparce", "gligar", "snubbull", "qwilfish", "shuckle",
    "sneasel", "teddiursa", "swinub", "remoraid", "delibird", "mantine", "houndour", "stantler", "smeargle", "smoochum",
    "elekid", "magby", "miltank", "azurill", "wynaut"],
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
      route101: 12, route102: 12, route103: 12, route104: 22, route104_north: 22, petalburg_woods: 23, granite_cave: 23, granite_cave_steven: 23, route105: 22, route106: 22, route107: 22, route108: 22, route109: 22, route110: 38, route111: 51, route112: 38, route113: 44, route114: 38, route115: 22, route116: 22,
      route117: 38, route118: 53, route119: 53, route120: 55, route121: 55, route122: 4, route123: 4, route124: 55, route125: 55, lilycove: 58, mossdeep: 27, route126: 55, route127: 55, route128: 55, route129: 53, route130: 53, route131: 53, route132: 53, route133: 53, route134: 53, sootopolis: 79, ever_grande: 83 },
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

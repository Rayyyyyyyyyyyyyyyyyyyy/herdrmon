// Pure navigation metadata shared by the settings and keys views.
// Keep this module free of Herdr imports so release tests can verify the UI inventory.

export const OPTION_SECTIONS = [
  { id: "look", label: "外觀", species: "kecleon", description: "訓練家、顏色、圖像、字型與外框" },
  { id: "work", label: "工作", species: "machop", description: "終端機、排序、上方列、動畫與網路" },
  { id: "sound", label: "聲音", species: "whismur", description: "音樂與遊戲音效" },
  { id: "tools", label: "工具", species: "porygon", description: "訓練家卡、Rayquaza、展示與工具" },
];

const command = (label, target) => ({ label, target, kind: "command" });
const toggle = (label, target) => ({ label, target, kind: "toggle" });

export const KEY_GROUPS = [
  {
    id: "navigation",
    label: "導覽與切換",
    entries: [
      command("城鎮地圖（飛行）", "fly"),
      command("保護區或電腦盒子（所有 agent）", "sanctuary"),
      command("分頁清單", "tabs"),
      command("下一個等待中的 agent", "blocked"),
      command("快速回覆視窗", "reply"),
    ],
  },
  {
    id: "world",
    label: "世界與版面",
    entries: [
      command("只看世界（隱藏／並排終端機）", "overworld"),
      command("切換終端機（並排／隱藏／最大）", "panes"),
      command("檔案面板（背包）", "files"),
      command("變更面板（POKéNAV）", "changes"),
      command("檔案／變更全螢幕", "panel_full"),
      toggle("顯示／隱藏世界", "world"),
      toggle("顯示／隱藏左欄", "party"),
      command("切換空間排序", "sort"),
      command("下一個視窗外框", "frame"),
      command("Rayquaza 飛越天空", "rayquaza"),
    ],
  },
  {
    id: "music",
    label: "音樂與音效",
    entries: [
      command("播放／暫停", "play"),
      command("下一首", "next"),
      command("上一首", "prev"),
      command("曲目清單", "tracks"),
      command("播放目前城鎮的主題曲", "theme"),
      command("調高音量", "volume_up"),
      command("調低音量", "volume_down"),
      command("靜音／取消靜音", "mute"),
      command("開關音效", "sfx"),
    ],
  },
  {
    id: "settings",
    label: "設定與工具",
    entries: [
      command("Herdrmon 設定", "options"),
      command("我的寶可夢（隊伍、背包、圖鑑）", "pokemon"),
      command("Agent 圖像", "sprites"),
      command("字型與大小", "fonts"),
      command("切換訓練家（Brendan／May）", "trainer"),
      command("切換遊戲配色", "trainer_color"),
      command("開關動畫", "animations"),
      command("開關 PR 與 git fetch", "net"),
      command("玩 ROM（模擬器）", "emulator"),
      command("這份清單", "keys"),
    ],
  },
];

export const EMULATOR_KEY_GROUPS = [
  { id: "movement", label: "移動", indexes: [0] },
  { id: "actions", label: "按鍵", indexes: [1, 2, 3, 4, 5] },
  { id: "system", label: "存檔、速度與擷取", indexes: [6, 7, 8, 9, 10] },
];

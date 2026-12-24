// The story: whoever has the next line of it stands on the road. Data and pure functions over the roster.
import { ROAD_WILD } from "./editions/battle-data.js";
import { hasRoster } from "./roster.js";
import { hash } from "./shiny.js";

/** Every event in order, the lines as docs/story-lines.md has them. `after` is whom to beat first, a key of LEAGUE,
 *  `film` plays Rayquaza's cutscene once it is read, and `place` is the map it is told on (`locations`), with `mon` there until
 *  shortly after the words `gone`. The save only counts
 *  how many you have read, so new events go at the end. */
export const STORY = Object.freeze([
  { id: "prologue", chapter: "序章", after: null, look: "prof_birch", name: "小田卷博士",
    text: "小田卷博士：救、救命啊！有野生寶可夢在追我！\n呼……得救了。我在草叢裡做調查，冷不防就被撲上來了。\n你和夥伴配合得真好！豐緣很大，帶著牠到處走走吧。" },
  { id: "1", chapter: "第 1 章", after: null, look: "aqua_member_m", name: "海洋隊手下",
    text: "海洋隊手下：我在橙華森林等得腳都麻了！得文公司的文件，交出來！\n什麼，你要護著那個研究員？\n可惡，小鬼還挺行的……海洋隊在卡那茲市還有事要辦，先放過你！" },
  { id: "2", chapter: "第 2 章", after: "roxanne", look: "steven", name: "大吾",
    text: "大吾：你好，我是大吾。為了找稀有的石頭，我連石之洞窟這種地方都會來。\n你的寶可夢很有精神呢。繼續鍛鍊下去，說不定哪天會成為冠軍喔。\n那麼，我得趕路了。" },
  { id: "3-1", chapter: "第 3 章", after: "brawly", look: "archie", name: "水梧桐",
    text: "水梧桐：搶個零件要花多久？原來是被一個孩子擋住了！\n我是海洋隊的老大，水梧桐。生命全都來自海洋，所以我們要讓海洋更寬廣！\n你還小，不懂也罷。但別再來礙事，否則有你好受的！" },
  { id: "3-2", chapter: "第 3 章", after: "brawly", look: "wally", name: "滿充",
    text: "滿充：啊，是你！我和拉魯拉絲變強了很多喔！\n我想讓叔叔看看現在的我。拜託，陪我打一場！\n……輸了。我先回綠茵鎮，從頭再練起。" },
  { id: "4", chapter: "第 4 章", after: "wattson", look: "maxie", name: "赤焰松", place: "mt_chimney",
    text: "赤焰松：有了隕石的能量，煙囪山就會醒過來……嗯？你就是水梧桐抱怨的那個孩子？\n陸地是一切生命的搖籃，熔岩隊要讓它繼續擴張！\n呼呼呼……這次算我讓你。沒有隕石，還有寶珠呢。" },
  { id: "5", chapter: "第 5 章", after: "flannery", look: "norman", name: "千里",
    text: "千里：四枚徽章……你真的做到了。\n約好的事，爸爸不會賴帳。來橙華道館吧。\n先說好，站上場我就是館主，不會手下留情。" },
  { id: "6", chapter: "第 6 章", after: "norman", look: "aqua_member_f", name: "阿泉",
    text: "阿泉：啊哈哈哈！敢管海洋隊的閒事，你是膽子大，還是什麼都不懂？\n……強得真討人厭！熔岩隊已經夠煩了，現在又多了你。\n算了，我們真正要找的東西不在天氣研究所。撤！" },
  { id: "7-1", chapter: "第 7 章", after: "winona", look: "archie", name: "水梧桐", place: "mt_pyre",
    text: "水梧桐：熔岩隊搶先了一步，不過送神山的朱紅色寶珠，現在是我的了！\n呼呼呼……離我們的理想只差最後一步。全體，出發！" },
  { id: "7-2", chapter: "第 7 章", after: "winona", look: "maxie", name: "赤焰松",
    text: "赤焰松：固拉多，看看這顆靛藍色寶珠！醒過來吧！\n……怎麼回事？固拉多，你要去哪裡！\n是你搞的鬼嗎？哼，這座基地也不必留了，我要去追固拉多！" },
  { id: "8-1", chapter: "第 8 章", after: "tate_and_liza", look: "archie", name: "水梧桐", place: "seafloor_cavern", mon: "kyogre", gone: "不見了",
    text: "水梧桐：你竟然追到海底洞窟來了。看，沉睡的蓋歐卡多美啊！\n有了朱紅色寶珠，牠就會聽我的……什麼？我還沒動手，蓋歐卡怎麼不見了？\n外面的雨大到擋不住？不對……我要的不是這種海！" },
  { id: "8-2", chapter: "第 8 章", after: "tate_and_liza", look: "wallace", name: "米可利", film: true,
    text: "米可利：我是米可利，以前是琉璃市的館主。再這樣下去，豐緣會毀在牠們兩個手上。\n能讓牠們停下來的，只有烈空坐。\n天空之柱……對，一定在那裡！時間不多了，走吧！\n固拉多與蓋歐卡激烈衝突！\n天空裂開一道光，烈空坐降臨了！\n兩隻寶可夢收起怒氣，各自離去。豐緣的天空放晴了。" },
  { id: "8-4", chapter: "第 8 章", after: "tate_and_liza", look: "archie", name: "水梧桐與赤焰松",
    text: "水梧桐：我們拼了命做的事，在寶可夢眼裡也許根本微不足道……\n赤焰松：呼哈哈……烈空坐只動了一下，一切就結束了。\n兩人把寶珠送回了送神山。" },
  { id: "final-1", chapter: "終章", after: "juan", look: "wally", name: "滿充",
    text: "滿充：嚇了一跳吧？我也走到冠軍之路了！\n那次輸給你，我才變得更強。這次我要贏！\n……還是你厲害。不過總有一天，我一定會追上你！" },
  { id: "final-2", chapter: "終章", after: "wallace", look: "wallace", name: "米可利",
    text: "米可利：從這裡開始，只有冠軍才能進來。\n這個房間會記下每一位冠軍，還有一路並肩作戰的寶可夢。\n來，把你和夥伴們的名字留在這裡吧！" },
]);

/** The event to read next; null before a starter, while its battle is still to be won, and after the last one. */
export function nextStory(roster) {
  const event = STORY[roster.story];
  return event && hasRoster(roster) && (!event.after || roster.gym.badges[event.after]) ? event : null;
}

/** `id` was read to its end. Anything but the next event changes nothing. */
export const finishStory = (roster, id) => nextStory(roster)?.id === id ? { ...roster, story: roster.story + 1 } : roster;

/** Who from the story stands on this road, as rivalOn() has it with the event as `story`. Null off the roads and
 *  while the art has no picture of them yet. */
export function storyOn(X, roster, { spaceId, road }) {
  const story = nextStory(roster);
  if (!story || !Object.hasOwn(ROAD_WILD, road) || !X.art.walkers[story.look]) return null;
  const key = `story:${story.id}:${spaceId}:${road}`;
  return { key, look: story.look, roll: hash(`spot:${key}`), story };
}

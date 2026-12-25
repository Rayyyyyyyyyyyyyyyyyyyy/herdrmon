// The story: whoever has the next line of it stands at one place, and the League speaks around its battles. Data and pure functions over the roster.
import { ROAD_WILD } from "./editions/battle-data.js";
import { hasRoster } from "./roster.js";
import { hash } from "./shiny.js";

/** Every event in order, the lines as docs/story-lines.md has them. `after` is whom to beat first, a key of LEAGUE,
 *  `where` is the road or town they stand in (null: any road), `film` plays Rayquaza's cutscene once it is read, and
 *  `place` is the map it is told on (`locations`), with `mon` there until shortly after the words `gone`. `battle` breaks it off before the words `won`, which follow once you have beaten the speaker,
 *  announced with their `title`. The save only counts how many you have read, so new events go at the end. */
export const STORY = Object.freeze([
  { id: "prologue", chapter: "序章", after: null, where: "route101", look: "prof_birch", name: "小田卷博士",
    text: "小田卷博士：救、救命啊！有野生寶可夢在追我！\n呼……得救了。我在草叢裡做調查，冷不防就被撲上來了。\n你和夥伴配合得真好！豐緣很大，帶著牠到處走走吧。" },
  { id: "1", chapter: "第 1 章", after: null, where: "petalburg_woods", look: "aqua_member_m", name: "海洋隊手下",
    text: "海洋隊手下：我在橙華森林等得腳都麻了！得文公司的文件，交出來！\n什麼，你要護著那個研究員？\n可惡，小鬼還挺行的……海洋隊在卡那茲市還有事要辦，先放過你！" },
  { id: "2", chapter: "第 2 章", after: "roxanne", where: "granite_cave_steven", look: "steven", name: "大吾",
    text: "大吾：你好，我是大吾。為了找稀有的石頭，我連石之洞窟這種地方都會來。\n你的寶可夢很有精神呢。繼續鍛鍊下去，說不定哪天會成為冠軍喔。\n那麼，我得趕路了。" },
  { id: "3-1", chapter: "第 3 章", after: "brawly", where: "slateport", look: "archie", name: "水梧桐",
    text: "水梧桐：搶個零件要花多久？原來是被一個孩子擋住了！\n我是海洋隊的老大，水梧桐。生命全都來自海洋，所以我們要讓海洋更寬廣！\n你還小，不懂也罷。但別再來礙事，否則有你好受的！" },
  { id: "3-2", chapter: "第 3 章", after: "brawly", where: "mauville", look: "wally", name: "滿充", battle: { title: "", won: "……輸了。" },
    text: "滿充：啊，是你！我和拉魯拉絲變強了很多喔！\n我想讓叔叔看看現在的我。拜託，陪我打一場！\n……輸了。我先回綠茵鎮，從頭再練起。" },
  { id: "4", chapter: "第 4 章", after: "wattson", where: "route112", look: "maxie", name: "赤焰松", place: "mt_chimney", battle: { title: "熔岩隊老大", won: "呼呼呼……這次算我讓你。" },
    text: "赤焰松：有了隕石的能量，煙囪山就會醒過來……嗯？你就是水梧桐抱怨的那個孩子？\n陸地是一切生命的搖籃，熔岩隊要讓它繼續擴張！\n呼呼呼……這次算我讓你。沒有隕石，還有寶珠呢。" },
  { id: "5", chapter: "第 5 章", after: "flannery", where: "petalburg", look: "norman", name: "千里",
    text: "千里：四枚徽章……你真的做到了。\n約好的事，爸爸不會賴帳。來橙華道館吧。\n先說好，站上場我就是館主，不會手下留情。" },
  { id: "6", chapter: "第 6 章", after: "norman", where: "route119", look: "aqua_member_f", name: "阿泉",
    text: "阿泉：啊哈哈哈！敢管海洋隊的閒事，你是膽子大，還是什麼都不懂？\n……強得真討人厭！熔岩隊已經夠煩了，現在又多了你。\n算了，我們真正要找的東西不在天氣研究所。撤！" },
  { id: "7-1", chapter: "第 7 章", after: "winona", where: "route122", look: "archie", name: "水梧桐", place: "mt_pyre",
    text: "水梧桐：熔岩隊搶先了一步，不過送神山的朱紅色寶珠，現在是我的了！\n呼呼呼……離我們的理想只差最後一步。全體，出發！" },
  { id: "7-2", chapter: "第 7 章", after: "winona", where: "route112", look: "maxie", name: "赤焰松",
    text: "赤焰松：固拉多，看看這顆靛藍色寶珠！醒過來吧！\n……怎麼回事？固拉多，你要去哪裡！\n是你搞的鬼嗎？哼，這座基地也不必留了，我要去追固拉多！" },
  { id: "8-1", chapter: "第 8 章", after: "tate_and_liza", where: "pacifidlog", look: "archie", name: "水梧桐", place: "seafloor_cavern", mon: "kyogre", gone: "不見了", battle: { title: "海洋隊老大", won: "有了朱紅色寶珠，" },
    text: "水梧桐：你竟然追到海底洞窟來了。看，沉睡的蓋歐卡多美啊！\n有了朱紅色寶珠，牠就會聽我的……什麼？我還沒動手，蓋歐卡怎麼不見了？\n外面的雨大到擋不住？不對……我要的不是這種海！" },
  { id: "8-2", chapter: "第 8 章", after: "tate_and_liza", where: "pacifidlog", look: "wallace", name: "米可利", film: true,
    text: "米可利：我是米可利，以前是琉璃市的館主。再這樣下去，豐緣會毀在牠們兩個手上。\n能讓牠們停下來的，只有烈空坐。\n天空之柱……對，一定在那裡！時間不多了，走吧！\n固拉多與蓋歐卡激烈衝突！\n天空裂開一道光，烈空坐降臨了！\n兩隻寶可夢收起怒氣，各自離去。豐緣的天空放晴了。" },
  { id: "8-4", chapter: "第 8 章", after: "tate_and_liza", where: "pacifidlog", look: "archie", name: "水梧桐與赤焰松",
    text: "水梧桐：我們拼了命做的事，在寶可夢眼裡也許根本微不足道……\n赤焰松：呼哈哈……烈空坐只動了一下，一切就結束了。\n兩人把寶珠送回了送神山。" },
  { id: "final-1", chapter: "終章", after: "juan", where: null, look: "wally", name: "滿充", battle: { title: "", won: "……還是你厲害。" },
    text: "滿充：嚇了一跳吧？我也走到冠軍之路了！\n那次輸給你，我才變得更強。這次我要贏！\n……還是你厲害。不過總有一天，我一定會追上你！" },
  { id: "final-2", chapter: "終章", after: "wallace", where: null, look: "wallace", name: "米可利",
    text: "米可利：從這裡開始，只有冠軍才能進來。\n這個房間會記下每一位冠軍，還有一路並肩作戰的寶可夢。\n來，把你和夥伴們的名字留在這裡吧！" },
]);

/** What each of the League says before you battle them and once you have won, as docs/story-lines.md has it. By key of LEAGUE. */
export const LEAGUE_LINES = Object.freeze({
  roxanne: {
    before: "我是杜娟。學校裡學到的東西，要在實戰裡才算數。\n讓我看看，你會怎麼戰鬥？",
    after: "是我輸了……看來要學的還很多。\n請收下岩石徽章。去各地的道館看看吧，你會學到更多。" },
  brawly: {
    before: "我是藤樹！在大浪裡翻滾，在漆黑的洞窟裡修行，這就是我！\n你有多少實力，全部使出來吧！",
    after: "哇！你這道浪比我想的還大！\n拳擊徽章給你。總有一天，你會讓所有訓練家大吃一驚！" },
  wattson: {
    before: "哇哈哈哈！連電門機關都攔不住你？有意思！\n那就讓老夫鐵旋，給你來點電的！",
    after: "哇哈哈哈！輸得真痛快！\n電力徽章拿去。看到你這樣的年輕人，我就高興！" },
  flannery: {
    before: "歡迎……不對，小小的挑戰者，虧你能走到這裡！\n我、我是館主亞莎！雖然剛上任，爺爺教的招式可是很燙的！",
    after: "我太想裝得像個館主了……還是做自己比較好。\n謝謝你點醒我，烈焰徽章是你的了。\n你戰鬥的樣子，有點像橙華道館的千里先生呢。" },
  norman: {
    before: "能和自己的孩子認真打一場，爸爸很高興。\n但我是館主，會全力求勝。你也別保留！",
    after: "我……輸給你了？規則就是規則，天秤徽章拿去。\n身為館主很不甘心，身為父親卻很開心，真奇怪。\n有空回家看看媽媽吧。" },
  winona: {
    before: "我是娜琪，與鳥寶可夢一同翱翔天際。\n再艱難的戰鬥，也要贏得優雅。請欣賞我們的舞步！",
    after: "能比我更優雅地指揮寶可夢的人，我第一次見到。\n請收下白羽徽章。我會再次飛起來的。" },
  tate_and_liza: {
    before: "小楓：嘿嘿，嚇到了？\n小南：呵呵，館主有兩個喔。\n小楓：不用說話，\n小南：也知道對方在想什麼。\n兩人：你贏得了我們嗎？",
    after: "小楓：我們的默契……\n小南：被打破了！\n小楓：心靈徽章給你。\n小南：你和寶可夢，比雙胞胎還要親呢。" },
  juan: {
    before: "米可利的一身本領，都是我教的。\n本來已經退休了，卻又回來守這座道館。\n閒話到此為止，請欣賞水的幻影！",
    after: "啊哈哈，精彩！你身上有耀眼的光芒。\n只是還差一點優雅……要不要借你一套衣服？開玩笑的，雨滴徽章請收下。\n八枚齊了。往東去吧，寶可夢聯盟在等你。" },
  sidney: {
    before: "歡迎！我是四天王花月。你的眼神不錯，我喜歡！\n來打一場只有這裡才有的對戰吧！",
    after: "哈，輸了！不過很過癮，沒關係。\n你有資格往前走，下一個房間見真章吧。" },
  phoebe: {
    before: "啊哈哈！我是芙蓉，在送神山修行時和幽靈寶可夢成了好朋友。\n你碰得到牠們嗎？試試看！",
    after: "哎呀，輸了。原來你和寶可夢的羈絆也這麼深。\n我想看看你們能走多遠，去吧！" },
  glacia: {
    before: "我是波妮，為了磨練冰的技巧遠道而來。\n可惜遇到的對手都太弱。你能讓我拿出全力嗎？",
    after: "你們的靈魂燒得真熱，難怪我的冰擋不住。\n去下一個房間吧，聯盟真正的可怕還在後頭。" },
  drake: {
    before: "我是四天王最後一人，龍的源治！\n要和寶可夢並肩取勝，最需要的是什麼？答不出來，就贏不了我！",
    after: "漂亮！看來你早就知道答案了，是一顆善良的心。\n去吧，冠軍在等你！" },
  wallace: {
    before: "歡迎。琉璃市那件事，你和寶可夢做得太華麗了。\n訓練家培育寶可夢，也被寶可夢培育。\n誰能和寶可夢舞得最美？就在這裡分曉吧！",
    after: "身為冠軍的我輸了……優雅得讓人嫉妒！\n光榮屬於你和你的寶可夢。從今天起，你就是豐緣的新冠軍！" },
});

/** The event to read next; null before a starter, while its battle is still to be won, and after the last one. */
export function nextStory(roster) {
  const event = STORY[roster.story];
  return event && hasRoster(roster) && (!event.after || roster.gym.badges[event.after]) ? event : null;
}

/** `id` was read to its end. Anything but the next event changes nothing. */
export const finishStory = (roster, id) => nextStory(roster)?.id === id ? { ...roster, story: roster.story + 1 } : roster;

/** What an event has to say now, and whether its battle comes next: up to there, or once you have won, from there on. */
export function tellOf(roster, { id, name, text, battle }) {
  if (!battle) return { text, battle: false };
  const at = text.indexOf(battle.won);
  return roster.storyWon === id ? { text: `${name}：${text.slice(at)}`, battle: false } : { text: text.slice(0, at).trimEnd(), battle: true };
}

/** Who from the story stands on this road or in this town, as rivalOn() has it with the event as `story`. Null anywhere
 *  but at `where`, and while the art has no picture of them yet. */
export function storyOn(X, roster, { spaceId, road }) {
  const story = nextStory(roster);
  if (!story || (story.where ? road !== story.where : !Object.hasOwn(ROAD_WILD, road)) || !X.art.walkers[story.look]) return null;
  const key = `story:${story.id}:${spaceId}:${road}`;
  return { key, look: story.look, roll: hash(`spot:${key}`), story };
}

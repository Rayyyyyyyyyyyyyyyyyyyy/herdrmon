# 劇情：主線刪減版

目標：把綠寶石的主線濃縮成 10 章，只留重大事件與必經之地，道館戰是每章的收尾。分支 `ft/story`，只在本機 commit，不 push。
共通規則沿用 [`pokemon-master.md`](pokemon-master.md) 的「共通規則」。

## 原則

- **不打擾工作**：劇情不自動彈出，玩家點 NPC 才開始，隨時可以關掉。
- **不鎖道館**：沒看劇情也能照常挑戰。事件依序排隊，不跳章；已有徽章的舊存檔從序章開始補看。
- **固定地點**（使用者 2026-12-25 決定，取代原本的「不限定道路」）：地圖照原作固定連接，劇情人物只站在單元 6 表上的地點；終章兩件事附近沒有地圖，仍在任何道路上。
  「道館」頁的「前往」直接帶你過去，所以不會卡關。名場面點了 NPC 才換到事件地圖（單元 5）。
- **名字與台詞有來源**：人名、地名用神奇寶貝百科的條目名稱；台詞依百科與原作腳本濃縮改寫，不逐字搬進版控。草稿在 [`story-lines.md`](story-lines.md)。
- 遊戲美術與錄下的畫面不進版控；只提交座標等數字，圖片在安裝時烘焙。

## 主線

順序已對照 pokeemerald `3dfc6a03` 的地圖腳本。「徽章」是該章事件出現所需的枚數。

| 章 | 徽章 | 事件（依序） | 原作地圖 | 道館戰 |
|---|---|---|---|---|
| 序 | 0 | 救小田卷博士 | `Route101` | — |
| 1 | 0 | 海洋隊手下搶得文公司的物品 | `PetalburgWoods` | 杜娟 |
| 2 | 1 | 石之洞窟遇見大吾 | `GraniteCave_StevensRoom` | 藤樹 |
| 3 | 2 | 博物館水梧桐現身；滿充來挑戰 | `SlateportCity_OceanicMuseum_2F`、`MauvilleCity` | 鐵旋 |
| 4 | 3 | 煙囪山兩隊對峙，阻止赤焰松 | `MtChimney` | 亞莎 |
| 5 | 4 | 回橙華市，父親答應應戰 | `PetalburgCity_Gym` | 千里 |
| 6 | 5 | 天氣研究所擊退海洋隊 | `Route119_WeatherInstitute_2F` | 娜琪 |
| 7 | 6 | 送神山兩顆寶珠被奪；熔岩隊基地固拉多甦醒 | `MtPyre_Summit`、`MagmaHideout_4F` | 小楓與小南 |
| 8 | 7 | 海底洞窟蓋歐卡甦醒 → 琉璃市對決 → 天空之柱 → 烈空坐平息 | `SeafloorCavern_Room9`、`SootopolisCity`、`SkyPillar_Top` | 亞當 |
| 終 | 8 | 冠軍之路滿充再戰；打倒冠軍後進名人堂 | `VictoryRoad_1F`、`EverGrandeCity_HallOfFame` | 花月、芙蓉、波妮、源治、米可利 |

不能改錯的因果：

- 赤焰松拿**靛藍色**寶珠喚醒固拉多，水梧桐拿**朱紅色**寶珠喚醒蓋歐卡。固拉多先醒，在第 7 枚徽章之前。
- 千里在拿到 4 枚徽章前不應戰。
- 琉璃道館在兩隊首領離開後才開門，所以亞當排在烈空坐之後。
- 米可利在琉璃市的覺醒神殿指引主角去天空之柱，最後以冠軍身分出現。

刪掉的事件，需要時用一兩句台詞帶過：流星瀑布的隕石、潛水艇被搶與海洋隊基地、太空中心、得文公司的後續委託。
完全不做：迷路與解謎、秘傳招式、勁敵、支線、華麗大賽、對戰開拓區。

## 單元（各自測試通過、各自 commit）

1. **劇情對話**
   - 新檔 `mods/herdrmon/story.js`，只有資料與純函式。`STORY` 是依序的陣列：`{ id, chapter, after, look, name, text }`。
     `after` 是要先打贏的對手 key（`LEAGUE` 的 key，序章與第 1 章是 `null`）。道館一定依序打，所以不另外記徽章數。
     台詞用 [`story-lines.md`](story-lines.md) 的原文，`／` 換成換行，開頭加「名字：」。8-2 與 8-3 合成一個事件，由米可利說；其餘一列一個，共 15 個事件。
   - 存檔 `herdrmon.trainer` 加 `story`（已看完的事件數），`readRoster()` 補 0。事件只能接在最後，不能插入中間。
   - `nextStory(roster)`：下一個事件，條件不足、還沒選夥伴或全部看完時是 null。
     `finishStory(roster, id)`：只有 `id` 正是下一個事件時才加 1，否則回傳原物件，所以重複按不會跳過事件。
   - `rivalAt()` 先看劇情 NPC，沒有才是路上訓練家。劇情 NPC 給同樣的 `{ key, look, roll }`，再帶 `story`。
     站位、走過去、畫法沿用現有函式；走到之後開對話，不開戰。沒有道路的地圖、demo、`checking()` 一樣沒有。
     提示文字改成「<名字> · 點一下說話」。
   - 對話用 `showDialogue()`，`allowInSplit: true`、不綁 `focusAddress`，**不搶鍵盤焦點**：玩家可能已經回到終端打字。
     最後一頁只有一個選項「好」，`onSelect` 讀最新存檔、`finishStory()`、存檔。中途關掉、換空間都不算，NPC 還在，可重看。
   - 「道館」頁一行說明：有事件時寫章節與要找誰（路上），否則寫要先打贏誰，全部看完就不顯示。
   - 走路圖加 `wally`、`wallace`、`aqua_member_m`、`aqua_member_f`（阿泉用後者）到 `tools/editions/emerald.mjs`。
     已安裝的舊素材缺任何一張時，`artManifestCurrent()` 要判定需要重新烘焙。素材還沒更新時不能出錯，那位 NPC 先不出現，也不擋住訓練家。
2. **道館戰前後對話**
   - 台詞用 [`story-lines.md`](story-lines.md)「道館、四天王與冠軍」表的原文，`／` 換成換行，放在 `story.js`，以 `LEAGUE` 的 key 對應 `{ before, after }`。測試逐字比對文件，13 位都要有。
   - **開戰前**：在「道館」頁按「挑戰」後，先顯示對手立繪、名字與 `before`，再按「開始對戰」才呼叫現有的 `takeOn()`；「返回」回到清單，不算挑戰、不改存檔。
   - **戰後**：贏了，在現有的結果框裡、獎勵文字上方顯示名字與 `after`。輸了照舊，不顯示。
   - 重複挑戰四天王與冠軍（`isRematch()`）時兩段都不播，直接開戰，和現在一樣。輸過再挑戰還沒贏的對手，照樣顯示 `before`。
   - 規則、獎勵、休息、存檔格式都不變。Esc 與鍵盤操作跟對戰選單的現有做法一致。
   - 不改 `battle*.js`、`world.js`。
3. **烈空坐過場**
   - 「蓄力」已由使用者同意（2026-12-25），六段都試錄成功，逐行特效不必簡化。原型與說明在本 worktree 的 `.cache/ray-scene/README.md`。
   - **錄製**：把原型整理成 `tools/ray-scene/`，做法比照 `tools/move-films/`（從 `.cache/pokeemerald` 取原始碼、一支腳本重跑）。
     輸出一個 gz 檔到 `tools/editions/`：每三格一筆，只有數字，例如暫存器、sprite、哪張圖載到哪裡、調色盤的來源與淡化程度、逐行值。
     **不可包含遊戲的像素、色盤顏色或 tilemap**，那些在安裝時從原始素材讀。
   - **烘焙**：`tools/build-art.mjs` 用這些數字和原始圖合成每一格（只要中間 240 × 112），存成圖片與一份索引，素材加版本欄位，
     `artManifestCurrent()` 缺了就要重新烘焙。`graphics/rayquaza_scene/` 加進素材下載清單。相同的畫面只存一張。整套約 4 MB，超過 6 MB 要說明。
   - **驗收**：合成結果與原型 C 繪圖端的輸出逐像素相同，六段全部比對，用腳本證明。
   - **播放**：8-2 按下「好」、存檔之後，在 World 範圍內全畫面播對峙到趕走兩隻（第 1–5 段，約 44 秒，第 0 段不用），等比例放大、上下黑邊。
     點一下或按「略過」就結束，結束後回到原本的道路。不搶鍵盤焦點。先存檔再播，所以略過、關掉、重開都不影響進度，也不會重播。
     切換空間、World 被隱藏、有 agent 變成等待指令時立刻結束。動畫關閉或素材不存在時不播，8-2 的台詞已經交代結果。
     圖片分段預先讀取，不一次載入全部。
   - 這個單元不做音效與配樂。
   - 不改 `pokemon.js`：`ft/battle-ui` 正在重做那一頁。
4. **劇情對戰**

   | 事件 | 對手 | `trainer_parties.h` | 台詞從哪裡切開（字句不改） |
   |---|---|---|---|
   | 3-2 | 滿充 | `WallyMauville` | 「……輸了。」之前 |
   | 4 | 赤焰松 | `MaxieMtChimney` | 「呼呼呼……這次算我讓你。」之前 |
   | 8-1 | 水梧桐 | `Archie` | 「有了朱紅色寶珠，」之前 |
   | 終-1 | 滿充 | `WallyVR1` | 「……還是你厲害。」之前 |

   - **隊伍**：由 `tools/build-growth.mjs` 產生，和館主放在同一個資料檔。沒有指定招式的，用原作規則（該等級學會的最後四招）。新招式接在最後，不能改變既有編號。
   - **流程**：點 NPC（有事件地圖的照舊換圖）→ 讀完切開前的台詞 → 最後一頁的選項是「對戰」→ 回到道路，開啟「我的寶可夢」視窗，用和道館相同的對戰畫面與操作。
     贏了先存檔；關掉視窗後，World 自動接著播切開後的台詞（有事件地圖的再換一次圖，海底洞窟的蓋歐卡照舊睡著再消失），讀完按「好」才算看完事件。
   - **存檔**：`herdrmon.trainer` 加一個欄位，記住已經打贏的事件 id，`readRoster()` 補預設值。重新載入後點 NPC 直接從切開後的台詞開始，不必重打。
     舊存檔已經看過的事件不會補打。
   - **輸了或認輸**：可以馬上再點 NPC 重來，不影響道館的休息，沒有損失，用掉的對戰道具照現有規則。
   - **獎勵**：和路上訓練家一樣給經驗值，不給道具與徽章。圖鑑照舊記錄看過的寶可夢。
   - 「道館」頁的清單、徽章數、`nextLeader()`、`isRematch()` 都不變，劇情對手不出現在清單。進行中的對戰照現有的 `ongoing` 規則，關窗不能逃掉。
     道館對戰還在進行時不能開始劇情對戰，要說明原因。
   - 立繪取自 `graphics/trainers/front_pics/`，加進烘焙與 `artManifestCurrent()`。場景沿用已有的 `battle` 背景。沒有立繪時照樣能打。
   - 稱號：滿充不加，赤焰松是「熔岩隊老大」，水梧桐是「海洋隊老大」。
   - 盡量沿用 `startChallenge()`、`settleChallenge()` 與對戰畫面，不另寫一套。不改對戰規則（`battle-rules.js`）。
5. **名場面地圖**（使用者 2026-12-25 決定要換圖）
   - 三張，layout 取自 `.cache/pokeemerald`：事件 4 用 `LAYOUT_MT_CHIMNEY`，7-1 用 `LAYOUT_MT_PYRE_SUMMIT`，8-1 用 `LAYOUT_SEAFLOOR_CAVERN_ROOM9`。其他事件留在道路上。
   - 只烘焙名場面附近的一塊（`crop`），大小與現有道路相近。NPC 站在原作 `map.json` 裡同一個人的位置，主角站在旁邊、面對面。
     位置要可走，主角與 NPC 在最窄與一般寬度都看得到、不被對話框蓋住。
   - 在 `STORY` 的事件加一個欄位指向地圖。這三張不能被當成道路、道館或 agent 的場景選到。
   - 流程：在道路上點 NPC，主角照舊走到旁邊，畫面淡出，換成事件地圖並開啟對話。看完或中途關掉都淡出，主角回到道路上原本的位置。沿用 `DOOR_FADE_MS` 的淡入淡出。
   - 地圖只是暫時的舞台：不改 `herdrmon.roads`，不寫進存檔。中途關掉或重開都在原本的道路上，可重看。看完才照舊加 1。
   - 舞台期間不畫 agent 與寶可夢（例外：海底洞窟的蓋歐卡先睡在水面上，說到「不見了」後消失，使用者 2026-12-25 決定），也沒有野生寶可夢、訓練家與出口，點地面不會走動。
     有 agent 開始等待指令、切換空間、World 被隱藏時，立刻結束舞台，不算看完。判斷沿用過場的做法，共用同一份，不要再寫一次。
     開始前就在等待的 agent 不算。
   - 地圖還沒烘焙時，在道路上直接對話，和現在一樣。`artManifestCurrent()` 缺任何一張都要重新烘焙。動畫關閉時仍換圖，只是不淡入淡出。
   - 順手修正單元 3：連點兩下「好」會立刻略過過場，而且不會重播。過場開始後 500 毫秒內的點擊不算略過。
   - 不改 `pokemon.js`、`battle*.js`、`league.js`：`ft/battle-ui` 正在改。

6. **地圖連接與固定地點**（分支 `ft/story-map`，分三個 commit，每個都要通過 `node tools/check.mjs`）

   **6a. 111 號道路**
   - `emerald.js` 的 `locations` 加 `route111`（`LAYOUT_ROUTE111`，整張、不裁切），名稱「111 號道路」，配樂照遊戲的 `mus_route111`。
   - 它不屬於任何城鎮，`towns[].route` 不變。`tools/build-growth.mjs` 的 `ROAD_WILD` 改成涵蓋所有道路，用腳本重新產生 `battle-data.js`，不手改；除了多出 `route111`，其他產生的內容不能變。
   - `scenes.js` 的 `roadsOf()` 改以 `ROAD_WILD` 的 key 為準，所以 111 也有大量出沒與路上訓練家。

   **6b. 固定連接**
   - `emerald.js` 加 `links`：每列是一條雙向連接，兩端各是 `[地圖, 方向, 格子?]`。沒寫格子就用那一側邊緣的所有可走格子（`roadExits()`）；寫了就只用那一格。格子和 `scene.anchors` 一樣，從裁切後的左上角算起。

     | 一端 | 另一端 | 原作 |
     |---|---|---|
     | `littleroot` up | `route101` down | 相鄰 |
     | `route101` up | `oldale` down | 相鄰 |
     | `oldale` up | `route103` down | 相鄰 |
     | `oldale` left | `route102` right | 相鄰 |
     | `route102` left | `petalburg` right | 相鄰 |
     | `petalburg` left | `route104` right | 相鄰 |
     | `route104` up `[11, 1]` | `rustboro` down | 橙華森林 |
     | `rustboro` right | `route116` left | 相鄰 |
     | `route116` up `[47, 9]` | `verdanturf` up `[8, 2]` | 卡綠隧道 |
     | `verdanturf` right | `route117` left | 相鄰 |
     | `route117` right | `mauville` left | 相鄰 |
     | `mauville` down | `route110` up | 相鄰 |
     | `route110` down `[9, 41]` | `slateport` up `[18, 9]` | 相鄰，中間一段略過 |
     | `route104` left `[17, 13]` | `dewford` up | 船 |
     | `dewford` right | `slateport` right `[28, 13]` | 船 |
     | `mauville` up | `route111` down | 相鄰 |
     | `route111` left `[0, 68]` | `route112` right | 相鄰 |
     | `route111` left `[0, 9]` | `route113` right | 相鄰 |
     | `route112` left `[18, 8]` | `lavaridge` right | 相鄰 |
     | `route113` left | `fallarbor` right | 相鄰 |
     | `mauville` right | `route118` left `[3, 9]` | 相鄰，隔著水 |
     | `route118` up | `fortree` left | 略過 119 號道路 |
     | `fortree` right | `route120` up | 相鄰，中間一段略過 |
     | `route120` right | `route121` left | 相鄰 |
     | `route121` right | `pacifidlog` left | 船 |

   - 走到出口就到連接的另一端，從那一端的出口進場。`randomRoad()` 與它的測試刪掉，不留相容路徑。表上沒有的邊緣不畫箭頭，也不能離開。另一端還沒烘焙的連接當作不存在。
   - 城鎮也能走進去：`fieldMapOf()` 接受已烘焙的城鎮 key。`herdrmon.roads` 格式不變，舊存檔照讀。空間還沒走動過時，照舊顯示 `town.route`。
   - 城鎮裡沒有路上訓練家與大量出沒；野生寶可夢照現有 `landPool()` 對非道路的規則。事件地圖、道館、demo、`checking()` 照舊沒有出口。
   - 固定站著的人（`standingTile()`）要避開實際的出口，包括單格出口。

   **6c. 劇情定點**
   - `STORY` 每個事件加 `where`（地圖 key；終章兩件是 `null`，照舊在任何道路上）：

     | 事件 | `where` | 事件 | `where` |
     |---|---|---|---|
     | prologue | `route101` | 6 | `route118` |
     | 1 | `route104` | 7-1 | `route121` |
     | 2 | `dewford` | 7-2 | `route112` |
     | 3-1 | `slateport` | 8-1 | `pacifidlog` |
     | 3-2 | `mauville` | 8-2 | `pacifidlog` |
     | 4 | `route112` | 8-4 | `pacifidlog` |
     | 5 | `petalburg` | final-1、final-2 | `null` |

   - `storyOn()` 只在 `where` 給人，城鎮也可以。人不在這裡的道路上照舊有路上訓練家。
   - 「道館」頁改成「<名字>在<地名>等你說話。」，加「前往」按鈕，把目前的空間帶到那裡；已經在那裡時顯示「已經在那裡」且不能按。和大量出沒的按鈕共用同一段程式。`null` 時文字照舊、沒有按鈕。
   - 事件地圖、劇情對戰、過場、對話與存檔都不變；換地圖後照舊能接續打贏的劇情對戰。

   **測試**（看得到的結果，不比對原始碼）：從任一張圖走得到其他每一張；每條連接走過去再走回來會回到原本的圖；每個出口在烘焙好的圖上可走（沒有素材時略過，做法照 `install.test.mjs`）；每個 `where` 都在連接圖裡；劇情人物只在 `where` 出現；「前往」會移動空間。

   **不做**：迷路、解謎、秘傳招式、119 號與水路的地圖、地圖上指向劇情的箭頭、連接的設定選項。

   **環境**：新 worktree 沒有素材。要烘焙或產生資料時，把主資料夾的 `.cache/pokeemerald` 與 `.cache/growth` 複製（`cp -Rc`）進這個 worktree 的 `.cache/`，不要用連結，也不要寫進主資料夾。

## 美術現況

- 已烘焙走路圖：小田卷博士、大吾、水梧桐、赤焰松、千里與各館主、滿充、米可利、海洋隊手下（男、女）。
- 只有原始圖、還沒烘焙：熔岩隊手下。
- 八座道館、101 號道路、琉璃市傳說場景、煙囪山、送神山、海底洞窟的地圖已在 `editions/emerald.js`；其餘事件地圖都沒有。

## 完成條件

- 測試驗證玩家看得到的結果：每個事件都能依序看完；重新載入不重播也不漏；中途關掉不算；舊存檔直接可讀；沒選夥伴、demo、`checking()` 時與現在相同。
- 每段台詞在最窄與一般寬度都能分頁顯示，不漏字。台詞由使用者過目後才算完成。
- `AGENTS.md` 列的檢查全部通過；更新 `model-and-cast.md`、`overworld-and-weather.md`、`state-and-invariants.md` 與 `log.md`。

## 禁區

- 不改 emulator、layout、hook、CI，不加相依套件，不 push。
- 不執行 `tools/install.sh`、`herdr-app check`：會動到使用者正在用的安裝，由主 session 處理。
- 不做分支劇情、多結局、任務系統，也不為它們預留欄位。

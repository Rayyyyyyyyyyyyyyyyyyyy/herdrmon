# Model & Cast

`mods/herdrmon/model.js` turns live Herdr entities (`spaces()`, `agents()`, `panes()`, `terminals()`) into a single consistent cast so `Party`, `World`, `PaneHead`, `Bar`, and `TabsMenu` always agree.

## Mapping Rules

| Herdr Entity | Pokémon Concept | Details |
|---|---|---|
| Focused terminal (you) | Player Trainer (`Brendan` / `May`) | Single human trainer in `World`; `Options` uses Brendan/May sprite buttons and a Game color labeled Emerald/Ruby/Sapphire, persisted as sprite-compatible `herdrmon.trainerColor` values `green`/`red`/`blue` and applied to both outfit and chrome. Runs on one map, uses Gen 3 Fly between outdoor maps, and enters/exits interior scenes without Fly. |
| Space | Town / Route | `towns()` delegates to `assignTowns()` (`spaces.js`); first-seen order across 12 towns, linked worktrees inherit main repo's town with `Route 101–134`. |
| Agent | Partner Pokémon | Appears alone on land, swims if Water-type, or rides on a Surf stack. Species line comes from `partnerOf()` (`shared("herdrmon.partners")` override or `X.partners[key]`); `isWaterMon()` in `editions/pokedex.js` recognizes only own entries of `TYPES`, and custom uploads are never assumed to swim. |
| Sub-agent (`t.parent` or hook) | Party Pokémon | Up to 8 shown on verified nearby tiles in `World` (and as compact interactive rows beneath the parent card in `TEAM`). Water-type subs may use `surf`; others remain dry. `mergeParentSubagents()` combines `hc run` child terminals (`kind: "terminal"`) with hook records (`kind: "hook"`, kept for `SUBAGENT_DONE_TTL_MS = 15000` after finishing). Species is picked from `X.party` via `hash(id)`. |
| Plain shell | Townsperson | Dressed by `jobOf()` (`X.jobs` regexes matching `program.key` / `name`: hiker, scientist, artist, fisherman, sailor, cameraman, nurse) or hashed from `X.townsfolk`; turns to face `Brendan` / `May` when visited. Only the core's `revive.agent` marker attaches a fainted partner (`ko`) to a shell. A working agent can return to a shell on a normal exit or suspend, so that transition alone plays a recall, not a KO. |

## Activity Metadata

`cast()` indexes `terminals()` by address and copies only string-valued `herdrmon.*` labels (capped
at 128 characters) onto agent, sub-agent, and shell entries. It also preserves explicit tab/pane
names and cleaned terminal titles (`tabName`, `paneName`, `title`) so `scenes.js` can prefer
`herdrmon.scene`, `herdrmon.activity`, and `herdrmon.interaction` while using names/titles as a
specific-word fallback. Set an explicit location with
`hc label <terminal> herdrmon.scene=gym`; generic status values alone do not move an agent out of
its assigned town. `herdrmon.activity=idle|rest|sleep` explicitly selects the baked Rest House,
while an ordinary idle status or a title containing only `idle` remains in town. Scene participant
binding preserves each actor's terminal address, parent/root address, source (`agent` or `sub`),
interaction role, group, and space so Arena/Legends can co-render identities from the regional cast
without changing the locally observed cast or persisted levels. `interactions.js` keeps the
nested actor and its `rootAddress` when a kept terminal temporarily appears in both `regionCast`
and `parent.subs`, merging labels from the standalone row. The visible anchor is looked up
separately: an unplaced child never inherits its parent's tile. Actions and Poké Ball effects
use `person.address` and `subParent`, not a generated sprite ID.

Agent entries keep `rawStatus` from Herdr alongside the acknowledged `status` used for map and
sidebar indicators. Dialogue snapshots use `rawStatus` when a blocked prompt needs `hc send --force`.
World also uses it for task completion: acknowledging a blocked prompt is not a level-up.
Before the first status report, a recognized foreground agent is cast as idle, not as a townsperson.
Finishing a turn changes the emote and possibly the level, not field presence.
`tabSettled` comes from the actual tab, never from focus; an explicit terminal `state: "finished"`
is different from turn `status: "done"`. Recalled entries remain available in TEAM and inspectors.
Hook children have their own background/finish signals, including a `finishedAt` on error.

## Your Own Pokémon (`roster.js`, `growth.js`, `league.js`, `story.js`, `battle.js`, `pokemon.js`, `party-menu.js`, `summary-screen.js`)

Until a starter is chosen, everything below under *Levels & Evolutions* applies as before. Afterwards
Pokémon belong to the player and sessions only borrow them.

- `roster.js` holds pure edits over `shared("herdrmon.trainer")`: a party of six, the bag (電腦 in the UI; every other
  mon), Day Care, items, Pokédex and `duty` (`rollKey → { mon | null, working }`). `Bar.settleRoster()`
  runs `settle()` after the roll reconciliation; `pokemon.js` runs the player's edits. `settle()` returns
  the same object when nothing changed, so quiet ticks neither copy nor save.
- Agents take the first free party member, sub-agents the longest-rested bag member. `mon: null` is a
  rental: level 5, never grows, replaced between tasks once a mon is free. A duty ends 10 s after its
  actor disappears, and never while its machine is unreachable.
- `swapIn()` trades a bag mon or another party member with a party member and hands over its session;
  two on duty trade sessions. It is refused while either is working (the task pays whoever started it),
  or when the bag mon is itself on duty. The summary of a party member on duty lists who can go out instead,
  and during a task only says to wait for its end.
- `working → done | idle` pays once (the flag is saved, so a reload can't repeat it): EXP and effort
  from the encounter in `rolls.wild`, the foe joins `wild` (1 in 8 for a species
  already caught), 1 in 4 for an item, and 256 steps for friendship, eggs, Day Care and Pokérus.
- A wild Pokémon's form fits its level (`wildForm()` in `growth.js`), in the field, on the road's trainers and in `wild`; `readRoster()` corrects foes of older saves. Only evolutions by level count.
- Nothing is caught by itself. `wild` holds up to `WILD_CAP = 10` foes with the ball of the agent's model
  (`poke` when unknown); beyond that the oldest non-shiny one leaves. The 野生 tab throws one ball at one or
  all of them (`throwBalls()`: caught ones go to the PC, never the party) or lets them go (`letGo()`). The
  outcome is saved on click; `ballFxFrame("catch" | "escape")` only replays it. TEAM shows how many wait.
- **Legendaries (`meetLegend()`):** With all eight Badges each finished task has a 1 in 40 chance to add one of
  `X.legends` you haven't caught and that isn't waiting, at level 50. Bar passes the weather: a drought calls Groudon,
  rain Kyogre, anything else one of the rest. It takes `LEGEND_BALLS = 10` throws (`balls` counts down), never makes room for
  others and is left out of 全部丟球. Its ball is the model's, but a Master Ball becomes an Ultra Ball.
  The wild tab draws each foe and each throw on the battle screen's grass (`battleScene()` cropped to the foe's half). A ball that holds clicks shut at
  `CAUGHT_MS`: it darkens, three stars fly out and flicker, and it brightens again.
- **Shiny Pokémon:** Any ball catches them (`throwBalls()`), legendaries included, so their card offers no Master Ball.
- **Master Ball (`items.master_ball`):** Never drops and can't be held. One throw always catches; a full PC spends none.
- **Pokédex milestones (`MILESTONES`, `claimPrize()`):** Eight fixed prizes from 10 to 386 species caught, collected
  in the 圖鑑 tab. `prizes` holds the ones collected, so older saves can still claim theirs.
- **隊伍, 電腦 and 培育屋** look like the game's screens. A selection is only `sel` (a mon's id) and `page` (the Box); the hand is drawn on
  `sel`. `shown()` decides who the summary is about: `sel` while the tab has it on show, else the tab's first, so another Box shows its own first one.
- **The summary** beside 隊伍, 電腦, 道具 and 培育屋 is Emerald's own (`summaryScreen()` in `summary-screen.js`), as wide as its column: 寶可夢資訊, 寶可夢能力 and 對戰招式 (`SHEETS`),
  turned by the dots or `◀` / `▶` and kept in `sheet` for the next Pokémon. There is no original trainer or ribbon here, so egg groups and friendship take their places. An egg has one page.
  `moveRows()` (`pokemon.js`) gives the moves their clicks: pointing at one describes it, a click lists what can replace it below, or forgets it for the move in `learn`, which opens this page by itself.
- **The hexagon** below it (`ivChart()`) has a stat at every corner with its IV's grade (`ivGrade()` in `growth.js`, the later games' judge), its IV and its effort; the yellow shape reaches a corner at 31.
- **隊伍** is the party menu of the left column at its own size (`partyMenu()` in `party-menu.js`, `COLUMN` and `TAB`), with everything written out. An empty slot opens 電腦.
- **電腦** fills Boxes of 30 with what `boxList()` leaves after sorting and filtering, and draws one with `drawBox()` (`pc.js`), which the
  [agents' PC](overworld-and-weather.md#pc-boxes-pcjs-pc-modeljs) shares. `◀` / `▶` go round, the Box name lists them all, arrow keys move the hand (`pcMove()`) and never rest on an empty cell.
  複選 (`picks`) picks several across Boxes and filters and releases them together, after asking. Each one released leaves a Rare Candy (`release()`). One on duty can't be picked.
- **培育屋** shows the two guests in the yard, cut from Route 117's picture (`YARD`), or on plain grass without it. `pairing()` (`growth.js`) returns
  the chance of an egg and why there is none; `compatibility()` is its chance. While a place is free, a smaller Box offers the PC: next to one guest, those who don't
  match are dimmed and 只看合得來 hides them. `eggBlock()` (`roster.js`) tells whether the party or the PC is too full to take the egg.
- A party member's battle also gives every other party member half its EXP and all its effort (all the EXP
  with an EXP Share). A sub-agent's battle only trains the mon that fought.
- `growth.js` follows Emerald: six EXP curves, base stats, IVs, EVs (255/510), natures, gender,
  abilities, level-up moves, all 15 evolution methods, breeding with three inherited IVs. Its table
  `editions/growth-data.js` is generated by `tools/build-growth.mjs` from the pinned pokeemerald.
- **Move tooltips (`moveTip()` in `pokemon.js`):** type, power, accuracy and PP as the battles here use them, then the official text
  from `editions/move-text.js` (`tools/build-names.mjs`). One that can't be picked now says why (`barredBy()` in `battle.js`).
- Names on screen are the official Traditional Chinese ones in `editions/names.js`, generated by
  `tools/build-names.mjs` from a pinned PokeAPI. `monLabel()`, `moveLabel()` and `pickAttack().name` read it;
  saves, art and rules keep the English keys. The sprite picker finds both languages.
- Evolution reuses `evolution.js`: `partnerOfMon()` spans the last step as `[from, level, to]`.
  **Stop (B)** restores the old species until the next level instead of writing `herdrmon.everstone`.
- Differences from the games: trades use a Link Cable item, the clock is the computer's, there are no
  TMs or contests, and an Everstone does not pass on a nature.

### Choosing moves

- `learnable(mon)` (`growth.js`) lists what a Pokémon could know instead: level-up moves up to its level, its earlier forms' too, and those of the TMs and HMs it can use (`tm` in `GROWTH`). `setMove()` (`roster.js`) swaps one in, free, or fills a free slot; it refuses while a move waits in `learn`. The summary opens the list under a clicked move. A Gym battle keeps the moves it began with.

### Trainer battles

- `battle.js` plays a battle by turns: `openBattle()`, then `takeTurn(battle, { move } | { to } | { item, to }, rand16)` until `wonBattle()` isn't null. A switch or an
  item costs the turn, except a switch after a faint; the foe never switches and sends its next one in order. `movesOf()` is what you may pick: the moves with PP left that nothing bars, the one it is locked into,
  or only Struggle. `heldBy()` says why it can't be called back, and `passesOn()` whether Baton Pass asks whom to. Moves go by priority, then by speed.
- Attacks follow Gen 3's damage formula: `statsOf()`, physical or special by type, same-type bonus, both of the target's types, critical hits, the 85–100% roll and accuracy.
- **What moves do (`battle-rules.js`):** all 347 work, each by its effect's entry in the table `EFFECTS`; `battle.js` never asks for a move or an ability by name. `AILMENTS` has the status conditions and
  everything else that lasts, with the words for each phase, and `WEATHER` rain, sun, sandstorm and hail. A new rule is a new entry there. Moves without a use one against one (Teleport, Helping Hand) fail.
- **Abilities (`ABILITIES`, same file):** 71 of the 76, from both sides' `abilityOf()`; the other five have no use here, and `tools/battle.test.mjs` lists why. `traitOf()` is the one way to ask for one.
  Those that act on entry run from `opening()` and on every switch, once both sides have one out. A fainted owner's ability still acts but isn't named.
- **What lasts how long:** `status` and `pp` last the battle; types, ability, `stages`, `confused` and `now` until it leaves the field, when badly poisoned starts over; `turn` one turn; a side's `fx` (Reflect, Spikes, Wish…)
  whoever is out. Transform, Mimic and Sketch keep what it was in `own`. Nothing of it is saved. At the end of a turn come walls and Wish, the weather, each one's own damage and healing, Future Sight, Perish Song and then
  the foe's next one. Both may faint in one; whoever loses the last one first has lost.
- **Held items (`HOLDS`, same file):** every one with a use in battle but the Berries works for both sides, and leaders hold what else they hold in Emerald, Flannery's White Herb (`item` in `LEADERS`). `heldOf()` is the one way to ask. `consume()` (`battle.js`) lets those that
  act by themselves do so: herbs at once, the others at the end of a turn. What was used up (`ate`) is taken from the save by `settleChallenge()`, won or lost; what was knocked off, stolen or swapped goes back.
  Only you can take or swap items, as in the games' trainer battles. The 34 marked `gear` in `ITEMS` drop together, about one find in six. The six Berries in the game (`clears`) aren't for battles: each sets one stat's effort to 0. A Gold Bottle Cap, which Emerald doesn't have, makes all IVs 31.
- **Left out:** moves that take two turns take one at half the power, except Solar Beam in the sun, and nobody faints of its own Explosion.
- **The foe (`foeMove()`):** its move with the highest expected damage, or Struggle. When that can't make yours faint at once, half the time a status move that would do something and that it hasn't used.
- **Items for battles (`kind` 對戰用 in `ITEMS`, `roster.js`):** Super and Hyper Potion, Full Heal, Revive and Elixir drop like any other and can't be given to a Pokémon. `helps()` says where one does anything.
  `choose()` (`pokemon.js`) takes it from the newest save with `useUp()` before the turn, so a restart doesn't bring it back.
- `fight(mine, foes, rand16)` plays both sides at once with their best attacks alone and without PP, effects, priority or abilities (`battle.plain`). It returns `{ won, rounds }` and changes nobody; a test holds its results to a recorded hash.
  `TURN_CAP` turns without a winner is a loss.
- `league.js` holds the 道館 tab's rules. `LEAGUE` is the eight Gym Leaders, the Elite Four and Wallace, in order,
  with their Emerald parties from `editions/battle-data.js`. `startChallenge()` sends the whole party and `settleChallenge()` applies the result to the roster as it is by then. A win pays 1.5× EXP for each foe
  through the usual sharing (`reward()`), the Badge and a fixed prize, once. After a loss the party rests (`gym.rest`) until any task is done.
  Once beaten, the Elite Four and Wallace battle again without limit (`isRematch()`), for EXP only and with no rest after a loss; Gym Leaders don't.
- Each of the 13 speaks before the battle and once you have won it (`LEAGUE_LINES` in `story.js`, by `LEAGUE` key, the lines of `docs/story-lines.md`; a test compares them).
  挑戰 opens `meeting()` (`pokemon.js`): portrait, name and `before`, with 開始對戰, which calls `takeOn()`, and 返回, which changes nothing. Neither is kept: another tab or a closed window goes back to the list.
  `after` stands above the prize in the result, only when the battle won the Badge. A rematch (再戰) has neither.
- **Battles of the story:** `STORY_FOES` (`league.js`) is Wally in 3-2 and `final-1`, Maxie in 4 and Archie in 8-1, by event id, with their Emerald parties (`STORY_PARTIES`). They use the same
  `startChallenge()`, `settleChallenge()` and screens, on grass and with a Gym Leader's music, but aren't in the 道館 list, `nextLeader()` or the Badges. `leaderBlock()` lets one start only while its event is next
  and not won yet (`storyWon`). A win pays 1.5× EXP and sets `storyWon`; a loss costs nothing, not even a rest. The window starts one when it is opened with `story` (the event id), or goes on with it;
  while a Gym battle is still going on it shows that one and says to finish it first.
- You play these battles: `command()` (`pokemon.js`) shows the menu that is open and `orders()` lists what can be done in it, for the mouse and the keys (`press()`) alike. `battle-menu.js` draws
  them as Emerald does, at the places its window templates give: what to do and which move under the scene, the party and the Bag over the whole screen. 逃走 asks whether to give up, which counts as a loss. The result is saved the moment it is decided.
  The battle is kept in memory (`ongoing`) when the tab or window closes, and is dropped without a loss when the app restarts.
- Each turn plays as in the game: `beatsOf()` (`battle.js`) turns its `rounds` into timed beats
  (the leader's portrait, Pokémon sent out or called back, a move, the hit, what else happens, a faint, the end) and `replay()` (`pokemon.js`) draws the beat of the moment
  with `battleScene()` and `hpBox()` (`battle-scene.js`) and the message box. The eight Gyms share one hall; the Elite Four and Wallace have their own.
  A turn can be skipped; without animations it is told in words. The films of the two who fight are read while you choose.
- `node tools/battle-balance.mjs` prints how often a fair party beats each leader. At Roxanne's levels it wins about 68%, five
  levels lower 6%, fifteen higher 100%. It uses `fight()`, so it knows nothing of status moves or items.
- Trainers on the road still battle by themselves, with `fight()`; see [Overworld & Weather](overworld-and-weather.md).
- **The story (`story.js`):** `STORY` is Emerald's main plot in 15 events: `{ id, chapter, after, where, look, name, text }`, `battle` on four, `place` on
  three, the [map](overworld-and-weather.md) they are told on, and `film` on 8-2, which plays Rayquaza's cutscene. The lines are
  those of `docs/story-lines.md`; a test compares them. The save counts the events read (`story`), so new ones may only go at the
  end. `nextStory()` gives the next one once you have a starter and have beaten `after` (a `LEAGUE` key), and `finishStory()`
  moves on only from that one. `tellOf()` gives what an event has to say now: with `battle` up to the battle, or once it is won
  (`storyWon`) the rest, again with the speaker's name first. Nothing depends on it: Gyms open as before, and an old save starts at the prologue.
  The speakers stand on the [map](overworld-and-weather.md) `where` names. The 道館 tab says whom to look for and where, with 前往 to take the
  space there once that map is baked (`goTo()`, the swarm's button too), or whom to beat first.
- `tools/build-growth.mjs` also generates `editions/battle-data.js` (`MOVE_STATS`, `TYPE_CHART`, `LEADERS`, `STORY_PARTIES`, `ROAD_WILD`, `ROAD_RATE`).
- The foe on screen is the one paid out and left waiting: `wildEncounter()` derives its level from the PID and
  your Pokémon's level, and `wildFoe()` notes a foe met on water in `herdrmon.wildSeen` for `Bar`, which
  settles against the rolls from before the tick, so a task ending as the minute turns keeps its foe.
- Attack effects change every `TURN_MS` (3 s, `attacks.js`) by the clock, so World, Party, Sanctuary and the battle screen show the same move; `redrawEachTurn()` (`kit.js`) redraws them. `pickAttack()` goes through the attacks a Pokémon knows; one without its own effect borrows one of its type.
  Limit: a foe on water that no view has drawn is settled from the land pool.
- **The game's own animations (`move-films.js`):** Every move plays in the battle scenes as in Emerald, whichever side uses it.
  `tools/move-films/record.sh` runs pokeemerald's own animation code natively and writes where each picture is in every third game frame to
  `tools/editions/emerald-films.json.gz` (no pictures in it); the bake makes one `battle/films/<move>.json` each, read on first use by `filmOf()`.
  One longer than its turn plays faster. `BattleView` redraws itself only while a film plays. Views can't turn a picture, so turned ones are
  baked, and a squeezed Pokémon is 16 strips. World and Party keep the small effects, of the move or its type.
  Left out: a Pokémon tilting (it is scaled instead), colour changes on Pokémon and pictures, the metal shine, layers cut to a Pokémon's outline,
  the first turn of two-turn moves, and sound.

## Levels & Evolutions

- `START_LEVEL = 5`, persisted per terminal address in `shared("herdrmon.levels")`.
- Only `World.observe()` writes `herdrmon.levels` (preventing duplicate increments across roles) whenever an agent transitions `working → done | idle`.
- Pure `evolution.js` owns `speciesAt(line, lv)` (re-exported by `model.js`) and detects threshold crossings in `[base, lv1, evo1, lv2, evo2]` lines. Picked Pokémon participate when their Sprites override sets `evolve`; uploaded custom sprites do not.
- World publishes `herdrmon.evolving` **before** the earned level so the first `cast()` at the new level can keep the old visual. The cast validates the program's partner key and line, `from` at `fromLevel`, and `to` at the current level. `species` remains canonical for attacks and scene matching; `evoDisplay`, `visualSpecies`, and `displaySpecies` drive sprites and copy, including `tabMeta()`. All phases use the same address-based shiny roll.
- **Stop (B)** keeps the level and records a terminal-scoped Everstone (`evolveStopped` in `cast()`), so other sessions of the same program still evolve. Toggling Evolve, changing the matching partner, or resetting it in Sprites clears the relevant stopped and pending states.
- Team and pane headers render a compact flash-and-swap; World and Sanctuary use the full animation. Disabling animations settles the cast immediately; re-enabling does not replay interrupted tokens. See [Overworld evolutions](overworld-and-weather.md#overworld-evolutions).

## Emerald RNG & Shiny Pokémon

- `rng.js` implements Emerald's exact 32-bit LCG from seed `0x0`. `Bar` advances one frame per
  1/60 s since its boot plus each event draw; backward clock adjustments never replay frames.
  `method1()` draws the PID's low word first, then its high word. The stored frame is the
  coordinate just before those draws (`frame 0` gives `PID 0xE97E0000`). `frame()` and
  `randInt(n)` are available for later mechanics; placement and partner species selection
  still use stable hashes.
- `Bar` assigns one PID per `a:<address>` (live agent, terminal sub-agent, or KO) or
  `h:<parentAddress>:<subId>` (hook sub-agent). `model.js` resolves the actual space record before
  a draw and passes its `spaceKey` to children. `spaceKeyOf()` prefers Herdr's machine-qualified
  ID; absent one, it namespaces folder, name, or index by machine. The acquisition key determines
  the IDs even if a Pokémon moves. `shiny.js` derives a public TID from that key and a private
  SID from the key and per-install salt.
- A new PID takes one additional `next16()` draw for its `ball`, before Bar processes wild encounters.
  `ballOf()` reads it for standalone, nested and KO Pokémon; old entries derive it from their
  key and PID without sharing the shininess calculation or advancing RNG. This is the first
  field appearance's ball. `balls.js` mixes a returning actor's identity and appearance generation
  for subsequent weighted draws; these never advance Bar's RNG or change the Pokémon's PID.
- `shinyOf()` recomputes `(tid ^ sid ^ pidHi ^ pidLo) < shinyThreshold(odds)` without rerolling.
  Missing `herdrmon.shinyOdds` uses `1/128` (threshold `512`); Emerald uses `1/8192`
  (threshold `8`). Explicit `0` hides shinies but still records PIDs, and `1` makes all PID rolls
  shiny. Migrated hash results keep their original result when enabled; custom partner art does
  not use shiny variants. Open sub-agent inspectors evaluate rolls and odds live.
- In the active minute, `Bar` stores a separate PID and species draw for working agents and
  working sub-agents. `World` and `Sanctuary` share these entries and never draw during rendering.
  `wildEncounter()` indexes the unchanged land array by `draw16 % length` or selects one of the
  five ordered `waterWild.slots` by `draw16 % 100`. Both use the same existing PID for shininess;
  the target tile chooses the pool. Static demo encounters substitute a fixed hash for the draw
  without reading live roll data.
- **Herdrmon → Tools → Trainer Card** shows the current space's five-digit public ID and the
  latest frame/seed sample (refresh by clicking the card). `herdr-app do herdrmon.rng` reports
  the current coordinate in every pane mode. To time a new appearance, account for wall frames,
  other draws, and the next Bar scan (~250 ms). The card never exposes the SID or salt.
- UI indicators: shiny `iconShiny` / `frontShiny` sprites, gold `★` on `TEAM` cards, tooltips, `tabMeta`, and `PaneHead`, plus twinkling `shinySparkle()` in `World`.

## Tab Metadata & Townsfolk Readout

- `tabMeta(t, i, list, ps)` computes tab title (explicit `t.named` title, else agent `tabName`, else pane title/cwd), icon (`agent.svg`, `shell.svg`, `folder.svg`), highest-severity status dot (`blocked > working > done > idle`), `shortId`, `running` summary (with `★` for shinies), and multi-line hover tooltip.
- `cast()` attaches `shellBin` on shell entries so `Party.townsperson()` displays `running <bin>` or `idle · <bin>` plus rich tooltips.

## Demo Fixtures (`demo: true`)

- `demoCast(X)` and `demoSpaces(X)` provide realistic worktrees, PR states, split panes, statuses,
  and one shiny demo agent (`demo3`) without exposing any user spaces. In Petalburg, `demoTerrain`
  puts Codex's Mudkip in the water, Antigravity's Venusaur on a Surf stack, and `scratch` on a Swimmer sprite.
- `demo-scenes.js` validates the optional static `world` prop `demoScene` (`gym`, `center`,
  `house`, `arena`, or `legends`) and clones the base cast with the minimum production
  labels/statuses needed by `resolveScene()`. Arena uses `propose:demo`, two `challenge:demo`
  actors and (when present) one `arbitrate:demo` actor; Legends uses two challengers and
  one real arbiter.
- `_demoCastCache` is keyed by edition and normalized scene, so switching temporary screenshot
  layouts cannot alias the normal town fixture or another scene. Unknown values fall back to town.
  Scene variants never read or write terminal labels.

## Related Pages

- [Cursor CLI & Subagents](cursor-and-subagents.md)
- [Architecture & UI Roles](architecture-and-roles.md)
- [State & Invariants](state-and-invariants.md)
- [Pokémon Emerald Lore & Gameplay Mechanics](emerald-lore-and-mechanics.md)
- [Spaces, Git & PRs](spaces-git-and-prs.md)
- [Art & Music Pipeline](art-and-music-pipeline.md)

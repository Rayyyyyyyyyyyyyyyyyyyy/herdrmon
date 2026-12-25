# Herdrmon LLM Wiki

A cross-linked knowledge base for `herdrmon` contributors and coding agents. Kept synchronized with `mods/`, `tools/`, `layouts/`, and `KEYS.json`.

## Where things are

Look here before you search. `node tools/wiki-lint.mjs` fails when a path in the second column is gone or a file in `docs/` has no row, so add a row for anything you had to search for.

| Looking for | Path | Notes |
| --- | --- | --- |
| Specs: Gym battles, status moves, PP, items | `docs/pokemon-master.md` `docs/battle-status-spec.md` | In Chinese, like the next two rows |
| Specs: party, PC, Day Care and summary screens | `docs/pokemon-screens-spec.md` `docs/pokemon-summary-spec.md` | |
| Spec of the wild maps and the cutscene | `docs/wild-maps-spec.md` | |
| The story that was removed | `docs/story-spec.md` `docs/story-lines.md` | Its units 6 and 7 tell how each map was cut and joined |
| Agent hooks and subagents | `docs/agent-hooks.md` `docs/cursor-subagents-onboarding.md` | |
| Terminal input patch for Herdr | `docs/compat/` | |
| Look and feel, gallery recipe | `DESIGN.md` `RECIPE.md` | |
| Pictures in the README, demo video | `docs/` `production/demo/` | |
| The game's source and pictures (pokeemerald) | `.cache/pokeemerald/` | Only part is checked out; see below for the rest |
| Wild encounters, maps, tilesets | `.cache/pokeemerald/src/data/wild_encounters.json` `.cache/pokeemerald/data/layouts/` `.cache/pokeemerald/data/maps/` `.cache/pokeemerald/data/tilesets/` | |
| Pokémon, trainer and people pictures | `.cache/pokeemerald/graphics/pokemon/` `.cache/pokeemerald/graphics/trainers/` `.cache/pokeemerald/graphics/object_events/` | |
| Item icons | `.cache/pokeemerald/graphics/items/icons/` `.cache/pokeemerald/graphics/items/icon_palettes/` | |
| Pictures of the game's screens: summary, party, PC, battle | `.cache/pokeemerald/graphics/summary_screen/` `.cache/pokeemerald/graphics/party_menu/` `.cache/pokeemerald/graphics/pokemon_storage/` `.cache/pokeemerald/graphics/battle_interface/` `.cache/pokeemerald/graphics/battle_environment/` | |
| Battle rules, moves, trainers' parties, Day Care | `.cache/pokeemerald/src/battle_util.c` `.cache/pokeemerald/data/battle_scripts_1.s` `.cache/pokeemerald/src/data/battle_moves.h` `.cache/pokeemerald/src/data/trainers.h` `.cache/pokeemerald/src/data/trainer_parties.h` `.cache/pokeemerald/src/daycare.c` | The files `tools/build-growth.mjs` reads are also in `.cache/growth/` |
| The game's songs and sounds | `.cache/pokeemerald-sound/` | |
| Baked art | `mods/herdrmon/art/emerald/` | `manifest.json` lists it |
| What gets baked, and how | `tools/editions/emerald.mjs` `tools/build-art.mjs` | |
| Generated game data: moves, growth, parties, texts | `mods/herdrmon/editions/` | From `tools/build-growth.mjs` and `tools/build-names.mjs` |
| Recorded move animations and Rayquaza's cutscene | `tools/move-films/` `tools/ray-scene/` | |
| The installed copy | `~/.config/herdr-app/mods/herdrmon/` | `sh tools/install.sh` writes it |
| Herdr's own docs and API types | `~/.config/herdr-app/AGENTS.md` `~/.config/herdr-app/herdr.d.ts` | |

- **Not checked out in `.cache/pokeemerald/`?** Find it with `git -C .cache/pokeemerald ls-tree -r --name-only HEAD | grep <name>` and read it with `git -C .cache/pokeemerald show HEAD:<path>`, which fetches that one file.
- **No `.cache/` or `mods/herdrmon/art/`?** Git ignores both, so a new worktree has neither: use the main checkout's (first line of `git worktree list`), or bake with `node tools/build-art.mjs`.

## Pages

- [Architecture & UI Roles](architecture-and-roles.md) — Canonical layout grid and two-panel utility stack, compatibility alias, responsive tabs, grouped settings/keys, mod entrypoint (`main.js`), all 22 UI roles, compact check fixtures, and `kit.js` primitives.
- [Model & Cast](model-and-cast.md) — `model.js` casting (standalone agent/sub-agent Pokémon, player trainer `Brendan`/`May`, townsfolk), partner lines/evolutions, Emerald PRNG and persisted PID rolls, Trainer Card, terminal scene labels, and deterministic demo fixtures.
- [Subagents & Agent Hooks](cursor-and-subagents.md) — agent-agnostic hook core with per-agent adapters (Cursor, Claude Code, Codex, Gemini CLI, OpenCode, Pi, custom), default-on distribution with the Connect my agents switch and Codex approval tracking, Cursor root status, the worktree policy, the installer and transcript parser, subagent and metadata-only `hc send` record schemas, QuickJS store and expiry invariants, and [the onboarding & prompt guide](../cursor-subagents-onboarding.md).
- [Spaces, Git & PRs](spaces-git-and-prs.md) — `spaces.js`, versioned stale-while-revalidate `gitStore`, semantic status chips, worktrees, Gym PR badges, pinning/sorting/Fly, plus default-off Files/Changes controls and per-space panel state.
- [Overworld & Weather](overworld-and-weather.md) — collision-safe shore placement and dry trainer paths, Surf encounters, declared and observed interactions, Town/Arena/Legends choreography, Poké Ball effects, evolutions, weather, dialogue, Route 117 Sanctuary, and PC Boxes.
- [Art & Music Pipeline](art-and-music-pipeline.md) — sparse map baking with terrain, Surf pools and scene geometry, walker/effect/battle sprites, music indexing/playback, install, and fixture screenshots.
- [Pokémon Emerald Lore & Mechanics](emerald-lore-and-mechanics.md) — canonical `pret/pokeemerald` reference for Gen 3 LCG (`seed = 0x0`), TID/SID shininess, capture balls, evolution, Surf encounters, dialogue, Sootopolis and the Battle Arena referee; distinguishes the original rules from Herdrmon's adaptations.
- [State & Invariants](state-and-invariants.md) — persistent PID, panel, and Sanctuary state, roll migration and pruning, dialogue focus and greeting session history, keep-alive scans, opt-in network/cache bounds, check/demo privacy, updater invariants, and verification.

## Maintenance

- [Wiki Log](log.md) — Chronological append-only log of wiki ingests, updates, and lint passes.
- Lint script: `node tools/wiki-lint.mjs` (pass `--diff` to check whether code changes touched `docs/wiki/`).
- GitHub Wiki sync: `node tools/wiki-sync.mjs --push` (also runs automatically on `main` via `.github/workflows/wiki-sync.yml`).
- Agent guidance: [AGENTS.md](../../AGENTS.md), `.cursor/rules/llm-wiki.mdc`, and `.cursor/skills/wiki/SKILL.md`.

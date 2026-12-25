# Herdrmon Agent Guide

Start by reading [`docs/wiki/index.md`](docs/wiki/index.md) for a concise, cross-linked map of the codebase, UI roles, data model, pipelines, and runtime invariants. Its table "Where things are" has the paths of the specs, the game's source and pictures, baked art and the installed copy: look there before you search for files.

## Key Rules

- **Keep the wiki current:** Whenever you change `mods/`, `tools/`, `layouts/`, or `KEYS.json`, update impacted pages in `docs/wiki/`, update `docs/wiki/index.md` if pages change, and append a dated entry to `docs/wiki/log.md`. Follow `.cursor/rules/llm-wiki.mdc` and `.cursor/skills/wiki/SKILL.md`.
- **Protect Herdr gallery compatibility:** Keep canonical `layouts/herdrmon.json` / `layouts/herdrmon.svg`, compatibility `layouts/Herdrmon-Emerald.json` / `layouts/Herdrmon-Emerald.svg`, `themes/Herdrmon-Emerald.json`, `mods/herdrmon/`, `RECIPE.md`, and `preview.png` intact; never commit generated art (`mods/herdrmon/art/`) or soundtrack indexes (`mods/herdrmon/music/`).
- **Verify changes before finishing:**
  - `node tools/check.mjs` (syntax, every test, gallery, wiki and the rules below; CI runs the same)
  - `sh tools/install.sh && herdr-app check mods/herdrmon`
  - Emulator edits: `cargo +1.85.0 fmt --manifest-path tools/emulator/Cargo.toml -- --check`, `cargo +1.85.0 test --locked --manifest-path tools/emulator/Cargo.toml`, and `cargo +1.85.0 clippy --locked --manifest-path tools/emulator/Cargo.toml --all-targets -- -D warnings`.

## Rules and what enforces them

When the user corrects you, fix the mistake and add its rule here. If the rule is already here and nothing enforces it, enforce it in the same change. Drop a rule once its mistake can't happen.

| Rule | Enforced by |
| --- | --- |
| Search inside this repo and the paths in the wiki index only; ask before you look anywhere else on the computer. | `.claude/settings.json` refuses `find` from `/` and the home folder, in Claude Code only; the rest is up to you |
| The main checkout stays on `main`; never change its branch. Start every task in a worktree: `git worktree add ../herdrmon-ft-<name> -b <branch> main`. Merge back from the main checkout, then `git worktree remove` it. | `.claude/settings.json` refuses `git switch` and `git checkout -b`, in Claude Code only; other ways to change branch are up to you |
| Specs, the game's files and art are found from "Where things are" in `docs/wiki/index.md`. Had to search? Add a row. | `tools/wiki-lint.mjs`: every path exists, every `docs/*.md` has a row; looking there first is up to you |
| Place names are written once, in `mods/herdrmon/editions/emerald.js`. | `tools/check.mjs` |
| A fake `div()` in a test adds its children with `kidsOf()` (`tools/lib/fake-div.mjs`), as strict as Herdr. | `tools/check.mjs` |
| Test what a role shows or does, not its source text. | `tools/check.mjs`: no more such asserts than now |
| Code changes update `docs/wiki/`. | `tools/check.mjs` |
| A new Node check goes into `tools/check.mjs`, never into CI or a document alone. | Review |

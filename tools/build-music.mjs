#!/usr/bin/env node
// Makes the soundtrack and sound effects from the decompilation's songs, on this machine only: nothing here is shipped.
//   node tools/build-music.mjs <out folder> [--edition emerald] [--effects]     (or: node tools/install.mjs --music game)
// Writes <out>/game/NNN <track>.m4a, one per track of the edition's tracklist, and <out>/effects/<name>.m4a with every cry
// and every move, its sounds in step with its film. --effects leaves the soundtrack as it is.
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { MOVE_MS, filmMs } from "../mods/herdrmon/move-films.js";
import { RATE, layer, soundEngine, wavOf } from "./lib/m4a.mjs";
import { createProgress } from "./lib/progress.mjs";

const args = process.argv.slice(2), EFFECTS = args.includes("--effects");
if (EFFECTS) args.splice(args.indexOf("--effects"), 1);
const at = args.indexOf("--edition"), EDITION = at < 0 ? "emerald" : args.splice(at, 2)[1], [OUT] = args;
if (!OUT) { console.error("usage: node tools/build-music.mjs <out folder> [--edition <key>]"); process.exit(2); }
const { default: ed } = await import(`./editions/${EDITION}.mjs`), progress = createProgress();
const has = (program) => { try { execFileSync(program, ["-h"], { stdio: "ignore" }); return true; } catch (error) { return error.code !== "ENOENT"; } };
const encoder = has("afconvert") ? (wav, out) => ["afconvert", ["-f", "m4af", "-d", "aac", "-b", "128000", wav, out]]
  : has("ffmpeg") ? (wav, out) => ["ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-b:a", "128k", out]] : null;
if (!encoder) { console.error("Making the soundtrack needs ffmpeg (macOS has afconvert)."); process.exit(1); }

/** The decompilation's sound/ folder at the pinned revision, kept apart from the art's checkout. */
function fetchSound() {
  const src = join(dirname(fileURLToPath(import.meta.url)), "..", ".cache", `${ed.decomp.name}-sound`);
  const git = (...a) => execFileSync("git", a, { cwd: src, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
  const current = () => { try { return existsSync(join(src, ".git")) && git("rev-parse", "HEAD") === ed.decomp.revision && !git("status", "--porcelain"); } catch { return false; } };
  if (!current()) {
    progress.step(`fetching ${ed.decomp.url} (sound only)`);
    rmSync(src, { recursive: true, force: true });
    mkdirSync(src, { recursive: true });
    git("init", "--quiet");
    git("remote", "add", "origin", ed.decomp.url);
    git("config", "core.sparseCheckout", "true");
    git("config", "core.sparseCheckoutCone", "false");
    mkdirSync(join(src, ".git", "info"), { recursive: true });
    writeFileSync(join(src, ".git", "info", "sparse-checkout"), "/sound/\n");
    git("-c", "credential.interactive=never", "fetch", "--quiet", "--depth", "1", "--filter=blob:none", "--no-tags", "origin", ed.decomp.revision);
    git("checkout", "--quiet", "--detach", "FETCH_HEAD");
    if (!current()) throw new Error(`${ed.decomp.name} is not at ${ed.decomp.revision}`);
  }
  return join(src, "sound");
}

const { tracks } = ed.soundtrack, sound = fetchSound(), { song, cry, priority } = soundEngine(sound), run = promisify(execFile);
if (ed.songs.length !== tracks.length) throw new Error(`${ed.songs.length} songs for ${tracks.length} tracks`);
const PLAYER = Object.fromEntries([...readFileSync(join(sound, "song_table.inc"), "utf8").matchAll(/song (\w+), MUSIC_PLAYER_SE(\d)/g)].map(([, name, n]) => [name, Number(n)]));

/** A move's sounds as one: [frame, player, song or "pan", panning] each. Every player plays one sound at a time, and a
 *  more important one isn't interrupted. A film too long for a battle plays faster, so its sounds start sooner. */
function moveSound(heard, film, byFoe) {
  const pace = filmMs(film, byFoe, MOVE_MS) / filmMs(film, byFoe, Infinity) / 60, on = {}, started = [];
  for (const [frame, player, name, pan] of heard) {
    const at = frame * pace;
    if (player === 3) continue; // a cry: the mod plays the user's own
    if (name === "pan") { for (const one of Object.values(on)) one.pan.push([at - one.at, pan]); continue; }
    const who = player || PLAYER[name], before = on[who];
    if (before && at < before.at + before.length && priority(name) < priority(before.name)) continue;
    if (before) before.end = at;
    started.push(on[who] = { name, at, pan: [[0, pan]], length: song(name)[0].length / RATE, end: Infinity });
  }
  return started.length ? layer(started.map(({ name, at, pan, end }) => [song(name, null, pan).map((side) => side.subarray(0, Math.max(0, Math.round((end - at) * RATE)))), at])) : null;
}

const temp = mkdtempSync(join(tmpdir(), "herdrmon-music-")), busy = new Set();
/** Encodes WAV bytes, four at a time. */
async function save(wav, out) {
  const file = join(temp, `${basename(dirname(out))}-${basename(out)}.wav`);
  writeFileSync(file, wav);
  while (busy.size >= 4) await Promise.race(busy);
  const job = run(...encoder(file, out)).then(() => rmSync(file)).finally(() => busy.delete(job));
  busy.add(job);
}
try {
  const effects = join(OUT, "effects"), game = join(OUT, "game");
  for (const dir of [effects, game]) mkdirSync(dir, { recursive: true });
  progress.step("sound effects and cries");
  for (const [name, parts] of Object.entries(ed.sounds)) await save(wavOf(layer(parts.map(([key, ...rest]) => [song(key), ...rest]))), join(effects, `${name}.m4a`));
  for (const file of readdirSync(join(sound, "direct_sound_samples", "cries"))) {
    const name = basename(file, ".wav");
    await save(wavOf(cry(name)), join(effects, `cry_${name}.m4a`));
    await save(wavOf(layer([[cry(name, 0.81), 0], [song("se_faint"), 0.45]])), join(effects, `faint_${name}.m4a`)); // the game's lower cry
  }
  progress.step("moves");
  const { films } = ed.battle.films();
  for (const [move, both] of Object.entries(ed.moveSounds())) for (const [byFoe, heard] of both.entries()) {
    const mix = moveSound(heard, { by: films[move] }, !!byFoe);
    if (mix) await save(wavOf(mix), join(effects, `move_${move}${byFoe ? "_foe" : ""}.m4a`));
  }
  if (!EFFECTS) for (const [i, [start, name]] of tracks.entries()) {
    if (i % 10 === 0) progress.step(`songs ${i}/${tracks.length}`);
    // As long as the tracklist gives it, which is about twice round.
    await save(wavOf(song(ed.songs[i], (tracks[i + 1]?.[0] ?? start + 90) - start - 2)), join(game, `${String(i + 1).padStart(3, "0")} ${name.replace(/[/\\:]/g, "-")}.m4a`));
  }
  await Promise.all(busy);
  progress.info(`${EFFECTS ? 0 : tracks.length} songs and ${readdirSync(effects).length} effects → ${OUT}`);
} finally { rmSync(temp, { recursive: true, force: true }); }

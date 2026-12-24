#!/usr/bin/env node
// Draws every recorded frame from the numbers and the decompilation's pictures, and compares it with what the game's own
// code showed (s0.rgb to s5.rgb in a folder: 24-bit colour, the 240 × 112 view or the whole 240 × 160 screen).
//
//   node tools/ray-scene/check.mjs [clone] [folder]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { VIEW, drawScene, rgbOf } from "../lib/ray-scene.mjs";
import { readRayScene } from "../editions/emerald.mjs";

const cache = fileURLToPath(new URL("../../.cache/", import.meta.url)), [clone = join(cache, "pokeemerald"), folder = join(cache, "ray-scene/build")] = process.argv.slice(2);
const record = readRayScene(), read = (file) => readFileSync(join(clone, file)), size = VIEW.w * VIEW.h * 3;
let wrong = 0;
for (let scene = 0; scene < record.scenes.length; scene++) {
  const shown = readFileSync(join(folder, `s${scene}.rgb`)), count = record.scenes[scene].length, step = shown.length / count;
  if (step !== size && step !== VIEW.w * 160 * 3) throw new Error(`scene ${scene}: ${count} frames do not fit ${shown.length} bytes`);
  const skip = step === size ? 0 : VIEW.top * VIEW.w * 3;
  let n = 0, off = 0, frames = 0;
  for (const view of drawScene(record, scene, read)) {
    const at = n++ * step + skip, before = off;
    view.forEach((color, i) => { const [r, g, b] = rgbOf(color), p = at + i * 3; if (r !== shown[p] || g !== shown[p + 1] || b !== shown[p + 2]) off++; });
    if (off > before) frames++;
  }
  console.log(`scene ${scene}: ${n} frames, ${off} of ${n * VIEW.w * VIEW.h} pixels differ${off ? `, in ${frames} frames` : ""}`);
  wrong += off;
}
process.exitCode = wrong ? 1 : 0;

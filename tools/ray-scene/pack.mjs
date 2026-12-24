// Turns the recorded memory into numbers: which picture went where, how far each colour is faded, and the registers and
// sprites as they are. Fails on anything in the game's memory that no picture explains, so no game art gets in.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { VIEW, emptyScreen, faded, pictureOf, writeFrame } from "../lib/ray-scene.mjs";
import { picturesIn } from "./pictures.mjs";

const [clone, out] = process.argv.slice(2), read = (file) => readFileSync(join(clone, file));
const specs = [...new Set(picturesIn(readFileSync("build/src/data/graphics/rayquaza_scene.h", "utf8")).map(([, spec]) => spec))];
const data = specs.map((spec) => pictureOf(read, spec)), used = new Map();
const number = (pic) => { if (!used.has(pic)) used.set(pic, used.size); return used.get(pic); };
const isColors = (pic) => specs[pic].endsWith(":colors");

/** What was written to video memory, as [to, picture, from, count]. Loads begin on a tile, so only those places are tried. */
function tiles(was, now) {
  const writes = [];
  for (let to = 0; to < now.length; to++) {
    if (was[to] === now[to]) continue;
    let zeroes = 0;
    while (to + zeroes < now.length && !now[to + zeroes]) zeroes++;
    let best = [-1, 0, zeroes];
    data.forEach((list, pic) => {
      if (!isColors(pic)) for (let from = to % 16; from < list.length; from += 16) {
        let count = 0;
        while (from + count < list.length && now[to + count] === list[from + count]) count++;
        if (count > best[2]) best = [pic, from, count];
      }
    });
    if (!best[2]) throw new Error(`video memory ${(to * 2).toString(16)} is in no picture`);
    if (best[0] >= 0) best[0] = number(best[0]);
    writes.push([to, ...best]);
    to += best[2] - 1;
  }
  return writes;
}

/** What was written to the colours, as [to, picture, from, count, to white, sixteenths]. */
function colors(was, now) {
  const writes = [];
  for (let to = 0; to < now.length; to++) {
    if (was[to] === now[to]) continue;
    let best = [-1, 0, 0, 0, 0];
    const tryIt = (pic, from, list, white, amount) => {
      let count = 0;
      while (from + count < list.length && to + count < now.length && faded(list[from + count], white, amount) === now[to + count]) count++;
      if (count > best[2]) best = [pic, from, count, white, amount];
    };
    for (let amount = 0; amount <= 16; amount++) tryIt(-1, 0, new Uint16Array(512), 1, amount);
    specs.forEach((_, pic) => { if (isColors(pic)) for (let from = to % 16; from < data[pic].length; from += 16) for (const white of [0, 1]) for (let amount = 0; amount < 16; amount++) tryIt(pic, from, data[pic], white, amount); });
    if (!best[2]) throw new Error(`colour ${to} is no picture's, faded or not`);
    writes.push([to, best[0] < 0 ? -1 : number(best[0]), ...best.slice(1)]);
    to += best[2] - 1;
  }
  return writes;
}

const SIZE = VIEW.h * 0x58 + 0x18800, scenes = [];
for (let scene = 0; scene < 6; scene++) {
  const memory = readFileSync(`build/s${scene}.mem`), screen = emptyScreen(), frames = [];
  for (let start = 0; start < memory.length; start += SIZE) {
    const words = new Uint16Array(Uint8Array.from(memory.subarray(start, start + SIZE)).buffer), lines = VIEW.h * 0x2c;
    const vram = words.subarray(lines, lines + 0xc000), palette = words.subarray(lines + 0xc000, lines + 0xc200), oam = words.subarray(lines + 0xc200);
    const frame = {}, r = [], o = [];
    for (let reg = 0; reg < 0x2c; reg++) {
      const values = Array.from({ length: VIEW.h }, (_, line) => words[line * 0x2c + reg]);
      if (values.some((value, line) => value !== screen.regs[line][reg])) r.push([reg, values.every((value) => value === values[0]) ? values[0] : values]);
    }
    for (let at = 0; at < oam.length; at++) {
      if (oam[at] === screen.oam[at]) continue;
      const last = o.at(-1);
      if (last && last[0] + last.length - 1 === at) last.push(oam[at]); else o.push([at, oam[at]]);
    }
    for (const [key, list] of Object.entries({ r, v: tiles(screen.vram, vram), c: colors(screen.colors, palette), o })) if (list.length) frame[key] = list;
    screen.vram.set(vram); screen.colors.set(palette); screen.oam.set(oam);
    writeFrame(screen, { r }, []);
    frames.push(frame);
  }
  scenes.push(frames);
  const count = (key) => frames.reduce((n, frame) => n + (frame[key]?.length ?? 0), 0);
  console.log(`scene ${scene}: ${frames.length} pictures, ${count("v")} loads, ${count("c")} colour changes, ${count("r")} registers`);
}
const packed = gzipSync(JSON.stringify({ pics: [...used.keys()].map((pic) => specs[pic]), scenes }), { level: 9 });
writeFileSync(out, packed);
console.log(`${used.size} pictures used, ${packed.length} bytes`);

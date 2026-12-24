// The cutscene's pictures: which there are, by the names the game's code has for them, and build/pictures.c with what is in them.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { pictureOf } from "../lib/ray-scene.mjs";

const KINDS = { ".4bpp.lz": "4bpp", ".8bpp.lz": "8bpp", ".gbapal.lz": "colors" };

/** [name, spec] of every picture (see pictureOf). */
export const picturesIn = (header) => [...header.matchAll(/const u32 (\w+)\[\]\s*=\s*INCGFX_U32\("([^"]+)", "([^"]+)"/g)]
  .map(([, name, file, kind]) => [name, `${file.replace(/_fix\.4bpp$/, ".png")}:${file.endsWith(".bin") ? "map" : KINDS[kind] ?? "4bpp"}`]);

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const clone = process.argv[2], read = (file) => readFileSync(join(clone, file)), out = ["#include <stdint.h>"];
  for (const [name, spec] of picturesIn(readFileSync("build/src/data/graphics/rayquaza_scene.h", "utf8"))) {
    // Its size where the game looks for it, then the contents, unpacked: the host only copies them.
    const data = pictureOf(read, spec), length = Math.ceil(data.length / 16) * 16, words = [length * 2 << 8 | 0x10];
    for (let i = 0; i < length; i += 2) words.push(((data[i + 1] ?? 0) << 16 | (data[i] ?? 0)) >>> 0);
    out.push(`const uint32_t ${name}[] = {${words.join(",")}};`);
  }
  writeFileSync("build/pictures.c", `${out.join("\n")}\n`);
}

// The cutscene in which Rayquaza parts Groudon and Kyogre, put together from the decompilation's own pictures and the
// numbers tools/ray-scene recorded: what the game wrote where before every third frame, and how the screen shows it.
import { decode, readPal } from "./png.mjs";

/** What the game shows of its 240 × 160 screen between the black bars. */
export const VIEW = { w: 240, h: 112, top: 24 };

const color15 = ([r, g, b]) => (r >> 3) | (g >> 3) << 5 | (b >> 3) << 10;

/** A picture as the game keeps it in memory, in halfwords. `spec` is the file and what to take from it: its tiles at 4
 *  or 8 bits a pixel, its colours, or a tilemap as it is. */
export function pictureOf(read, spec) {
  const [file, kind] = spec.split(":"), buf = read(file);
  if (kind === "map") return new Uint16Array(Uint8Array.from(buf).buffer);
  if (file.endsWith(".pal")) return Uint16Array.from(readPal(buf.toString("utf8")), color15);
  const { w, h, index, palette } = decode(buf);
  if (kind === "colors") return Uint16Array.from(palette, color15);
  const bytes = new Uint8Array(kind === "8bpp" ? w * h : w * h / 2);
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = Math.floor(i / w), at = ((y >> 3) * (w >> 3) + (x >> 3)) * 64 + (y & 7) * 8 + (x & 7);
    if (kind === "8bpp") bytes[at] = index[i];
    else bytes[at >> 1] |= (index[i] & 15) << 4 * (at & 1);
  }
  return new Uint16Array(bytes.buffer);
}

/** `color` faded `amount` sixteenths of the way to white or black, as BlendPalette() does. */
export const faded = (color, white, amount) => [0, 5, 10].reduce((all, at) => {
  const v = color >> at & 31;
  return all | v + (((white ? 31 : 0) - v) * amount >> 4) << at;
}, 0);

/** The screen's memory, empty. All of it is halfwords; the registers have a copy for every line of the view. */
export const emptyScreen = () => ({ regs: Array.from({ length: VIEW.h }, () => new Uint16Array(0x2c)), vram: new Uint16Array(0xc000), colors: new Uint16Array(0x200), oam: new Uint16Array(0x200) });

/** Writes one recorded frame over the last. `r` registers, one value or one for each line; `v` tiles and tilemaps, and
 *  `c` colours, each from a picture (-1 is none: zeroes); `o` sprites. Only what changed is there. */
export function writeFrame(screen, { r = [], v = [], c = [], o = [] }, pics) {
  for (const [reg, value] of r) screen.regs.forEach((regs, line) => { regs[reg] = value.length ? value[line] : value; });
  for (const [to, pic, from, count] of v) {
    if (pic < 0) screen.vram.fill(0, to, to + count);
    else screen.vram.set(pics[pic].subarray(from, from + count), to);
  }
  for (const [to, pic, from, count, white, amount] of c) for (let i = 0; i < count; i++) screen.colors[to + i] = faded(pic < 0 ? 0 : pics[pic][from + i], white, amount);
  for (const [to, ...values] of o) screen.oam.set(values, to);
}

const SIZES = [[[8, 8], [16, 16], [32, 32], [64, 64]], [[16, 8], [32, 8], [32, 16], [64, 32]], [[8, 16], [8, 32], [16, 32], [32, 64]]];
const signed = (v) => v << 16 >> 16, BACKDROP = 5, SPRITE = 4;

/** The colour (0 to 511) each pixel of this line has in background `n`; -1 where it is clear. */
function background(line, { vram }, regs, n, affine, y) {
  const control = regs[4 + n], tiles = (control >> 2 & 3) * 0x2000, map = (control >> 8 & 31) * 0x400;
  const byteAt = (at) => vram[at >> 1] >> 8 * (at & 1) & 255;
  if (affine) {
    const at = n === 2 ? 0x10 : 0x18, size = 128 << (control >> 14), [a, b, c, d] = [0, 1, 2, 3].map((i) => signed(regs[at + i]));
    const from = (i) => (regs[at + i] | regs[at + i + 1] << 16) << 4 >> 4, left = from(4), top = from(6);
    for (let x = 0; x < VIEW.w; x++) {
      let u = left + a * x + b * y >> 8, v = top + c * x + d * y >> 8;
      if (control & 0x2000) { u &= size - 1; v &= size - 1; }
      const inside = u >= 0 && v >= 0 && u < size && v < size;
      line[x] = inside && byteAt(tiles * 2 + byteAt(map * 2 + (v >> 3) * (size >> 3) + (u >> 3)) * 64 + (v & 7) * 8 + (u & 7)) || -1;
    }
    return;
  }
  const w = control & 0x4000 ? 512 : 256, h = control & 0x8000 ? 512 : 256, v = y + regs[9 + 2 * n] & h - 1;
  for (let x = 0; x < VIEW.w; x++) {
    const u = x + regs[8 + 2 * n] & w - 1, entry = vram[map + ((u >> 8) + (v >> 8) * (w >> 8)) * 0x400 + ((v & 255) >> 3) * 32 + ((u & 255) >> 3)];
    const tx = entry & 0x400 ? 7 - (u & 7) : u & 7, ty = entry & 0x800 ? 7 - (v & 7) : v & 7, tile = entry & 1023;
    if (control & 128) line[x] = byteAt(tiles * 2 + tile * 64 + ty * 8 + tx) || -1;
    else {
      const color = byteAt(tiles * 2 + tile * 32 + ty * 4 + (tx >> 1)) >> 4 * (tx & 1) & 15;
      line[x] = color ? (entry >> 12) * 16 + color : -1;
    }
  }
}

/** The sprites on this line: the colour, how far forward, and whether it lets what is behind through. */
function spritesOn({ color, depth, clear }, { vram, oam }, y) {
  color.fill(-1);
  for (let i = 0; i < 0x200; i += 4) {
    const [a, b, c] = oam.subarray(i, i + 3), turned = a & 0x100;
    if (!turned && a & 0x200) continue;
    const [w, h] = SIZES[a >> 14][b >> 14], room = turned && a & 0x200 ? 2 : 1;
    const top = (a & 255) >= 160 ? (a & 255) - 256 : a & 255, left = (b & 511) >= 240 ? (b & 511) - 512 : b & 511;
    if (y < top || y >= top + h * room) continue;
    const [pa, pb, pc, pd] = [0, 1, 2, 3].map((n) => signed(oam[(b >> 9 & 31) * 16 + 3 + 4 * n])), full = a >> 13 & 1, before = c >> 10 & 3;
    for (let x = Math.max(0, left); x < left + w * room && x < VIEW.w; x++) {
      if (color[x] >= 0 && depth[x] <= before) continue;
      let u = x - left, v = y - top;
      if (turned) {
        const dx = u - w * room / 2, dy = v - h * room / 2;
        u = (pa * dx + pb * dy >> 8) + w / 2; v = (pc * dx + pd * dy >> 8) + h / 2;
        if (u < 0 || v < 0 || u >= w || v >= h) continue;
      } else {
        if (b & 0x1000) u = w - 1 - u;
        if (b & 0x2000) v = h - 1 - v;
      }
      const tile = (c & 1023) + ((v >> 3) * (w >> 3) + (u >> 3)) * (full ? 2 : 1), at = tile * 32 + (full ? (v & 7) * 8 + (u & 7) : (v & 7) * 4 + ((u & 7) >> 1)) & 0x7fff;
      const byte = vram[0x8000 + (at >> 1)] >> 8 * (at & 1) & 255, dot = full ? byte : byte >> 4 * (u & 1) & 15;
      if (!dot) continue;
      color[x] = 256 + (full ? dot : (c >> 12) * 16 + dot); depth[x] = before; clear[x] = (a >> 10 & 3) === 1 ? 1 : 0;
    }
  }
}

/** The view as the screen shows it, in the game's 15-bit colours. */
export function drawScreen(screen) {
  const { w, h, top } = VIEW, out = new Uint16Array(w * h), { colors } = screen;
  const layer = new Int16Array(w), sprites = { color: new Int16Array(w), depth: new Uint8Array(w), clear: new Uint8Array(w) }, shown = new Uint8Array(w);
  const front = new Int16Array(w), frontKind = new Uint8Array(w), back = new Int16Array(w), backKind = new Uint8Array(w);
  const put = (x, color, kind) => { back[x] = front[x]; backKind[x] = frontKind[x]; front[x] = color; frontKind[x] = kind; };
  for (let row = 0; row < h; row++) {
    const y = row + top, regs = screen.regs[row], display = regs[0], mode = display & 7;
    if (display & 0x2000) {
      const right = regs[0x20] & 255, x0 = regs[0x20] >> 8, x1 = right > 240 || right < x0 ? 240 : right, bottom = regs[0x22] & 255, y0 = regs[0x22] >> 8, y1 = bottom > 160 || bottom < y0 ? 160 : bottom;
      for (let x = 0; x < w; x++) shown[x] = (x >= x0 && x < x1 && y >= y0 && y < y1 ? regs[0x24] : regs[0x25]) & 63;
    } else shown.fill(63);
    front.fill(0); frontKind.fill(BACKDROP); back.fill(0); backKind.fill(BACKDROP);
    if (display & 0x1000) spritesOn(sprites, screen, y); else sprites.color.fill(-1);
    for (let depth = 3; depth >= 0; depth--) {
      for (let n = 3; n >= 0; n--) {
        if (!(display >> 8 + n & 1) || (regs[4 + n] & 3) !== depth || (mode === 1 && n === 3) || (mode === 2 && n < 2)) continue;
        background(layer, screen, regs, n, (mode === 1 && n === 2) || mode === 2, y);
        for (let x = 0; x < w; x++) if (layer[x] >= 0 && shown[x] >> n & 1) put(x, layer[x], n);
      }
      for (let x = 0; x < w; x++) if (sprites.color[x] >= 0 && sprites.depth[x] === depth && shown[x] & 16) put(x, sprites.color[x], SPRITE);
    }
    const effects = regs[0x28], ea = Math.min(16, regs[0x29] & 31), eb = Math.min(16, regs[0x29] >> 8 & 31), light = Math.min(16, regs[0x2a] & 31);
    for (let x = 0; x < w; x++) {
      const one = colors[front[x]], two = colors[back[x]], second = effects >> 8 + backKind[x] & 1, through = frontKind[x] === SPRITE && sprites.clear[x] && second;
      const effect = !(shown[x] & 32) ? 0 : through ? 1 : effects >> frontKind[x] & 1 ? effects >> 6 & 3 : 0;
      if (effect === 1 && second) for (let at = 0; at < 15; at += 5) out[row * w + x] |= Math.min(31, (one >> at & 31) * ea + (two >> at & 31) * eb >> 4) << at;
      else out[row * w + x] = effect > 1 ? faded(one, effect === 2, light) : one;
    }
  }
  return out;
}

/** Every recorded frame of `scene`, drawn. */
export function* drawScene({ pics, scenes }, scene, read) {
  const screen = emptyScreen(), loaded = pics.map((spec) => pictureOf(read, spec));
  for (const frame of scenes[scene]) {
    writeFrame(screen, frame, loaded);
    yield drawScreen(screen);
  }
}

/** The three parts of a 15-bit colour, 0 to 255. */
export const rgbOf = (color) => [0, 5, 10].map((at) => Math.floor((color >> at & 31) * 255 / 31));

// Plays pokeemerald's songs the way the GBA's sound engine (m4a) does: MIDI notes on sampled and Game Boy voices.
// Used by tools/build-music.mjs. `dir` is the decompilation's sound/ folder.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const RATE = 44100;
const FRAME = 59.7275;
const memo = (fn, m = new Map()) => (k) => (m.has(k) || m.set(k, fn(k)), m.get(k));
const NOISE = Array.from({ length: 60 }, (_, i) => { const v = i < 56 ? ((13 - (i >> 2)) << 4) | (7 - (i & 3)) : 3 - (i - 56), r = v & 7, s = v >> 4; return 524288 / (r || 0.5) / 2 ** (s + 1); });

const soundEnd = ([left, right]) => { let end = left.length; while (end > RATE / 10 && Math.abs(left[end - 1]) + Math.abs(right[end - 1]) < 1e-3) end--; return end; };

/** [left, right] as a 16-bit WAV, turned down where it would clip. */
export function wavOf([left, right]) {
  let peak = 0; for (const side of [left, right]) for (const v of side) peak = Math.max(peak, Math.abs(v));
  const n = left.length, gain = Math.min(1, 0.9 / peak), wav = Buffer.alloc(44 + n * 4);
  wav.write("RIFF", 0); wav.writeUInt32LE(36 + n * 4, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { wav.writeInt16LE(Math.round(left[i] * gain * 32767), 44 + i * 4); wav.writeInt16LE(Math.round(right[i] * gain * 32767), 46 + i * 4); }
  return wav;
}

/** Sounds laid over each other: [[left, right], seconds in, loudness] each. */
export function layer(parts) {
  const n = Math.max(...parts.map(([[left], at]) => Math.round(at * RATE) + left.length)), mix = [new Float32Array(n), new Float32Array(n)];
  for (const [sound, at, loud = 1] of parts) for (const s of [0, 1]) for (let i = 0, o = Math.round(at * RATE); i < sound[s].length; i++) mix[s][o + i] += sound[s][i] * loud;
  return mix;
}

/** Reads the voices, samples and song list under `dir`: song(name, seconds), and cry(name, speed) as recorded; priority(name) is which sound gives way. */
export function soundEngine(dir) {
  const text = (f) => readFileSync(join(dir, f), "utf8");
  const labels = (f) => Object.fromEntries([...text(f).matchAll(/^(\w+)::?[^\n]*(?:\n\s*\.align.*)?\n\s*\.incbin "sound\/([^"]+)"/gm)].map(([, k, v]) => [k, v]));
  const SAMPLES = labels("direct_sound_data.inc"), WAVES = labels("programmable_wave_data.inc");

  const sample = memo((label) => {
    const b = readFileSync(join(dir, (SAMPLES[label] ?? label).replace(/\.bin$/, ".wav"))), c = {};
    for (let i = 12; i + 8 <= b.length;) { const n = b.readUInt32LE(i + 4); c[b.toString("latin1", i, i + 4)] = b.subarray(i + 8, i + 8 + n); i += 8 + n + (n & 1); }
    const f = c["fmt "], bytes = f.readUInt16LE(14) / 8, pcm = Float32Array.from({ length: c.data.length / bytes }, (_, i) => bytes === 1 ? (c.data[i] - 128) / 128 : c.data.readInt16LE(i * 2) / 32768);
    const s = c.smpl, key = s ? s.readUInt32LE(12) + s.readUInt32LE(16) / 2 ** 32 : 60, rate = f.readUInt32LE(4);
    const loop = s && s.readUInt32LE(28) > 0 ? s.readUInt32LE(44) : null;
    const end = c.agbl ? c.agbl.readUInt32LE(0) : loop != null ? s.readUInt32LE(48) + 1 : pcm.length;
    return { pcm, loop, end: Math.min(end, pcm.length), freq: c.agbp ? c.agbp.readUInt32LE(0) / 1024 : rate * 2 ** ((60 - key) / 12) };
  });
  const wave = memo((label) => [...readFileSync(join(dir, WAVES[label]))].flatMap((v) => [v >> 4, v & 15]).map((v) => v / 7.5 - 1));

  const GROUPS = Object.fromEntries(readdirSync(join(dir, "voicegroups"), { recursive: true }).filter((f) => f.endsWith(".inc")).map((f) => [text(`voicegroups/${f}`).match(/voice_group\s+(\w+)/)?.[1], `voicegroups/${f}`]));
  const groupOf = memo((name) => {
    const file = GROUPS[name.replace(/^voicegroup_/, "")];
    if (!file) throw new Error(`no voicegroup ${name}`);
    const src = text(file), head = src.match(/voice_group\s+(\w+)(?:\s*,\s*(\d+))?/);
    return { start: Number(head?.[2] ?? 0), voices: [...src.matchAll(/^\s*(voice_(?!group)\w+)\s+([^@\n]+)/gm)].map(([, kind, args]) => {
      const a = args.split(",").map((v) => v.trim());
      if (kind === "voice_keysplit_all") return { drums: a[0] };
      if (kind === "voice_keysplit") return { split: a[0], table: a[1] };
      const [key, pan, ...r] = a, type = kind.replace(/^voice_/, "").replace(/_alt$/, ""), env = r.slice(-4).map(Number);
      return { type, key: +key, pan: +pan, env, sweep: type === "square_1" ? +r[0] : 0, duty: type.startsWith("square") ? +r.at(-5) : 0, src: r[0] };
    }) };
  });
  const splits = Object.fromEntries(text("keysplit_tables.inc").split(/^keysplit /m).slice(1).map((t) => {
    const [, name, from] = t.match(/^(\w+)(?:,\s*(\d+))?/); let k = Number(from ?? 0); const map = [];
    for (const [, i, to] of t.matchAll(/^\s*split (\d+), (\d+)/gm)) while (k < +to) map[k++] = +i;
    return [`keysplit_${name}`, map];
  }));
  /** The instrument a program and key lead to; `key` is what it sounds at. */
  function voiceOf(group, program, key) {
    const g = groupOf(group), v = g.voices[program - g.start];
    if (!v) return null;
    if (v.drums) { const d = groupOf(v.drums), u = d.voices[key - d.start]; return u && !u.drums && !u.split ? { ...u, sounds: u.key, drumPan: u.pan ? (u.pan - 64) * 2 : 0 } : null; }
    if (v.split) { const d = groupOf(v.split), u = d.voices[(splits[v.table]?.[key] ?? 0) - 0]; return u && { ...u, sounds: key, drumPan: 0 }; }
    return { ...v, sounds: key, drumPan: 0 };
  }

  function midi(name) {
    const b = readFileSync(join(dir, `songs/midi/${name}.mid`)), div = b.readUInt16BE(12), events = []; let at = 14, order = 0;
    for (let t = 0; t < b.readUInt16BE(10); t++) {
      const end = at + 8 + b.readUInt32BE(at + 4); at += 8; let tick = 0, status = 0;
      const vlq = () => { let v = 0, c; do { c = b[at++]; v = v * 128 + (c & 127); } while (c & 128); return v; };
      while (at < end) {
        tick += vlq(); if (b[at] & 128) status = b[at++];
        if (status === 0xff) { const type = b[at++], n = vlq(), d = b.subarray(at, at + n); at += n;
          if (type === 0x51) events.push({ tick, order: order++, tempo: d.readUIntBE(0, 3) });
          else if (type >= 1 && type <= 7) { const s = d.toString("latin1"); if (s === "[" || s === "]") events.push({ tick, order: order++, mark: s }); }
        } else if (status >= 0xf0) at += vlq();
        else { const k = status >> 4, x = b[at++], y = k === 0xc || k === 0xd ? 0 : b[at++]; events.push({ tick, order: order++, track: t, k, x, y }); }
      }
    }
    return { div, events: events.sort((a, b) => a.tick - b.tick || (a.k === 9 && a.y ? 1 : 0) - (b.k === 9 && b.y ? 1 : 0) || a.order - b.order) };
  }

  const config = Object.fromEntries(text("songs/midi/midi.cfg").split("\n").map((l) => l.match(/^(\w+)\.mid:\s+(.*)/)).filter(Boolean).map(([, n, o]) => [n,
    { group: o.match(/-G_?(\w+)/)?.[1], volume: Number(o.match(/-V(\d+)/)?.[1] ?? 127), priority: Number(o.match(/-P(\d+)/)?.[1] ?? 0), reverb: Number(o.match(/-R(\d+)/)?.[1] ?? 0) }]));

  /** A song as [left, right] at RATE. One that loops goes round until `limit` seconds, then fades.
   *  `pan` is what a move adds to its panning: [[seconds in, -64 left to 63 right], …]. */
  function song(name, limit, pan = []) {
    const { group, volume, reverb } = config[name], { div, events } = midi(name), tracks = new Map(), notes = [];
    // Unroll: once through, then the loop again until `limit`.
    const from = events.find((e) => e.mark === "[")?.tick, to = events.findLast((e) => e.mark === "]")?.tick, last = events.at(-1).tick;
    const list = to == null ? events : events.filter((e) => e.tick <= to && !(e.tick === to && e.k === 9 && e.y));
    if (to != null && limit) for (let n = 1; n < 20; n++) list.push(...events.filter((e) => e.tick >= from && e.tick < to).map((e) => ({ ...e, tick: e.tick + n * (to - from) })));
    let tick = 0, time = 0, tempo = 500000;
    const track = (t) => tracks.get(t) ?? tracks.set(t, { vol: 100, pan: 0, bend: 0, range: 2, tune: 0, mod: 0, speed: 22, type: 0, delay: 0, program: 0, open: new Map(), log: [] }).get(t);
    for (const e of list) {
      time += (e.tick - tick) / div * tempo / 1e6; tick = e.tick;
      if (limit && time > limit) break;
      if (e.tempo) { tempo = e.tempo; continue; } if (e.mark) continue;
      const t = track(e.track), save = () => t.log.push({ time, vol: t.vol, pan: t.pan, pitch: t.bend * t.range / 64 + t.tune / 64, mod: t.mod, speed: t.speed, type: t.type, delay: t.delay, tick: tempo / 1e6 / 24 });
      const off = (key) => { const n = t.open.get(key); if (n) { n.off = time; t.open.delete(key); } };
      if (!t.log.length) save();
      if (e.k === 9 && e.y) { off(e.x); const voice = voiceOf(group, t.program, e.x); if (voice) { const n = { on: time, off: null, vel: e.y, voice, track: t }; notes.push(n); t.open.set(e.x, n); } }
      else if (e.k === 8 || e.k === 9) off(e.x);
      else if (e.k === 0xc) t.program = e.x;
      else if (e.k === 0xe) { t.bend = e.y - 64; save(); }
      else if (e.k === 0xb) { const set = { 1: "mod", 7: "vol", 20: "range", 21: "speed", 22: "type", 26: "delay" }[e.x];
        if (set) t[set] = e.y; else if (e.x === 10) t.pan = e.y - 64; else if (e.x === 24) t.tune = e.y - 64; else continue; save(); }
    }
    for (const n of notes) n.off ??= time;
    // Each of the four Game Boy channels plays one note at a time.
    const busy = {}; for (const n of notes) { const c = { square_1: 1, square_2: 2, programmable_wave: 3, noise: 4 }[n.voice.type]; if (c) { if (busy[c]) busy[c].cut = n.on; busy[c] = n; } }
    const length = Math.ceil(((limit ? Math.min(limit, time) : time) + 2) * RATE), pcm = [new Float32Array(length), new Float32Array(length)], psg = [new Float32Array(length), new Float32Array(length)];
    for (const n of notes) voice(n, volume, pcm, psg, length, pan);
    // The engine's reverb: what it mixed seven frames ago, both sides together.
    const step = Math.round(RATE / FRAME), far = step * 7, near = step * 6;
    if (reverb) for (let i = far; i < length; i++) { const r = (pcm[0][i - far] + pcm[1][i - far] + pcm[0][i - near] + pcm[1][i - near]) * reverb / 512; pcm[0][i] += r; pcm[1][i] += r; }
    const mix = [0, 1].map((s) => pcm[s].map((v, i) => v + psg[s][i]));
    const fade = limit && to != null ? RATE * 2 : 0, end = soundEnd(mix);
    return mix.map((side) => side.subarray(0, end).map((v, i) => v * (fade ? Math.min(1, (end - i) / fade) : 1)));
  }

  function voice(n, volume, pcm, psg, length, pan) {
    const { voice: v, track, vel } = n, ds = v.type.startsWith("directsound"), [a, d, s, r] = v.env, start = Math.floor(n.on * RATE), cut = n.cut == null ? length : Math.floor(n.cut * RATE);
    const smp = ds ? sample(v.src) : null, tone = v.type === "programmable_wave" ? wave(v.src) : null, out = ds ? pcm : psg;
    let at = 0, li = track.log.findLastIndex((l) => l.time <= n.on + 1e-6); if (li < 0) li = 0;
    let env = 0, phase = "attack", wait = 0, level = 0, left = 0, right = 0, freq = 0, pos = 0, lfsr = 0x7fff, hold = 1, sweep = 0;
    const frame = RATE / FRAME; let nextFrame = start;
    for (let i = start; i < Math.min(length, cut); i++) {
      if (i >= nextFrame) {
        nextFrame += frame; const now = i / RATE;
        while (track.log[li + 1]?.time <= now + 1e-6) li++;
        const l = track.log[li], ticks = (now - n.on) / l.tick - l.delay, wob = ticks > 0 && l.mod ? (() => { const p = (ticks * l.speed / 256) % 1; return l.mod * (p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4); })() : 0;
        const x = l.vol * volume / 127 * 2 * (l.type === 1 ? (wob + 128) / 128 : 1), y = Math.max(-128, Math.min(127, l.pan * 2 + (pan.findLast(([from]) => from <= now + 1e-6)?.[1] ?? 0) + (l.type === 2 ? wob : 0)));
        right = Math.min(255, vel * (v.drumPan + 128) * ((y + 128) * x / 256) / 16384); left = Math.min(255, vel * (127 - v.drumPan) * ((127 - y) * x / 256) / 16384);
        const key = v.sounds + l.pitch + (l.type === 0 ? wob / 16 : 0);
        if (ds) freq = v.type === "directsound_no_resample" ? 13379 : smp.freq * 2 ** ((key - 60) / 12);
        else if (v.type === "noise") freq = NOISE[Math.max(0, Math.min(59, Math.round(key) - 21))];
        else {
          freq = 440 * 2 ** ((key - 69) / 12) / (tone ? 2 : 1);
          if (v.sweep & 0x70) { // NR10, 128 times a second
            const shift = v.sweep & 7, every = (v.sweep >> 4) & 7, steps = Math.floor((now - n.on) * 128 / every); let reg = 2048 - 131072 / freq;
            for (let k = 0; k < steps && reg < 2048 && reg > 0; k++) reg += (v.sweep & 8 ? -1 : 1) * reg / 2 ** shift;
            if (reg >= 2048) break; freq = 131072 / (2048 - Math.max(0, reg));
          }
        }
        if (now >= n.off && phase !== "release") { phase = "release"; wait = 0; }
        if (ds) {
          if (phase === "attack") { env += a; if (env >= 255) { env = 255; phase = "decay"; } }
          else if (phase === "decay") { env = Math.floor(env * d / 256); if (env <= s) { env = s; phase = "sustain"; if (!s) break; } }
          else if (phase === "release") { env = Math.floor(env * r / 256); if (env < 1) break; }
          level = env / 256;
        } else {
          const goal = Math.min(15, Math.floor((left + right) / 16)), rest = (goal * s + 15) >> 4;
          if (phase === "attack") { if (!a) { env = goal; phase = "decay"; wait = 0; } else if (++wait >= a) { wait = 0; if (++env >= goal) { env = goal; phase = "decay"; } } }
          else if (phase === "decay") { if (!d || env <= rest) { env = rest; phase = "sustain"; } else if (++wait >= d) { wait = 0; if (--env <= rest) phase = "sustain"; } }
          else if (phase === "sustain") { env = rest; }
          else { if (!r || env <= 0) break; if (++wait >= r) { wait = 0; if (--env <= 0) break; } }
          level = env / 15 * 0.25;
        }
      }
      let val;
      if (ds) {
        let p = pos; if (smp.loop != null) { if (p >= smp.end) p = pos = smp.loop + (p - smp.loop) % Math.max(1, smp.end - smp.loop); } else if (p >= smp.end - 1) break;
        const j = Math.floor(p), k = j + 1 >= smp.end ? smp.loop ?? j : j + 1, rev = v.type === "directsound_reverse", A = smp.pcm[rev ? smp.end - 1 - j : j], B = smp.pcm[rev ? Math.max(0, smp.end - 1 - k) : k];
        val = (A + (B - A) * (p - j)) * level; pos += freq / RATE;
        out[0][i] += val * left / 256; out[1][i] += val * right / 256; continue;
      }
      const dt = freq / RATE;
      if (tone) { val = tone[Math.floor(at * 32) & 31]; at = (at + dt) % 1; }
      else if (v.type === "noise") { // average the shift register over one output sample
        at += dt; let sum = 0, c = 0; while (at >= 1) { at--; const bit = (lfsr ^ (lfsr >> 1)) & 1; lfsr = (lfsr >> 1) | (bit << 14); if (v.src === "1") lfsr = (lfsr & ~64) | (bit << 6); hold = lfsr & 1 ? -1 : 1; sum += hold; c++; }
        val = c ? sum / c : hold;
      } else { // a square with its corners rounded, or it would whistle
        const w = [0.125, 0.25, 0.5, 0.75][v.duty & 3], blep = (t) => t < dt ? (t /= dt, t + t - t * t - 1) : t > 1 - dt ? (t = (t - 1) / dt, t * t + t + t + 1) : 0;
        val = (at < w ? 1 : -1) + blep(at) - blep((at + 1 - w) % 1) - (2 * w - 1); at = (at + dt) % 1;
      }
      // Game Boy channels are left, right or both.
      val *= level; const both = left / 2 < right && right / 2 < left; if (both || left > right) out[0][i] += val; if (both || right >= left) out[1][i] += val;
    }
  }

  function cry(name, speed = 1) {
    const { pcm, end, freq } = sample(`direct_sound_samples/cries/${name}.wav`), step = freq / RATE * speed;
    const side = Float32Array.from({ length: Math.floor((end - 1) / step) }, (_, i) => { const at = i * step, j = Math.floor(at); return (pcm[j] + (pcm[j + 1] - pcm[j]) * (at - j)) * 0.6; });
    return [side, side];
  }
  return { song, cry, priority: (name) => config[name].priority };
}

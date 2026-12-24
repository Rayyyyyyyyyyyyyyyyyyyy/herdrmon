// Emerald's own move animations for the battle screen (battle-view.js), after pokeemerald's
// data/battle_anim_scripts.s and src/battle_anim_*.c: one generator per move, run at the game's 60 steps a
// second for your Pokémon attacking the foe. A step is a list of pictures plus where the two Pokémon are.

export const FILM_MS = 50; // one picture every three game frames
const STEP = 3, ME_X = 72, FOE_X = 176, ME_Y = 80, FOE_Y = 40;

// GBA angles: 256 to the circle.
const sin = (angle, amp) => Math.trunc(Math.sin(angle * Math.PI / 128) * amp);
const cos = (angle, amp) => sin(angle + 64, amp);
/** Which frame of `list` ([frame, length] pairs) shows at `t`. */
const seq = (list, t, loop = false) => {
  let at = loop ? t % list.reduce((n, [, len]) => n + len, 0) : t;
  for (const [frame, len] of list) { if (at < len) return frame; at -= len; }
  return list.at(-1)[0];
};
const length = (list) => list.reduce((n, [, len]) => n + len, 0);
const each = (len, frames) => frames.map((frame) => [frame, len]);

const SLASH = each(4, [0, 1, 2, 3, 4]), GLARE = each(3, [0, 1, 2, 3, 4]), LEAF = each(5, [0, 1, 2, 3, 4, 5, 4, 3, 2, 1]);
const STAR = [[0, 2], [1, 2], [2, 2], [3, 3], [4, 5], [5, 3], [6, 2], [0, 2]], SURGE = [[0, 4], [1, 12], [2, 4], [3, 4]];
// Changes of [width, height] a step, each for so many steps; a greater number is a smaller Pokémon.
const INHALE = [[16, 0, 4], [0, -3, 16], [4, 0, 4], [0, 0, 24], [-5, 3, 16]], SQUISH = [[0, 16, 4], [-2, 0, 8], [0, 4, 4], [0, 0, 24], [1, -5, 16]];

class Stage {
  constructor(meY, foeY) {
    this.me = { x: ME_X, y: meY };
    this.foe = { x: FOE_X, y: foeY };
    this.acts = [];
    this.keep = { dim: 0, air: null, lunge: 0 }; // what lasts until something changes it
  }
  /** Run `fn(t)` each step for `len` steps. */
  act(len, fn) { this.acts.push({ t: 0, len, fn }); }
  step() {
    this.now = { me: { x: this.keep.lunge, y: 0, w: 1, h: 1 }, foe: { x: 0, y: 0, w: 1, h: 1 }, shake: 0, haze: null, sprites: [] };
    for (const act of this.acts) act.fn(act.t++);
    this.acts = this.acts.filter(({ t, len }) => t < len);
    return { ...this.now, dim: this.keep.dim, air: this.keep.air };
  }
  sprite(key, len, fn) { this.act(len, (t) => { const at = fn(t); if (at) this.now.sprites.push({ key, frame: 0, scale: 1, ...at }); }); }

  /** To one side and back. */
  shake(who, x, y, times) { this.act(times * 2, (t) => { if (t % 4 < 2) { this.now[who].x += x; this.now[who].y += y; } }); }
  /** From side to side. */
  shiver(who, x, times) { this.act(times * 2, (t) => { this.now[who].x += t % 4 < 2 ? x : -x; }); }
  sway(who, axis, amp, speed, halves) {
    this.act(Math.floor(halves * 32768 / speed), (t) => {
      const v = sin((t + 1) * speed / 256, amp);
      if (axis === "x") this.now[who].x += v; else this.now[who].y -= Math.abs(v);
    });
  }
  squeeze(who, dw, dh, len) {
    this.act(len * 2, (t) => { const n = t < len ? t + 1 : len * 2 - t - 1; Object.assign(this.now[who], { w: 256 / (256 + dw * n), h: 256 / (256 + dh * n) }); });
  }
  /** Change shape with the feet on the ground, trembling from step `from` to `to`. */
  morph(who, list, from, to, every) {
    let w = 256, h = 256, left = 0;
    const steps = list.flatMap(([dw, dh, len]) => Array.from({ length: len }, () => [dw, dh]));
    this.act(steps.length, (t) => {
      w += steps[t][0]; h += steps[t][1];
      if (t >= from && t < to && t % every === 0) left ^= 1;
      Object.assign(this.now[who], { w: 256 / w, h: 256 / h, feet: true });
      if (t >= from && t < to) this.now[who].x += left ? -1 : 1;
    });
  }
  fade(from, to, every = 1) {
    const n = Math.abs(to - from);
    this.act(n * every, (t) => { this.keep.dim = (from + Math.sign(to - from) * Math.floor(t / every + 1)) / 16; });
  }
  hit(x, y, size, key = "impact") { this.sprite(key, 8, () => ({ x: this.foe.x + x, y: this.foe.y + y, scale: size })); }

  rock(x, frame, drift) {
    this.sprite("rocks", 48, (t) => t < 16 ? { x: this.foe.x + x, y: this.foe.y + 14 - cos(t * 4, 70), frame }
      : { x: this.foe.x + x + drift + sin(192 + (t - 16) * 4, drift), y: this.foe.y + 14 - cos(192 + (t - 16) * 4, 24), frame });
  }
  whirl(key, life, climb, turn, amp, hurry) {
    let y = this.foe.y + 32, left = climb, angle = 0;
    this.sprite(key, life, (t) => {
      if (left === 255) y -= 2; else if (left > 0) { y -= 2; left -= 2; }
      angle = (angle + (life - t < hurry ? 2 : 1) * turn) & 255;
      return { x: this.foe.x + cos(angle, amp), y: y + sin(angle, 5), frame: key === "leaf" ? seq(LEAF, t, true) : 0, behind: angle >= 128 };
    });
  }
  scatter(side, rocks) {
    this.hit(10 * side, -8, 0.84);
    this.shake("foe", 0, 3, 5);
    for (const [x, y, rise, frame] of rocks) {
      let speed = 0, dx = 0, dy = 0;
      this.sprite("rocks", 18, (t) => { speed += x; dx += Math.trunc(speed / 40); dy -= sin((t + 1) * 8, rise); return { x: FOE_X + x + dx, y: FOE_Y + y + dy, frame }; });
    }
  }
}

const ROCK_SLIDE = [[-20, 2, -10], [28, 3, 10], [-10, 3, -5], [10, 2, 6], [24, 3, 10], [-32, 4, -10], [-20, 2, -10], [30, 4, 10]];
// A script yields how many steps to wait, or WAIT until everything it started is over.
const WAIT = Infinity;
const FILMS = {
  *tackle(s) {
    s.act(8, (t) => { s.now.me.x += 4 * (t < 4 ? t + 1 : 7 - t); });
    yield 6;
    s.hit(0, 0, 0.69);
    s.shake("foe", 3, 0, 6);
  },
  *scratch(s) {
    s.sprite("scratch", length(SLASH), (t) => ({ ...s.foe, frame: seq(SLASH, t) }));
    s.shake("foe", 3, 0, 6);
  },
  *bite(s) {
    for (const [side, frame] of [[-1, 0], [1, 1]]) s.sprite("sharp_teeth", 20, (t) => ({ x: s.foe.x, y: s.foe.y + side * (32 - 3.2 * Math.min(t + 1, 19 - t)), frame }));
    yield 10;
    s.hit(0, 0, 0.69);
    s.shake("foe", 0, 4, 7);
  },
  *karate_chop(s) {
    s.sprite("hands_and_feet", 10, (t) => ({ x: s.foe.x - 16 + 1.6 * (t + 1), y: s.foe.y, frame: 3 }));
    yield WAIT;
    s.hit(0, 0, 0.69);
    s.shake("foe", 4, 0, 6);
  },
  *low_kick(s) {
    s.act(4, (t) => { s.keep.lunge = 5 * (t + 1); });
    s.sprite("hands_and_feet", 8, (t) => ({ x: s.foe.x - 24 + 5 * (t + 1), y: s.foe.y + 28, frame: 1 }));
    yield 4;
    s.hit(-8, 8, 0.69);
    // The game tilts the foe by 13°. Views can't turn a picture, so it gives way instead.
    s.act(12, (t) => { s.now.foe.x += t < 6 ? t + 1 : 11 - t; });
    yield WAIT;
    s.act(4, (t) => { s.keep.lunge = 5 * (3 - t); });
  },
  *seismic_toss(s) {
    s.fade(0, 16);
    yield WAIT;
    let y = 0, speed = 200;
    s.keep.air = 0;
    s.act(121, () => { y += speed / 10; speed -= 3; s.keep.air = y; });
    s.fade(16, 0);
    yield WAIT;
    s.scatter(-1, [[-12, 27, 2, 3], [8, 28, 3, 4], [-4, 30, 2, 3], [12, 25, 4, 4]]);
    yield 16;
    s.scatter(1, [[-12, 32, 3, 4], [8, 31, 2, 2], [-4, 28, 2, 3], [12, 30, 4, 3]]);
    yield WAIT;
    s.fade(0, 16);
    yield WAIT;
    s.keep.air = null;
    s.fade(16, 0);
  },
  *focus_energy(s) {
    const surge = function* () {
      for (const [i, [x, y, every]] of [[-24, 26, 2], [14, 28, 1], [-5, 10, 2], [28, 26, 3], [-12, 0, 1]].entries()) {
        if (i) yield 4;
        let rise = 0, up = 0;
        s.sprite("focus_energy", length(SURGE), (t) => { if (++rise > every) { rise = 0; up++; } up += rise; return { x: ME_X + x, y: ME_Y + y - up, frame: seq(SURGE, t) }; });
      }
    };
    yield* surge();
    yield 8;
    s.shiver("me", 1, 32);
    yield* surge();
    yield 8;
    yield* surge();
  },
  *water_gun(s) {
    const from = s.me.x + 20;
    s.sprite("small_bubbles", 40, (t) => ({ x: from + (s.foe.x - from) * (t + 1) / 40, y: s.me.y + (s.foe.y - s.me.y) * (t + 1) / 40 - sin((t + 1) * 3.2, 25) }));
    yield WAIT;
    s.shiver("foe", 1, 8);
    s.hit(0, 0, 0.69, "water_impact");
    for (const [i, [x, y, len]] of [[0, -15, 55], [15, -20, 50], [-15, -10, 45]].entries()) {
      if (i) yield 10;
      s.sprite("small_bubbles", len, (t) => ({ x: s.foe.x + x, y: s.foe.y + y + t + 1, frame: 1 }));
    }
  },
  *rock_slide(s) {
    s.act(11, (t) => { s.now.shake = t % 4 < 2 ? 0 : 7; });
    for (const [i, [x, frame, drift]] of [[-5, 3, -5], [5, 2, 6], [19, 3, 10], [-23, 4, -10]].entries()) { if (i) yield 2; s.rock(x, frame, drift); }
    s.shake("foe", 0, 5, 50);
    for (const [x, frame, drift] of [...ROCK_SLIDE, ...ROCK_SLIDE]) { yield 2; s.rock(x, frame, drift); }
  },
  *sandstorm(s) {
    s.act(157, (t) => { s.now.haze = { x: 6 * t, y: t, alpha: Math.min(7, Math.floor((t + 1) / 4), Math.ceil((157 - t) / 4)) / 16 }; });
    yield 16;
    for (const [i, [y, speed]] of [[10, 9], [90, 8], [50, 10], [20, 9], [70, 7.75], [0, 11], [60, 10]].entries()) {
      if (i) yield 10;
      const len = Math.ceil(336 / speed);
      for (const half of [0, 1]) s.sprite("flying_dirt", len, (t) => ({ x: -64 + 32 * half + speed * t, y: y + 0.375 * t, frame: half }));
    }
  },
  *twister(s) {
    for (const [wait, key, ...rest] of [[1, "leaf", 120, 70, 5, 70, 30], [1, "leaf", 115, 55, 6, 60, 25], [0, "leaf", 115, 60, 7, 60, 30], [3, "leaf", 115, 55, 10, 60, 30],
      [1, "rocks", 100, 50, 4, 50, 26], [1, "leaf", 105, 25, 8, 60, 20], [3, "leaf", 115, 40, 10, 48, 30], [0, "rocks", 120, 30, 6, 45, 25], [3, "leaf", 115, 35, 10, 60, 30],
      [3, "rocks", 105, 20, 8, 40, 0], [0, "leaf", 20, 255, 15, 32, 0], [0, "leaf", 110, 10, 8, 32, 20]]) {
      s.whirl(key, ...rest);
      if (wait) yield wait;
    }
    yield WAIT;
    s.shiver("foe", 3, 12);
    for (const [i, [x, y]] of [[-32, -16], [12, 9], [-9, 14], [32, 20]].entries()) { if (i) yield 4; s.hit(x, y, 0.5); }
  },
  *wrap(s) {
    s.act(32, (t) => { s.now.me.x += sin(t * 16, 6); s.now.me.y += 4 - cos(t * 16, 4); });
    s.squeeze("foe", 10, -5, 5);
    yield 16;
    s.squeeze("foe", 10, -5, 5);
  },
  *thunder_wave(s) {
    s.fade(0, 6);
    yield WAIT;
    yield 10;
    for (const [i, frame] of [0, 1, 2, 3, 0].entries()) { if (i) yield 2; s.sprite("spark", 15, () => ({ x: FOE_X, y: FOE_Y - 48 + 16 * (i + 1), frame })); }
    yield 12;
    for (const [i, y] of [-16, 0, 16].entries()) {
      if (i) yield 4;
      for (const half of [0, 1]) s.sprite("spark_h", 51, (t) => Math.floor((t + 1) / 3) % 2 ? null : { x: s.foe.x - 16 + 32 * half, y: s.foe.y + y, frame: half });
    }
    yield WAIT;
    s.fade(6, 0);
  },
  *screech(s) {
    s.shiver("me", 3, 2);
    for (const i of [0, 1]) {
      if (i) yield 2;
      s.sprite("purple_ring", 30, (t) => ({ x: s.me.x + 16 + (s.foe.x - s.me.x - 16) * (t + 1) / 30, y: s.me.y + (s.foe.y - s.me.y) * (t + 1) / 30, scale: (32 + 7 * t) / 256 }));
    }
    yield 18;
    s.sway("foe", "x", 6, 2048, 2);
  },
  *leer(s) {
    s.sprite("leer", length(GLARE), (t) => ({ x: s.me.x + 24, y: s.me.y - 12, frame: seq(GLARE, t) }));
    s.squeeze("me", -5, -5, 10);
    yield WAIT;
    yield 10;
    s.shiver("foe", 1, 9);
  },
  *growl(s) {
    for (const again of [0, 1]) {
      if (again) yield 15;
      for (const [y, rise, frames] of [[-8, -2.5, [0, 1]], [0, 0, [2, 3]], [8, 2.5, [4, 5]]]) {
        s.sprite("noise_line", 14, (t) => ({ x: ME_X + 24 + 2.5 * (t + 1), y: ME_Y + y + rise * (t + 1), frame: seq(each(3, frames), t, true) }));
      }
    }
    yield 10;
    s.shiver("foe", 1, 9);
  },
  *yawn(s) {
    s.morph("me", INHALE, 20, 43, 2);
    yield WAIT;
    for (const [i, [base, way]] of [[1, 1], [0.75, 1], [0.5, -1]].entries()) {
      if (i) yield 4;
      s.sprite("pink_cloud", 66, (t) => t > 58 && Math.floor((t - 58) / 2) % 2 ? null : {
        x: s.me.x + (s.foe.x - s.me.x) * (t + 1) / 64, y: s.me.y + (s.foe.y - s.me.y) * (t + 1) / 64 + sin((t + 1) * 8, 8),
        scale: base + way * (8 - Math.abs(8 - (t + 1) % 16)) / 32 });
    }
    yield WAIT;
    s.morph("foe", INHALE, 20, 43, 2);
  },
  *encore(s) {
    s.fade(0, 10, 3);
    yield WAIT;
    // The game widens the beam; here it fades in, and it lies behind the foe.
    s.sprite("spotlight", 122, (t) => ({ x: s.foe.x + 0.457 * (t < 20 ? 0 : t < 41 ? t - 20 : t < 82 ? 62 - t : t < 103 ? t - 103 : 0), y: s.foe.y - 8, scale: 1.5,
      alpha: 0.6 * Math.min(1, t / 20, (122 - t) / 19), behind: true }));
    for (const [way, frame] of [[-1, 3], [1, 1]]) s.sprite("tag_hand", 108, (t) => ({ x: ME_X + way * (2 + 2 * Math.abs(6 - (t + 1) % 12)), y: ME_Y, frame }));
    yield 16;
    s.sway("foe", "y", 8, 1536, 5);
    yield WAIT;
    s.fade(10, 0, 3);
  },
  *slack_off(s) {
    s.morph("me", SQUISH, 16, 39, 3);
    yield WAIT;
    for (const [i, [x, y]] of [[0, -5], [-15, 10], [-15, -15], [10, -5]].entries()) { if (i) yield 7; s.sprite("blue_star", length(STAR), (t) => ({ x: s.me.x + x, y: s.me.y + y, frame: seq(STAR, t) })); }
  },
  *curse(s) {
    s.sway("me", "x", 10, 1536, 3);
    yield WAIT;
    yield 10;
    // The game masks these with the Pokémon's shape.
    for (const [x, from] of [[-18, 0], [-8, 34], [3, 14], [13, 48], [21, 24]]) s.sprite("line", 64, (t) => ({ x: s.me.x + x, y: s.me.y - 32 + (from + 4 * t) % 64, alpha: 0.6 }));
  },
};

export const FILM_MOVES = Object.freeze(Object.keys(FILMS));
const made = new Map();

/** Every picture of `move`, FILM_MS apart, for Pokémon whose sprites are centred at these heights; null when it has none.
 *  A move longer than `maxMs` plays faster to fit. */
export function filmOf(move, meY, foeY, maxMs) {
  if (!Object.hasOwn(FILMS, move ?? "")) return null;
  const key = `${move}:${meY}:${foeY}:${maxMs}`;
  if (made.has(key)) return made.get(key);
  const stage = new Stage(meY, foeY), script = FILMS[move](stage), steps = [];
  let wait = 0, over = false;
  while (steps.length < 600) {
    while (!over && (wait === WAIT ? !stage.acts.length : wait <= 0)) { const { value, done } = script.next(); over = done; wait = value ?? 0; }
    if (over && !stage.acts.length) break;
    steps.push(stage.step());
    wait--;
  }
  const skip = Math.max(STEP, steps.length / Math.floor(maxMs / FILM_MS));
  const film = Array.from({ length: Math.ceil(steps.length / skip) }, (_, i) => steps[Math.floor(i * skip)]);
  if (made.size > 40) made.clear(); // each species pair stands at its own heights
  made.set(key, film);
  return film;
}

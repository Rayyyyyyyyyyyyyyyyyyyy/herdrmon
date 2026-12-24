// Emerald's own move animations, for the battle scenes (battle-scene.js). tools/move-films recorded them by running
// the game's animation code; build-art.mjs bakes one file per move, read the first time the move is used.

export const FILM_MS = 50; // a picture every three game frames
export const MOVE_MS = 2200; // the longest a move plays, and what its sounds are made for (tools/build-music.mjs)
const films = new Map();

/** The film of `move`: null when there is none, false while it is being read (`ready` is called after). */
export function filmOf(X, move, ready) {
  if (!move || !X.art.films) return null;
  if (!films.has(move)) {
    films.set(move, false);
    X.read(`${X.art.films}/${move}.json`).then((text) => { films.set(move, JSON.parse(text)); }).catch(() => { films.set(move, null); }).then(() => ready?.());
  }
  return films.get(move);
}

/** How long it plays, for a foe's move or yours; one longer than `maxMs` plays faster to fit. */
export const filmMs = (film, byFoe, maxMs) => Math.min(maxMs, film.by[+byFoe].length * FILM_MS);

const AT_REST = { x: 0, y: 0, w: 1, h: 1, alpha: 1 };
const pose = (m) => m ? { x: m[0], y: m[1], w: m[2] / 64, h: m[3] / 64, alpha: m[4] / 16 } : AT_REST;

/** What is on screen `ms` into it, or null once it is over. The game recorded it with both Pokémon at their standard
 *  height; `mineLift` and `foeLift` are how much lower yours stand, and whatever is near one moves along. */
export function stepOf(film, byFoe, ms, maxMs, mineLift = 0, foeLift = 0) {
  const frames = film.by[+byFoe], frame = frames[Math.floor(ms / filmMs(film, byFoe, maxMs) * frames.length)];
  if (!frame) return null;
  const [back, bx, by, dark, tint, wave, mine, foe, sprites] = frame;
  return { back: back < 0 ? null : film.backs[back], bx, by, dark: dark / 16, tint: tint ? { color: `#${tint[0]}`, alpha: tint[1] / 16 } : null,
    wave: wave ? { file: film.backs[wave[0]], x: wave[1], y: wave[2], alpha: wave[3] / 16, from: wave[4], to: wave[5] } : null, mine: pose(mine), foe: pose(foe),
    sprites: sprites.map(([pic, x, y, scale, alpha, depth]) => {
      const near = Math.max(0, Math.min(1, (x - 92) / 64)); // 0 beside yours, 1 beside the foe
      return { pic: film.pics[pic], x, y: y + mineLift * (1 - near) + foeLift * near, scale: scale / 64, alpha: alpha / 16, depth };
    }) };
}

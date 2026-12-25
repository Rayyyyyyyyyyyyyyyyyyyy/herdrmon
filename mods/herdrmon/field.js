// Shared pure walk-grid placement and pathfinding for World and Sanctuary.

import { hash } from "./shiny.js";
import { isWaterMon } from "./editions/pokedex.js";

export const keyOf = (x, y) => `${x},${y}`;

export const faceToward = (ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "down" : "up";
};

/**
 * Where the view starts along one axis, all in px: centred on `focus` but inside `area` ([start, length]), the place
 * itself. The rest of the map is filler trees, seen only when the view is larger than the place.
 */
export function cameraOn(focus, view, [start, length], whole) {
  const at = length <= view ? start + (length - view) / 2 : Math.max(start, Math.min(start + length - view, focus - view / 2));
  return Math.round(whole <= view ? (whole - view) / 2 : Math.max(0, Math.min(whole - view, at)));
}

/** What the player crosses between two tiles: the land, and the water too only when no way by land joins them. */
export const travelSet = (walkSet, surfSet, from, to) =>
  bfsPath(walkSet, from.x, from.y, to.x, to.y) ? walkSet : new Set([...walkSet, ...surfSet]);

export function bfsPath(walkSet, sx, sy, gx, gy, blocked = null) {
  return cardinalPath(walkSet, sx, sy, gx, gy, blocked);
}

function cardinalPath(tiles, sx, sy, gx, gy, blocked) {
  const start = keyOf(sx, sy), goal = keyOf(gx, gy);
  if (!tiles.has(start) || !tiles.has(goal)) return null;
  if (start === goal) return [[sx, sy]];
  const q = [[sx, sy]], parent = new Map([[start, null]]);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let head = 0; head < q.length; head++) {
    const [x, y] = q[head];
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy, k = keyOf(nx, ny);
      if (!tiles.has(k) || parent.has(k) || (blocked && k !== goal && blocked.has(k))) continue;
      parent.set(k, [x, y]);
      if (k === goal) {
        const path = [[gx, gy]];
        let cur = [x, y];
        while (cur) {
          path.push(cur);
          cur = parent.get(keyOf(cur[0], cur[1]));
        }
        return path.reverse();
      }
      q.push([nx, ny]);
    }
  }
  return null;
}

const WALK_DIRS = [[-1, 0], [1, 0], [0, 1], [0, -1], [-1, 1], [1, 1], [1, -1], [-1, -1]];
const CARDINALS = WALK_DIRS.slice(0, 4);
const _walkCache = new WeakMap(), _surfCache = new WeakMap();

function tileSetOf(map, field, cache) {
  let set = cache.get(map);
  if (!set) {
    set = new Set((map[field] ?? []).map(([x, y]) => keyOf(x, y)));
    cache.set(map, set);
  }
  return set;
}
export const walkSetOf = (map) => tileSetOf(map, "walk", _walkCache);
export const surfSetOf = (map) => tileSetOf(map, "surf", _surfCache);

export function fieldPresentation(person, spot) {
  if (spot?.terrain !== "water") return "land";
  if (spot.presentation) return spot.presentation;
  return isWaterMon(person.visualSpecies ?? person.species, person.customFile) ? "swim" : "surf";
}

export function evolutionAnchor(person, spot, previous) {
  const { x, y, grass, terrain = "land" } = spot;
  const { token, phase, from, to } = person.evoDisplay;
  const before = previous?.token === token ? previous.presentation : null;
  const presentation = phase === "reveal"
    ? fieldPresentation({ ...person, visualSpecies: to }, { terrain })
    : before ?? fieldPresentation({ ...person, visualSpecies: from }, { terrain });
  return { x, y, grass, terrain, presentation, token };
}

export function isWalkTile(map, tile) {
  const [x, y] = Array.isArray(tile) ? tile : [tile?.x, tile?.y];
  return Number.isFinite(x) && Number.isFinite(y) && walkSetOf(map).has(keyOf(x, y));
}

export function reserveAnchor(map, tile, used = new Set()) {
  const [x, y] = Array.isArray(tile) ? tile : [tile?.x, tile?.y];
  const key = keyOf(x, y);
  if (!isWalkTile(map, [x, y]) || used.has(key)) return null;
  used.add(key);
  return { x, y };
}

export function reserveZone(map, zone, count, used = new Set()) {
  if (!Number.isInteger(count) || count < 0) return null;
  const candidates = Array.isArray(zone) ? zone : [];
  const out = [];
  for (const tile of candidates) {
    if (out.length >= count) break;
    const reserved = reserveAnchor(map, tile, used);
    if (reserved) out.push(reserved);
  }
  return out.length === count ? out : null;
}

export function disjointWalkPaths(map, starts, used = new Set(), { maxLength = 3 } = {}) {
  const walkSet = walkSetOf(map);
  const reserved = new Set(used);
  const paths = [];
  for (const start of starts ?? []) {
    const origin = Array.isArray(start) ? { x: start[0], y: start[1] } : start;
    const startKey = keyOf(origin.x, origin.y);
    if (!walkSet.has(startKey)) return null;
    const q = [[origin.x, origin.y, [[origin.x, origin.y]]]];
    const seen = new Set([startKey]);
    let chosen = null;
    for (let head = 0; head < q.length && !chosen; head++) {
      const [x, y, path] = q[head];
      if (path.length > 1 && path.slice(1).every(([px, py]) => !reserved.has(keyOf(px, py)))) {
        chosen = path;
        break;
      }
      if (path.length >= maxLength) continue;
      for (const [dx, dy] of WALK_DIRS.slice(0, 4)) {
        const nx = x + dx, ny = y + dy, key = keyOf(nx, ny);
        if (!walkSet.has(key) || seen.has(key) || reserved.has(key)) continue;
        seen.add(key);
        q.push([nx, ny, [...path, [nx, ny]]]);
      }
    }
    if (!chosen) return null;
    for (const [x, y] of chosen) reserved.add(keyOf(x, y));
    paths.push(chosen.map(([x, y]) => ({ x, y })));
  }
  for (const key of reserved) used.add(key);
  return paths;
}

export function nearbyWalkable(walkSet, ax, ay, occupied, localUsed, maxCount, maxDistance = 3) {
  if (maxCount <= 0) return [];
  const out = [], seen = new Set([keyOf(ax, ay)]);
  const q = [[ax, ay, 0]];
  for (let head = 0; head < q.length && out.length < maxCount; head++) {
    const [x, y, dist] = q[head];
    if (dist > 0) {
      const key = keyOf(x, y);
      if (!occupied.has(key) && !localUsed.has(key)) out.push([x, y]);
    }
    if (dist >= maxDistance) continue;
    for (const [dx, dy] of WALK_DIRS) {
      const nx = x + dx, ny = y + dy, key = keyOf(nx, ny);
      if (!walkSet.has(key) || seen.has(key)) continue;
      seen.add(key);
      q.push([nx, ny, dist + 1]);
    }
  }
  return out;
}

const fieldSpot = (x, y, terrain = "land") => ({ x, y, terrain });
const spotKey = ({ x, y }) => keyOf(x, y);

function* probes(candidates, start) {
  const n = candidates.length;
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const stride = gcd(n, 37) === 1 ? 37 : 1;
  for (let tries = 0, i = start; tries < n; tries++, i = (i + stride) % n) yield candidates[i];
}

// Shore actors use same-terrain cardinal paths, including when a dry approach is their origin.
function nearbyFree(set, origin, occupied, local, maxDistance) {
  const queue = [[origin.x, origin.y, 0]], seen = new Set([spotKey(origin)]);
  for (let i = 0; i < queue.length; i++) {
    const [x, y, distance] = queue[i], key = keyOf(x, y);
    if (distance && !occupied.has(key) && !local.has(key)) return fieldSpot(x, y, origin.terrain);
    if (distance >= maxDistance) continue;
    for (const [dx, dy] of CARDINALS) {
      const nx = x + dx, ny = y + dy, next = keyOf(nx, ny);
      if (!set.has(next) || seen.has(next)) continue;
      seen.add(next);
      queue.push([nx, ny, distance + 1]);
    }
  }
  return null;
}

/** Tiles for everyone in `list`; nobody gets one of `exits`, where they would shut the way out. Whoever is `focused` always
 *  gets one, shared if need be: the player goes to them. The rest may be in `overflow`. */
export function placeCast(list, map, seed = "", { demo = false, strict = false, pinned = new Map(), water = true, exits = [], kept = [] } = {}) {
  const [ox, oy, w, h] = map.town;
  const walkSet = walkSetOf(map), surfSet = surfSetOf(map);
  const inBand = demo
    ? ([x, y]) => x >= ox + 2 && y >= oy + 12 && x < ox + w - 3 && y <= oy + 17
    : ([x, y]) => x >= ox + 1 && y >= oy + 2 && x < ox + w - 2 && y < oy + h - 1;
  const closed = new Set(exits.map(spotKey)), open = map.walk.filter(([x, y]) => !closed.has(keyOf(x, y)));
  const inTown = open.filter(inBand);
  const spots = inTown.length ? inTown : open;
  const shores = water && map.surf?.length && map.waterWild?.slots?.length
    ? map.surf.filter(([, , shore]) => shore === 1) : [];
  const shoreBand = shores.filter(inBand);
  const waterCands = demo && !shoreBand.length ? shores : shoreBand;
  const waterShare = waterCands.length ? Math.min(40, Math.round(100 * waterCands.length / (waterCands.length + spots.length))) : 0;
  const held = new Set(kept.map(spotKey)), occupied = new Set([...closed, ...held]);
  const entityTiles = new Set();
  const anchors = [];
  const out = {};
  const overflow = [];
  const locks = new Map(), lockedTiles = new Set(held);
  for (const person of list ?? []) {
    const spot = person.kind === "agent" ? pinned.get(person.address) : null;
    if (!spot) continue;
    const key = spotKey(spot);
    if (spot.terrain === "water" && !shores.length) continue;
    if (!(spot.terrain === "water" ? surfSet : walkSet).has(key) || lockedTiles.has(key)) continue;
    locks.set(person.address, spot);
    lockedTiles.add(key);
    occupied.add(key);
  }
  const wildDirs = [
    [2, 0], [-2, 0], [1, 0], [-1, 0], [2, -1], [-2, -1], [2, 1], [-2, 1],
    [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1],
  ];

  const tooClose = (x, y) => anchors.some(([ax, ay]) => Math.abs(x - ax) < (demo ? 4 : 3) && Math.abs(y - ay) < (demo ? 3 : 2));
  const approaches = (x, y) => CARDINALS.map(([dx, dy]) => fieldSpot(x + dx, y + dy))
    .filter((spot) => walkSet.has(spotKey(spot)) && !occupied.has(spotKey(spot)));

  const tryAgentWaterAnchor = ([ax, ay], subs, activeParent, activeSubs, requireWild, spacing) => {
    const anchor = fieldSpot(ax, ay, "water"), anchorKey = spotKey(anchor);
    if (!surfSet.has(anchorKey) || occupied.has(anchorKey) || (spacing && tooClose(ax, ay))) return null;
    const dry = approaches(ax, ay);
    for (const trainerSpot of dry) {
      for (const battleTrainerSpot of dry.length === 1 ? dry : dry.filter((spot) => spot !== trainerSpot)) {
        const local = new Set([anchorKey, spotKey(trainerSpot), spotKey(battleTrainerSpot)]);
        let wildSpot = null, jump = null;
        if (activeParent || activeSubs.length || requireWild) {
          for (const [dx, dy] of wildDirs) {
            if (dx && dy) continue;
            const candidate = fieldSpot(ax + dx, ay + dy, "water"), key = spotKey(candidate);
            const mid = Math.abs(dx) === 2 ? keyOf(ax + dx / 2, ay) : null;
            if (!surfSet.has(key) || occupied.has(key) || (mid && (!surfSet.has(mid) || occupied.has(mid)))) continue;
            wildSpot = candidate;
            local.add(key);
            if (mid) local.add(mid);
            jump = mid;
            break;
          }
          if ((requireWild || activeParent) && !wildSpot) continue;
        }
        const subSpots = [], subWildSpots = Array(subs.length).fill(null);
        for (const sub of subs) {
          const spot = (isWaterMon(sub?.species, sub?.customFile) && nearbyFree(surfSet, anchor, occupied, local, 3))
            || nearbyFree(walkSet, trainerSpot, occupied, local, 3);
          if (!spot) break;
          subSpots.push(spot);
          local.add(spotKey(spot));
        }
        if (subSpots.length !== subs.length) continue;
        let donated = false, complete = true;
        for (const index of activeSubs) {
          const origin = subSpots[index], set = origin.terrain === "water" ? surfSet : walkSet;
          let target = null;
          if (!activeParent && !donated && wildSpot?.terrain === origin.terrain
            && cardinalPath(set, origin.x, origin.y, wildSpot.x, wildSpot.y, new Set([...occupied, ...local]))) {
            target = wildSpot;
            donated = true;
          } else {
            target = nearbyFree(set, origin, occupied, local, 1);
          }
          if (!target) { complete = false; break; }
          local.add(spotKey(target));
          subWildSpots[index] = target;
        }
        if (!complete) continue;
        if (wildSpot && !activeParent && !requireWild && !donated) {
          local.delete(spotKey(wildSpot));
          if (jump) local.delete(jump);
          wildSpot = null;
        }
        return { ...anchor, grass: false, trainerSpot, battleTrainerSpot, wildSpot, subSpots, subWildSpots,
          encounterActive: activeParent || !!activeSubs.length, reserved: local };
      }
    }
    return null;
  };

  const tryShellWaterAnchor = ([x, y], person, spacing) => {
    const anchor = fieldSpot(x, y, "water"), key = spotKey(anchor);
    if (!surfSet.has(key) || occupied.has(key) || (spacing && tooClose(x, y))) return null;
    for (const trainerSpot of approaches(x, y)) {
      const local = new Set([key, spotKey(trainerSpot)]);
      const koSpot = person.ko
        ? (isWaterMon(person.ko.species, person.ko.customFile) && nearbyFree(surfSet, anchor, occupied, local, 3))
          || nearbyFree(walkSet, trainerSpot, occupied, local, 3)
        : null;
      if (person.ko && !koSpot) continue;
      return { ...anchor, grass: false, trainerSpot, koSpot };
    }
    return null;
  };

  // A field sprite is two tiles tall, so a roomy group keeps a free tile around each sub and wild.
  const halo = (used) => {
    const out = new Set(used);
    for (const key of used) {
      const [x, y] = key.split(",").map(Number);
      for (const [dx, dy] of WALK_DIRS) out.add(keyOf(x + dx, y + dy));
    }
    return out;
  };
  const pick = (ox, oy, used, count, maxDistance, roomy) => {
    if (!roomy) return nearbyWalkable(walkSet, ox, oy, occupied, used, count, maxDistance);
    const out = [];
    while (out.length < count) {
      const [next] = nearbyWalkable(walkSet, ox, oy, occupied, halo(used), 1, maxDistance);
      if (!next) break;
      out.push(next);
      used.add(keyOf(next[0], next[1]));
    }
    return out;
  };

  const tryAgentAnchor = (spot, subCount, requireSpacing, requireBothNeighbors, activeParent, activeSubs, roomy = false) => {
    const [ax, ay] = spot;
    if (occupied.has(keyOf(ax, ay))) return null;
    if (requireSpacing && tooClose(ax, ay)) return null;
    const battleBlocked = new Set([keyOf(ax, ay)]);
    let wildSpot = null;
    for (const [dx, dy] of wildDirs) {
      if (roomy && Math.max(Math.abs(dx), Math.abs(dy)) < 2) continue;
      const wx = ax + dx, wy = ay + dy, wk = keyOf(wx, wy);
      if (!walkSet.has(wk) || occupied.has(wk) || battleBlocked.has(wk)) continue;
      if (Math.abs(dx) === 2 && dy === 0) {
        const mid = keyOf(ax + dx / 2, ay);
        if (!walkSet.has(mid) || occupied.has(mid) || battleBlocked.has(mid)) continue;
        battleBlocked.add(mid);
      }
      wildSpot = fieldSpot(wx, wy);
      battleBlocked.add(wk);
      break;
    }
    const activeEncounter = activeParent || activeSubs.length > 0;
    if ((requireBothNeighbors || activeEncounter) && !wildSpot) return null;
    const wdx = wildSpot ? Math.sign(wildSpot.x - ax) : 1;
    const h1 = wdx ? -wdx : -1, h2 = -h1;
    const pickNeighbor = (dirs, blocked) => {
      for (const [dx, dy] of dirs) {
        const x = ax + dx, y = ay + dy, key = keyOf(x, y);
        if (walkSet.has(key) && !occupied.has(key) && !blocked.has(key)) return fieldSpot(x, y);
      }
      return null;
    };
    let battleTrainerSpot = pickNeighbor([
      [h1, 0], [0, -1], [h1, -1], [h2, -1], [h1, 1], [0, 1], [h2, 1], [h2, 0],
    ], battleBlocked);
    let trainerSpot = pickNeighbor([
      [h1, 0], [h2, 0], [0, -1], [0, 1], [h1, -1], [h2, -1], [h1, 1], [h2, 1],
    ], new Set([keyOf(ax, ay)]));
    if (!trainerSpot) trainerSpot = battleTrainerSpot;
    if (!battleTrainerSpot) battleTrainerSpot = trainerSpot;
    if (!trainerSpot) return null;
    const localUsed = new Set(battleBlocked);
    localUsed.add(keyOf(trainerSpot.x, trainerSpot.y));
    localUsed.add(keyOf(battleTrainerSpot.x, battleTrainerSpot.y));
    const subCoords = pick(ax, ay, localUsed, subCount, 3, roomy);
    if ((requireBothNeighbors || activeEncounter) && subCoords.length < subCount) return null;
    for (const [x, y] of subCoords) localUsed.add(keyOf(x, y));
    const subWildSpots = Array.from({ length: subCount }, () => null);
    let donated = false;
    for (const index of activeSubs) {
      const origin = subCoords[index];
      if (!origin) return null;
      if (!activeParent && !donated && wildSpot
        && bfsPath(walkSet, ...origin, wildSpot.x, wildSpot.y, new Set([...occupied, ...localUsed]))) {
        subWildSpots[index] = wildSpot;
        donated = true;
        continue;
      }
      const target = pick(origin[0], origin[1], localUsed, 1, 6, roomy)[0];
      if (!target) return null;
      localUsed.add(keyOf(target[0], target[1]));
      subWildSpots[index] = fieldSpot(...target);
    }
    return {
      ...fieldSpot(ax, ay),
      grass: spot[2] === 1,
      trainerSpot,
      battleTrainerSpot,
      wildSpot: wildSpot ?? trainerSpot,
      subSpots: subCoords.map(([x, y]) => fieldSpot(x, y)),
      subWildSpots,
      encounterActive: activeEncounter,
    };
  };

  const sorted = [...(list ?? [])].sort((a, b) => {
    const wetLock = (p) => Number(locks.get(p.address)?.terrain === "water");
    if (wetLock(a) !== wetLock(b)) return wetLock(b) - wetLock(a);
    if (demo && waterCands.length && (a.demoTerrain === "water") !== (b.demoTerrain === "water")) {
      return a.demoTerrain === "water" ? -1 : 1;
    }
    if (a.kind !== b.kind) return a.kind === "agent" ? -1 : 1;
    return String(a.address).localeCompare(String(b.address));
  });
  for (const person of sorted) {
    const identity = seed ? `${seed}:${person.address}` : person.address;
    const start = spots.length ? hash(identity) % spots.length : 0;
    const outside = (tiles) => [spots[start], ...spots, ...open].find(([x, y]) => !tiles.has(keyOf(x, y)));
    const preferWater = waterCands.length > 0 && (demo && person.demoTerrain
      ? person.demoTerrain === "water"
      : hash(`${identity}:terrain`) % 100 < waterShare
        * (person.kind === "agent" && isWaterMon(person.visualSpecies ?? person.species, person.customFile) ? 2 : 1));
    const waterStart = waterCands.length ? hash(`${identity}:shore`) % waterCands.length : 0;
    let chosen = null;
    if (person.kind === "agent") {
      const subs = (person.subs ?? []).slice(0, 8), subCount = subs.length;
      const lock = locks.get(person.address);
      const activeParent = person.status === "working" && !lock;
      const activeSubs = subs
        .map((sub, index) => sub?.status === "working" ? index : -1)
        .filter((index) => index >= 0);
      const activeEncounter = activeParent || activeSubs.length > 0;
      const attempts = strict || activeEncounter
        ? [[true, true], [false, true]]
        : [[true, true], [false, true], [true, false], [false, false]];
      if (lock) {
        occupied.delete(spotKey(lock));
        const anchor = [lock.x, lock.y, lock.grass ? 1 : 0];
        chosen = lock.terrain === "water"
          ? tryAgentWaterAnchor(anchor, subs, false, activeSubs, false, false)
            ?? tryAgentWaterAnchor(anchor, subs, false, [], false, false)
            ?? tryAgentWaterAnchor(anchor, [], false, [], false, false)
          : tryAgentAnchor(anchor, subCount, false, false, false, activeSubs, true)
            ?? tryAgentAnchor(anchor, subCount, false, false, false, activeSubs)
            ?? tryAgentAnchor(anchor, subCount, false, false, false, []);
      } else {
        if (preferWater) {
          for (const spacing of [true, false]) {
            for (const candidate of probes(waterCands, waterStart)) {
              chosen = tryAgentWaterAnchor(candidate, subs, activeParent, activeSubs, strict, spacing);
              if (chosen) break;
            }
            if (chosen) break;
          }
        }
        for (const roomy of [true, false]) {
          for (const [spacing, neighbors] of attempts) {
            if (chosen) break;
            for (const candidate of probes(spots, start)) {
              chosen = tryAgentAnchor(candidate, subCount, spacing, neighbors, activeParent, activeSubs, roomy);
              if (chosen) break;
            }
          }
        }
      }
      const fallback = lock ? (lock.terrain !== "water" ? [lock.x, lock.y, lock.grass ? 1 : 0] : null)
        : !chosen && !strict && (person.focused || (!preferWater && !activeEncounter)) && spots.length
          ? outside(lockedTiles) : null;
      if (!chosen && fallback) {
        const spot = fallback;
        chosen = {
          ...fieldSpot(spot[0], spot[1]), grass: spot[2] === 1,
          trainerSpot: fieldSpot(spot[0], spot[1]),
          battleTrainerSpot: fieldSpot(spot[0], spot[1]),
          wildSpot: fieldSpot(spot[0], spot[1]),
          subSpots: [],
          subWildSpots: [],
          encounterActive: false,
        };
      }
      if (!chosen) {
        if (lock) occupied.add(spotKey(lock));
        overflow.push(person);
        continue;
      }
      if (lock?.presentation) chosen.presentation = lock.presentation;
      for (const key of chosen.reserved ?? []) occupied.add(key);
      delete chosen.reserved;
      anchors.push([chosen.x, chosen.y]);
      for (const spot of [
        chosen,
        chosen.trainerSpot,
        chosen.battleTrainerSpot,
        chosen.wildSpot,
        ...chosen.subSpots,
        ...chosen.subWildSpots.filter(Boolean),
      ].filter(Boolean)) {
        occupied.add(keyOf(spot.x, spot.y));
      }
      entityTiles.add(keyOf(chosen.x, chosen.y));
      if (activeParent && chosen.wildSpot) entityTiles.add(spotKey(chosen.wildSpot));
      for (const spot of chosen.subWildSpots.filter(Boolean)) entityTiles.add(keyOf(spot.x, spot.y));
      for (const spot of chosen.subSpots) entityTiles.add(keyOf(spot.x, spot.y));
      out[person.address] = chosen;
      continue;
    }

    const tryShellAnchor = (candidate, requireSpacing, requireNeighbor) => {
      const [sx, sy] = candidate;
      if (occupied.has(keyOf(sx, sy))) return null;
      if (requireSpacing && tooClose(sx, sy)) return null;
      const local = new Set([keyOf(sx, sy)]);
      const neighbor = () => {
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1], ...wildDirs]) {
          const x = sx + dx, y = sy + dy, key = keyOf(x, y);
          if (walkSet.has(key) && !occupied.has(key) && !local.has(key)) {
            local.add(key);
            return fieldSpot(x, y);
          }
        }
        return null;
      };
      const trainerSpot = neighbor();
      if (requireNeighbor && !trainerSpot) return null;
      const koSpot = person.ko ? neighbor() : null;
      if (requireNeighbor && person.ko && !koSpot) return null;
      return {
        ...fieldSpot(sx, sy), grass: candidate[2] === 1,
        trainerSpot: trainerSpot ?? fieldSpot(sx, sy),
        koSpot: koSpot ?? (person.ko ? (trainerSpot ?? fieldSpot(sx, sy)) : null),
      };
    };
    if (preferWater) {
      for (const spacing of [true, false]) {
        for (const candidate of probes(waterCands, waterStart)) {
          chosen = tryShellWaterAnchor(candidate, person, spacing);
          if (chosen) break;
        }
        if (chosen) break;
      }
    }
    const attempts = strict || preferWater ? [[true, true], [false, true]] : [[true, true], [false, true], [true, false], [false, false]];
    for (const [spacing, neighbor] of attempts) {
      if (chosen) break;
      for (const candidate of probes(spots, start)) {
        chosen = tryShellAnchor(candidate, spacing, neighbor);
        if (chosen) break;
      }
    }
    const spot = !chosen && !strict && (person.focused || !preferWater) && spots.length ? outside(held) : null;
    if (spot) {
      chosen = {
        ...fieldSpot(spot[0], spot[1]), grass: spot[2] === 1,
        trainerSpot: fieldSpot(spot[0], spot[1]),
        koSpot: person.ko ? fieldSpot(spot[0], spot[1]) : null,
      };
    }
    if (!chosen) {
      overflow.push(person);
      continue;
    }
    anchors.push([chosen.x, chosen.y]);
    for (const spot of [chosen, chosen.trainerSpot, chosen.koSpot].filter(Boolean)) occupied.add(keyOf(spot.x, spot.y));
    entityTiles.add(keyOf(chosen.x, chosen.y));
    if (chosen.koSpot) entityTiles.add(keyOf(chosen.koSpot.x, chosen.koSpot.y));
    out[person.address] = chosen;
  }
  return { out, walkSet, surfSet, entityTiles, reservedTiles: occupied, overflow };
}

export function placePastures(list, map, seed = "", { demo = false, pinned = new Map(), pinPages = new Map() } = {}) {
  const pages = [];
  let pending = [...(list ?? [])];
  while (pending.length) {
    const index = pages.length;
    const candidates = pending.filter((person) => (pinPages.get(person.address) ?? index) <= index);
    // If a group shrinks, collapse an empty earlier page without losing a still-active anchor.
    const nextPinPage = candidates.length ? index : Math.min(...pending.map((person) => pinPages.get(person.address)));
    const roster = candidates.length ? candidates : pending.filter((person) => pinPages.get(person.address) === nextPinPage);
    const page = placeCast(roster, map, `${seed}:${index}`, { strict: true, demo, pinned });
    const placed = new Set(Object.keys(page.out));
    if (!placed.size) throw new Error(`map walk grid cannot place ${roster[0]?.address ?? "entity"}`);
    pages.push(page);
    pending = pending.filter((person) => !placed.has(person.address));
  }
  return pages.length ? pages : [placeCast([], map, `${seed}:0`, { strict: true, demo })];
}

// ---- walking around -----------------------------------------------------------------------------

/** The free tile of land or water closest to a point on the map, or null. */
export function nearestWalkable(map, x, y, blocked = new Set()) {
  let best = null, dist = Infinity;
  for (const [tx, ty] of [...map.walk, ...(map.surf ?? [])]) {
    const d = Math.hypot(tx - x, ty - y);
    if (d < dist && !blocked.has(keyOf(tx, ty))) { best = { x: tx, y: ty }; dist = d; }
  }
  return best;
}

/** Tiles of land and water on the edge of the map, where a link of the edition can lead to another one. */
export const roadExits = (map) => {
  const [ox, oy, w, h] = map.town;
  return [...map.walk, ...(map.surf ?? [])].flatMap(([x, y]) => {
    const side = x === ox ? "left" : x === ox + w - 1 ? "right" : y === oy ? "up" : y === oy + h - 1 ? "down" : null;
    return side ? [{ x, y, side }] : [];
  });
};

/** A free tile for someone who stays put: away from the exits, and with a way around for whoever walks by.
 *  `roll` picks it; null when there is none. */
export function standingTile(map, blocked, roll, exits) {
  const walkSet = walkSetOf(map);
  for (const [x, y] of map.walk.length ? probes(map.walk, roll % map.walk.length) : []) {
    if (blocked.has(keyOf(x, y)) || exits.some((exit) => Math.max(Math.abs(exit.x - x), Math.abs(exit.y - y)) <= 2)) continue;
    const beside = WALK_DIRS.map(([dx, dy]) => [x + dx, y + dy]).filter(([tx, ty]) => walkSet.has(keyOf(tx, ty)));
    const here = new Set([keyOf(x, y)]), [first, ...others] = beside;
    if (beside.length > 2 && others.every(([tx, ty]) => bfsPath(walkSet, first[0], first[1], tx, ty, here))) return { x, y };
  }
  return null;
}

/** The tiles next to someone from which the player talks to them. */
export const besideTiles = (walkSet, { x, y }, blocked = new Set()) => [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
  .filter((tile) => walkSet.has(spotKey(tile)) && !blocked.has(spotKey(tile)));

/** `standingTile()`, best with room for a level battle: another roll finds one on nearly every road. */
export function rivalTile(map, blocked, roll, exits) {
  const tiles = Array.from({ length: 8 }, (_, i) => standingTile(map, blocked, roll + i * 97, exits)).filter(Boolean);
  return tiles.find((at) => trainerLines(walkSetOf(map), at, blocked).some(({ level }) => level)) ?? tiles[0] ?? null;
}

/** Room for a battle beside the player: your Pokémon next to them, the foe one or two tiles beyond it. */
export function battleSpots(tiles, { x, y }, blocked = new Set(), terrain) {
  const free = (tx, ty) => tiles.has(keyOf(tx, ty)) && !blocked.has(keyOf(tx, ty));
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!free(x + dx, y + dy) || !free(x + 2 * dx, y + 2 * dy)) continue;
    const n = free(x + 3 * dx, y + 3 * dy) ? 3 : 2;
    return { mon: fieldSpot(x + dx, y + dy, terrain), foe: fieldSpot(x + n * dx, y + n * dy, terrain) };
  }
  return null;
}

/** Where to stand to battle a trainer at x, y: in line with them, both Pokémon between you, theirs beside them.
 *  Level lines first, since the attacks fly sideways; a free tile between the two where there is room. */
export function trainerLines(walkSet, { x, y }, blocked = new Set()) {
  const lines = [];
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
    const at = (n) => fieldSpot(x + n * dx, y + n * dy);
    let room = 0;
    while (room < 4 && walkSet.has(keyOf(x + (room + 1) * dx, y + (room + 1) * dy)) && !blocked.has(keyOf(x + (room + 1) * dx, y + (room + 1) * dy))) room++;
    if (room >= 3) lines.push({ x: x + room * dx, y: y + room * dy, level: dy === 0, spots: { foe: at(1), mon: at(room - 1) } });
  }
  return lines;
}

// A stroll: rest at home, up to three tiles out, a pause long enough for a battle, and the same way back.
export const STROLL_STEP_MS = 700;
const STROLL = [0, 0, 0, 0, 0, 0, 1, 2, 3, 3, 3, 3, 3, 3, 2, 1];

/** Tiles a Pokémon may use: free, and nearer its own home than any in `homes`, which keeps two of them apart. */
const territory = (home, { walkSet, homes = [], blocked = new Set() }) => {
  const far = (p, x, y) => Math.abs(p.x - x) + Math.abs(p.y - y);
  return (x, y) => walkSet.has(keyOf(x, y)) && !blocked.has(keyOf(x, y)) && homes.every((other) => far(home, x, y) < far(other, x, y));
};

/** Where a wild Pokémon can jump out at one strolling at `at`: two tiles off if there is room, else one, else null. */
export function strollFoeSpot(home, at, ground) {
  const mine = territory(home, ground);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (!mine(at.x + dx, at.y + dy)) continue;
    const n = mine(at.x + 2 * dx, at.y + 2 * dy) ? 2 : 1;
    return fieldSpot(at.x + n * dx, at.y + n * dy);
  }
  return null;
}

/**
 * Where a resting Pokémon is on its stroll. Worked out from the clock alone, so nothing is stored and
 * every tile follows from the last. `until` is when it moves next; `arrived` is the first step of the pause.
 */
export function strollAt(address, home, now, ground) {
  const slot = Math.floor(now / STROLL_STEP_MS) + hash(address) % STROLL.length;
  const round = Math.floor(slot / STROLL.length), at = slot % STROLL.length;
  const mine = territory(home, ground), path = [home];
  while (path.length < 4) {
    const last = path[path.length - 1];
    const next = CARDINALS.map(([dx, dy]) => ({ x: last.x + dx, y: last.y + dy })).filter(({ x, y }) =>
      mine(x, y) && !path.some((p) => p.x === x && p.y === y));
    if (!next.length) break;
    path.push(next[hash(`${address}:${round}:${path.length}`) % next.length]);
  }
  if (path.length === 1) return { x: home.x, y: home.y, out: false, moving: false, dx: 0, until: Infinity };
  const tile = (i) => path[Math.min(STROLL[i], path.length - 1)];
  const here = tile(at), before = tile((at + STROLL.length - 1) % STROLL.length);
  let ahead = 1;
  while (at + ahead < STROLL.length && tile(at + ahead) === here) ahead++;
  return { x: here.x, y: here.y, out: here !== home, arrived: at === STROLL.indexOf(3), moving: here !== before, dx: here.x - before.x,
    until: (Math.floor(now / STROLL_STEP_MS) + ahead) * STROLL_STEP_MS };
}

/** A home tile for each of `ids`, scattered over the whole map and three tiles or more from each other and from
 *  `taken`. One keeps its home in `kept` while that stays free, so nobody jumps when another leaves; one without
 *  room gets none. */
export function roamHomes(map, taken, ids, blocked, kept = new Map()) {
  const walkSet = walkSetOf(map), homes = new Map();
  const free = (tile) => walkSet.has(keyOf(tile.x, tile.y)) && !blocked.has(keyOf(tile.x, tile.y));
  for (const id of ids) if (kept.has(id) && free(kept.get(id))) homes.set(id, kept.get(id));
  if (homes.size === ids.length) return homes; // every frame but the first
  const tiles = map.walk.map(([x, y]) => ({ x, y })).filter(free);
  for (const id of ids) {
    if (homes.has(id)) continue;
    const others = [...taken, ...homes.values()];
    const room = tiles.map((tile) => Math.min(99, ...others.map((other) => Math.abs(other.x - tile.x) + Math.abs(other.y - tile.y))));
    // One of the emptier places by chance: the very emptiest are always the corners.
    const most = Math.max(0, ...room), open = tiles.filter((_, i) => room[i] >= Math.max(3, most * 0.7));
    if (open.length) homes.set(id, open[hash(`home:${id}`) % open.length]);
  }
  return homes;
}

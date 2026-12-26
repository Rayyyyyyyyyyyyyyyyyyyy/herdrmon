// Pure activity/interaction resolver. It classifies metadata only, never terminal output.

import { buildInteractionIndex, declaredLinks, declaredSides, talkComponent } from "./interactions.js";
import { ROAD_WILD } from "./editions/battle-data.js";
import { roadExits } from "./field.js";
export { parseInteraction } from "./interactions.js";

export const SCENE_IDS = Object.freeze(["town", "route", "gym", "center", "house", "lab", "mart", "arena", "legends"]);

const SCENE_SET = new Set(SCENE_IDS);
const ACTIVITIES = Object.freeze([
  { id: "house", explicit: ["idle", "rest", "sleep", "cooldown"], fallback: ["rest", "sleep", "cooldown"] },
  { id: "gym", explicit: ["test", "tests", "testing", "ci", "review", "verify", "verification", "lint", "check"] },
  { id: "center", explicit: ["compact", "compaction", "recover", "recovery", "heal", "retry", "error", "failure", "failed"] },
  { id: "lab", explicit: ["read", "search", "research", "investigate", "investigation", "explore", "plan"] },
  { id: "mart", explicit: ["install", "setup", "configure", "configuration", "dependency", "dependencies", "package", "upgrade"] },
]);
const labelsOf = (person) => person?.labels && typeof person.labels === "object" ? person.labels : {};
const wordsOf = (value) => String(value ?? "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function cueFor(id, words, defaultCue = true) {
  if (id === "center") {
    if (["compact", "compaction"].some((word) => words.has(word))) return "compaction";
    if (["error", "failure", "failed"].some((word) => words.has(word))) return "failure";
    if (["recover", "recovery", "heal", "retry"].some((word) => words.has(word))) return "recovery";
    return defaultCue ? "recovery" : null;
  }
  if (id === "gym") return "verification";
  if (id === "house") return "rest";
  if (id === "lab") return "research";
  if (id === "mart") return "configuration";
  return null;
}

function activityFor(person) {
  const explicitWords = new Set(wordsOf(labelsOf(person)["herdrmon.activity"]));
  for (const activity of ACTIVITIES) {
    if (activity.explicit.some((word) => explicitWords.has(word))) {
      return { id: activity.id, cue: cueFor(activity.id, explicitWords), source: "activity" };
    }
  }
  const fallbackWords = new Set([
    ...wordsOf(person?.title),
    ...wordsOf(person?.tabName),
    ...wordsOf(person?.paneName),
    ...wordsOf(person?.name),
  ]);
  for (const activity of ACTIVITIES) {
    const tokens = activity.fallback ?? activity.explicit;
    if (tokens.some((word) => fallbackWords.has(word))) {
      return { id: activity.id, cue: cueFor(activity.id, fallbackWords), source: "fallback" };
    }
  }
  return null;
}

export function activitySignal(person) {
  return activityFor(person)?.id ?? null;
}

export function sceneSignal(person) {
  const explicit = String(labelsOf(person)["herdrmon.scene"] ?? "").trim().toLowerCase();
  const explicitActivityWords = new Set(wordsOf(labelsOf(person)["herdrmon.activity"]));
  const activityWords = new Set([
    ...explicitActivityWords,
    ...wordsOf(person?.title),
    ...wordsOf(person?.tabName),
    ...wordsOf(person?.paneName),
    ...wordsOf(person?.name),
  ]);
  if (SCENE_SET.has(explicit)) {
    const activityCue = cueFor(explicit, explicitActivityWords, false);
    return { id: explicit, cue: activityCue ?? cueFor(explicit, activityWords), source: "explicit" };
  }
  return activityFor(person) ?? { id: "town", cue: null, source: "town" };
}

export function sceneForPerson(person) {
  return sceneSignal(person).id;
}

export function bindSceneParticipants(regionCast, focusedAddress, index = buildInteractionIndex(regionCast)) {
  const focused = index.actors.get(focusedAddress);
  if (!focused) return null;
  const owned = index.groups.filter((group) => group.participants.some((a) => a.rootAddress === focused.rootAddress));
  const group = owned.find((g) => g.participants.some((a) => a.address === focusedAddress && a.role !== "referee"))
    ?? (owned.length === 1 ? owned[0] : null);
  return group && { ...group, focusedRoot: focused.rootAddress, focus: focused.address,
    sides: declaredSides(group, focused), links: declaredLinks(group, focused) };
}

export function resolveScene(regionCast, { focusedAddress = null, talk = [], now, index = buildInteractionIndex(regionCast, { talk, now }) } = {}) {
  const focused = index.actors.get(focusedAddress);
  const signal = focused ? sceneSignal(focused.person) : { id: "town", cue: null, source: "town" };
  const solo = { ...signal, locationKey: signal.id === "town" ? null : signal.id === "route" ? "route117" : signal.id,
    reason: signal.source, challengers: [], arbitrators: [], participants: focused ? [focused] : [], links: [] };
  if (signal.source === "explicit") {
    return solo;
  }
  const binding = bindSceneParticipants(regionCast, focusedAddress, index);
  if (binding?.duelists.length === 2 && binding.arbitrators.length === 1) {
    const staged = { ...binding, referee: null, sides: { ...binding.sides, referee: null },
      participants: binding.participants.filter((actor) => actor.role !== "referee"),
      links: binding.links.filter(({ a, b }) => a !== binding.referee?.address && b !== binding.referee?.address) };
    return { id: "legends", cue: "arbitration", source: "interaction", locationKey: "legends", reason: "interaction", ...staged };
  }
  const conversation = focused && talkComponent(index, focused);
  const fleet = binding?.duelists.length >= 3 || (binding?.duelists.length === 2 && binding.referee && binding.mixed)
    ? binding : conversation?.participants.length >= 3 ? conversation : null;
  if (fleet) {
    return { id: "arena", cue: "challenge", source: "interaction", locationKey: "arena", reason: "interaction", ...fleet };
  }
  const coLocated = (first, second) => {
    const a = first?.person.space, b = second?.person.space;
    return !a || !b || a === b;
  };
  const declaredPair = [binding, ...index.groups].find((g) => g?.participants.length === 2
    && g.participants.some((a) => a.rootAddress === focused?.rootAddress) && coLocated(...g.participants));
  const talkPair = conversation?.links.some(({ a, b }) => coLocated(index.actors.get(a), index.actors.get(b)));
  const pair = declaredPair ?? (talkPair ? conversation : null);
  if (pair) return { ...pair, id: "town", cue: null, source: "interaction", locationKey: null, reason: "interaction-pair" };
  return solo;
}

// Which map stages a Gym or Arena scene, among the edition's locations of that kind present in the
// baked art (`available`; an older bake has only Rustboro Gym and the Battle Arena). A Gym prefers
// the town's own; otherwise the seed (terminal or conversation group) picks one, so different
// agents visit different maps and each keeps the same one.
export function sceneLocationFor(locations, kind, { town = null, seed = "", available = () => true } = {}) {
  const options = (locations ?? []).filter((location) => location.scene?.kind === kind && available(location.key));
  if (!options.length) return null;
  const own = town && options.find((location) => location.town === town);
  if (own) return own;
  let h = 2166136261;
  for (const c of String(seed ?? "")) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return options[(h >>> 0) % options.length];
}

/** { [spaceId]: road or town key }: where the player walked with that space. Missing: the road beside its town. */
export const ROADS_KEY = "herdrmon.roads";
/** In the Safari Zone, where no trainers come. */
export const inSafari = (X, key) => !!X.locations?.find((place) => place.key === key)?.safari;

/** A map in the edition's `links`: { key, name, map }. Null for any other and before it is baked. */
export function mapAt(X, key) {
  if (!X.links?.some((ends) => ends.some(([name]) => name === key))) return null;
  const info = [...X.towns, ...X.locations].find((place) => place.key === key), map = X.art.towns?.[key] ?? X.art.locations?.[key];
  return map ? { key, name: info.name, map, ...(info.interior && { interior: true }) } : null;
}

/** The map a space's field shows: the road or town it walked to, else the wild road beside its town, or the
 *  town in art baked without roads. */
export const fieldMapOf = (X, town, walkedTo = null) => mapAt(X, walkedTo) ?? mapAt(X, town.route)
  ?? { key: town.key, name: town.name, map: X.art.towns[town.key] };

/** Every map there is to walk on, in the edition's order. */
export const wildMaps = (X) => X.locations.map(({ key }) => mapAt(X, key)).filter(Boolean);

/** The tiles of one end of a link, on a baked map. */
export function gatesOf(X, [key, side, tile]) {
  const { map } = mapAt(X, key), [ox, oy] = map.town;
  return tile ? [{ x: ox + tile[0], y: oy + tile[1], side }] : roadExits(map).filter((exit) => exit.side === side);
}

/** The ways out of a map: its tiles that lead to another baked one, with that end of the link as `to`. */
export const exitsOf = (X, key) => (X.links ?? []).flatMap(([a, b]) => [[a, b], [b, a]])
  .filter(([from, to]) => from[0] === key && mapAt(X, key) && mapAt(X, to[0]))
  .flatMap(([from, to]) => gatesOf(X, from).map((tile) => ({ ...tile, to })));

/** The place a space shows and its theme's number in the soundtrack. */
export function themeOf(X, town, walkedTo) {
  const { key, name } = fieldMapOf(X, town, walkedTo), { towns } = X.soundtrack;
  return { name, track: towns[key] ?? towns[town.key] };
}

/** `raw` with `spaceId` moved to `road` (or a town), without the spaces that closed. */
export function moveToRoad(raw, spaceList, spaceId, road) {
  const live = new Set(spaceList.map(({ id }) => id));
  return { ...Object.fromEntries(Object.entries(raw ?? {}).filter(([id]) => live.has(id))), [spaceId]: road };
}

// ---- who lives where ----------------------------------------------------------------------------

/** Who comes out of the water of map `key`: { slots } as in the game, half of it guests where there are some; undefined without water. */
export function waterPool(X, key, map) {
  const own = map?.waterWild, guests = X.waterGuests?.[key] ?? [];
  if (!own || !guests.length) return own;
  const total = own.slots.reduce((sum, { rate }) => sum + rate, 0);
  return { slots: [...own.slots.map((slot) => ({ ...slot, rate: slot.rate * guests.length })), ...guests.map((species) => ({ species, rate: total }))] };
}
/** The same as a list to draw from, each as often as it comes. */
export const speciesIn = (pool) => pool?.slots.flatMap(({ species, rate }) => Array(rate).fill(species));

/** Who can jump out on dry land: half of it the road's own Pokémon, half its guests. A water route has those of its water,
 *  and off the roads it is everyone. */
export function landPool(X, road) {
  if (!Object.hasOwn(ROAD_WILD, road ?? "")) return speciesIn(waterPool(X, road, mapAt(X, road)?.map)) ?? X.wild;
  const own = ROAD_WILD[road], guests = X.roadGuests?.[road] ?? [];
  return guests.length ? [...own.flatMap((species) => guests.map(() => species)), ...guests.flatMap((species) => own.map(() => species))] : own;
}

/** The names of the roads where a species lives, on land or water. */
export const homesOf = (X, species) => X.locations
  .filter(({ key }) => ROAD_WILD[key]?.includes(species) || X.roadGuests[key]?.includes(species)
    || (mapAt(X, key) && waterPool(X, key, mapAt(X, key).map)?.slots.some((slot) => slot.species === species))).map(({ name }) => name);

export function resolveWorldView({ regionCast = [], focusedAddress = null, spaceId = null, flyDestination = null, talk = [], now, index } = {}) {
  const resolved = resolveScene(regionCast, { focusedAddress, talk, now, index });
  const visitingSootopolis = flyDestination?.kind === "sootopolis"
    && (!flyDestination.spaceId || !spaceId || flyDestination.spaceId === spaceId);
  if (visitingSootopolis && resolved.id !== "legends") {
    return {
      id: "sootopolis",
      cue: null,
      source: "fly",
      locationKey: "legends",
      reason: "fly",
      challengers: [],
      arbitrators: [],
      participants: resolved.participants,
      ambientSootopolis: true,
      suppressWeather: true,
    };
  }
  return {
    ...resolved,
    ambientSootopolis: false,
    suppressWeather: resolved.id === "legends",
  };
}

export function resolveWorldWeather(baseWeather, { ambientSootopolis = false, frame = null, interior = false } = {}) {
  if (ambientSootopolis) {
    return { kind: "clear", working: baseWeather?.working ?? 0, blocked: baseWeather?.blocked ?? 0, text: "", allowed: false };
  }
  const allowed = !frame?.suppressWeather && !interior;
  return {
    kind: baseWeather?.kind ?? "clear",
    working: baseWeather?.working ?? 0,
    blocked: baseWeather?.blocked ?? 0,
    text: baseWeather?.text ?? "",
    allowed,
  };
}

export function sceneTransitionMode(previous, next) {
  if (previous
    && next
    && previous.spaceId === next.spaceId
    && previous.mapKey === next.mapKey) return "same";
  return previous?.interior || next?.interior ? "door" : "fly";
}

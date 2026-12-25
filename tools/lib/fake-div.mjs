// The one stand-in for GPUI's div() that keeps its children, as strict about them as the app: a looser one lets a test
// pass on a view that throws in Herdr.
import assert from "node:assert/strict";

const isChild = (kid) => ["string", "number", "boolean"].includes(typeof kid) || (kid !== null && typeof kid === "object" && !Array.isArray(kid));

/** What child() or children() adds: one element, or one list of them with no list or gap inside. */
export function kidsOf(key, args) {
  const kids = key === "child" ? args : [...args[0]], bad = kids.find((kid) => !isChild(kid));
  assert.ok(args.length === 1 && kids.every(isChild),
    `Herdr refuses this ${key}(): give child() one element and children() one flat list, not ${Array.isArray(bad) ? "a list inside" : `${bad} (${args.length} arguments)`}`);
  return kids;
}

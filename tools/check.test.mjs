import assert from "node:assert/strict";
import test from "node:test";
import { repeats } from "./check.mjs";
import { kidsOf } from "./lib/fake-div.mjs";

test("the mistakes made here before are found, each with what to use instead", () => {
  const find = (path, text, allowed) => repeats({ [path]: text }, allowed);
  // As it was before 12796d7, a56da6f and 38f1738.
  assert.match(find("mods/herdrmon/league.js", '  roxanne: place("杜娟", "卡那茲市", {}),').join(), /league\.js:1: "卡那茲市" belongs to .*emerald\.js/);
  assert.match(find("tools/a.test.mjs", 'if (key === "child" || key === "children") return (...args) => { data.kids.push(...args.flat(Infinity)); };').join(), /kidsOf\(\)/);
  assert.match(find("tools/a.test.mjs", "assert.match(optionsSource, /x/);", 0).join(), /1 asserts on source text, 0 allowed/);
  assert.deepEqual(find("mods/herdrmon/story.js", 'text: "我先回綠茵鎮，從頭再練起。"'), [], "a place inside a line of the story");
  assert.deepEqual(find("tools/a.test.mjs", 'if (key === "children") return (...args) => kidsOf(key, args);'), []);
});

test("the fake div() takes what Herdr takes", () => {
  assert.deepEqual([kidsOf("child", ["a"]), kidsOf("children", [[1, {}]])], [["a"], [1, {}]]);
  for (const [key, args] of [["children", [[["a"]]]], ["children", [[null]]], ["child", [undefined]], ["child", [["a"]]], ["children", [[], []]]]) assert.throws(() => kidsOf(key, args), /Herdr refuses/);
});

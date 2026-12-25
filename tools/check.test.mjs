import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { repeats } from "./check.mjs";
import { kidsOf } from "./lib/fake-div.mjs";
import { lintWiki } from "./wiki-lint.mjs";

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

test("the wiki index says where things are, and the paths exist", () => {
  const root = mkdtempSync(join(tmpdir(), "herdrmon-wiki-"));
  const lint = (index) => { writeFileSync(join(root, "docs/wiki/index.md"), index); return lintWiki(root).errors.join("\n"); };
  const table = (path) => `# Wiki\n\n## Where things are\n\n| Looking for | Path | Notes |\n| --- | --- | --- |\n| Spec | ${path} | |\n`;
  try {
    mkdirSync(join(root, "docs/wiki"), { recursive: true });
    writeFileSync(join(root, "docs/wiki/log.md"), "# Log\n");
    writeFileSync(join(root, "docs/spec.md"), "# Spec\n");
    assert.equal(lint(table("`docs/spec.md` `.cache/pokeemerald/src/`")), "", "a computer without the clone");
    assert.match(lint(table("`docs/spec.md` `docs/gone.md`")), /"Spec" .* points to docs\/gone\.md/);
    assert.match(lint(table("`docs/`")), /docs\/spec\.md has no row/);
    assert.match(lint(table("somewhere")), /No path for "Spec"/);
    assert.match(lint("# Wiki\n"), /Missing "## Where things are"/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

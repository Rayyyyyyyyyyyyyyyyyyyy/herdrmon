// Draws a pane's header (pane.js) into plain nodes at a given width.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { kidsOf } from "./lib/fake-div.mjs";

const source = readFileSync(new URL("../mods/herdrmon/pane.js", import.meta.url), "utf8")
  .replace(/^import [\s\S]*?;\n/gm, "").replace("export default class PaneHead", "globalThis.PaneHead = class");

function div() {
  const data = { kids: [], props: {} };
  const node = new Proxy(data, { get(target, key) {
    if (key in target) return target[key];
    if (key === "when") return (ok, fn) => ok ? fn(node) : node;
    if (key === "child" || key === "children") return (...args) => { data.kids.push(...kidsOf(key, args)); return node; };
    return (...args) => { data.props[key] = args.at(-1); return node; };
  } });
  return node;
}
const flatten = (node) => !node?.kids ? [] : [node, ...node.kids.flatMap(flatten)];

test("a pane too narrow for its title and buttons keeps close first", () => {
  const ran = [], globals = {
    div, P: {}, emu: {}, props: () => ({ pane: "p" }), panes: () => [{ pane: "p", title: "zsh", cwd: "/x/herdrmon", movable: true }], shared: () => null, cast: () => [],
    run: (cmd, args) => ran.push([cmd, args.pane]), txt: (value) => div().child(value), upper: (v) => v, clip: (v) => v, pxSz: (n) => n, animOn: () => false,
    syncEvolutionWake() {}, battleScreenOn: () => false,
  };
  runInNewContext(source, globals);
  const head = new globals.PaneHead();
  head.init({ pane: "p" }, {});
  let redraws = 0;
  const cx = { notify: () => { redraws++; } };
  const draw = () => flatten(head.render(cx));
  const buttons = (nodes) => nodes.filter((n) => n.props.on_click).map((n) => n.props.id);
  const resize = (width) => draw().find((n) => n.props.on_size_change).props.on_size_change({ width }, cx);
  const wide = ["hm-split-r-p", "hm-split-d-p", "hm-zoom-p", "hm-close-p"];

  resize(300);
  assert.deepEqual(buttons(draw()), wide);
  assert.ok(draw().some((n) => n.kids.includes("zsh")));
  resize(32);
  assert.equal(redraws, 2);
  assert.deepEqual(buttons(draw()), wide.toReversed());
  assert.ok(!draw().some((n) => n.kids.includes("zsh")));
  draw().find((n) => n.props.id === "hm-close-p").props.on_click();
  assert.deepEqual(ran, [["pane.close", "p"]]);
});

#!/usr/bin/env node
// Every check that needs only Node, the same here and in CI, all at once:
//
//   node tools/check.mjs                 the working tree
//   node tools/check.mjs --base <ref>    also that the commits since <ref> updated docs/wiki/
import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import emerald from "../mods/herdrmon/editions/emerald.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
// Tests that match a role's source text break when only its insides change. Lower this when you replace some.
export const SOURCE_ASSERTS = 69;

/** Mistakes made here before, in `files`: { path: text }. */
export function repeats(files, allowed = SOURCE_ASSERTS) {
  const errors = [], places = new Set([...emerald.towns, ...emerald.locations].map(({ name }) => name));
  let asserts = 0;
  for (const [path, text] of Object.entries(files)) {
    const isTest = path.endsWith(".test.mjs"), isMod = /^mods\/herdrmon\/[^/]+\.js$/.test(path);
    text.split("\n").forEach((line, i) => {
      const at = `${path}:${i + 1}`;
      if (isTest && /["']children["']/.test(line) && !line.includes("kidsOf(")) errors.push(`${at}: a fake div() of its own; add children with kidsOf() from tools/lib/fake-div.mjs`);
      if (isTest && /assert\.(match|doesNotMatch)\((source|src|[a-z]+Source|[a-zA-Z]*Src|world|kit|code|bar|party|pane)\b/.test(line)) asserts++;
      if (isMod) for (const [, name] of line.matchAll(/"([^"]+)"/g)) if (places.has(name)) errors.push(`${at}: "${name}" belongs to mods/herdrmon/editions/emerald.js; read it from X.towns or X.locations`);
    });
  }
  if (asserts > allowed) errors.push(`tools/*.test.mjs: ${asserts} asserts on source text, ${allowed} allowed; draw the role (fieldFixture() in field-lifecycle.test.mjs) and check what it shows or does`);
  return errors;
}

async function main() {
  const base = process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : null;
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: REPO, encoding: "utf8" }).split("\n");
  const node = (...args) => ({ name: `node ${args.join(" ")}`, args });
  const scripts = files.filter((file) => /^(mods\/herdrmon|tools(\/lib|\/editions)?)\/[^/]+\.m?js$/.test(file));
  const jobs = [node("--test", ...files.filter((file) => /^tools\/[^/]+\.test\.mjs$/.test(file))), node("tools/gallery-audit.mjs"), node("tools/wiki-lint.mjs", "--diff", "--strict"),
    ...(base ? [node("tools/wiki-lint.mjs", "--diff", "--strict", "--base", base)] : []), ...scripts.map((file) => node("--check", file))];
  // check.test.mjs holds samples of the mistakes.
  const failed = repeats(Object.fromEntries(scripts.filter((file) => file !== "tools/check.test.mjs").map((file) => [file, readFileSync(join(REPO, file), "utf8")])));
  for (const file of files.filter((name) => name.endsWith(".json"))) {
    try { JSON.parse(readFileSync(join(REPO, file), "utf8")); } catch (error) { failed.push(`${file}: ${error.message}`); }
  }
  const total = jobs.length;
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
    for (let job; (job = jobs.shift());) {
      await new Promise((done) => execFile(process.execPath, job.args, { cwd: REPO, maxBuffer: 1 << 28 }, (error, stdout, stderr) => {
        if (error) failed.push(`${job.name}\n${stdout}${stderr}`);
        done();
      }));
    }
  }));
  for (const text of failed) console.error(`ERROR: ${text}`);
  if (failed.length) process.exit(1);
  console.log(`all ${total} checks passed`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

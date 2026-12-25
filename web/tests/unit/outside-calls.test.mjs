import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const PLACES = ["src", "app", "lib", "components", "supabase/functions"];

function files(dir) {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((f) => {
    const path = join(dir, f.name);
    if (f.isDirectory()) return f.name === "node_modules" ? [] : files(path);
    return /\.tsx?$/.test(f.name) ? [path] : [];
  });
}

/** The words between fetch( and its closing bracket. */
function calls(text) {
  const out = [];
  for (const m of text.matchAll(/(?<![\w.])fetch\(/g)) {
    let depth = 1, i = m.index + m[0].length;
    for (; i < text.length && depth > 0; i++) depth += text[i] === "(" ? 1 : text[i] === ")" ? -1 : 0;
    out.push({ line: text.slice(0, m.index).split("\n").length, args: text.slice(m.index + m[0].length, i - 1) });
  }
  return out;
}

// Hands every call on for the AI kit, which sets its own time limit on each question.
const HANDED_ON = "src/core/ai/port/make-provider.ts";
// Our own pages ask our own server by a path that starts with "/", and those answers are limited on the server's side.
const ours = (args) => /^\s*["'`]\//.test(args) || /^\s*[A-Z_]+_PATH\b/.test(args);

test("every call to an outside service gives up after a while", () => {
  const waitsForever = [];
  let seen = 0;
  for (const file of PLACES.flatMap(files).filter((f) => f !== HANDED_ON)) {
    for (const { line, args } of calls(readFileSync(join(ROOT, file), "utf8"))) {
      if (ours(args)) continue;
      seen++;
      if (!/\bsignal\b/.test(args)) waitsForever.push(`${file}:${line}`);
    }
  }
  assert.ok(seen > 20, `only ${seen} outside calls were found, so this test is looking in the wrong place`);
  assert.deepEqual(waitsForever, [], "add signal: AbortSignal.timeout(...)");
});

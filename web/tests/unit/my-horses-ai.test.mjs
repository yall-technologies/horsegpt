// The AI's horse lookups and actions: every one is on Admin's list, and nothing on the list is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { crossOf } from "../../src/features/my-horses/domain/cross-of.ts";
import { nothingOn } from "../../src/features/chat-ai/domain/horse-found.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const ROW = read("supabase/migrations/20261225118000_horsegpt_horse_ai_tools.sql");
const listed = /'\{(horse_timeline[^}]*)\}'/.exec(ROW)[1].split(",");

test("every horse lookup and action is on Admin's list, and nothing else is", () => {
  const lookups = [...read("src/features/chat-ai/services/horse-tools.ts").matchAll(/^\s+(\w+): tool\(/gm)].map((m) => m[1]);
  const dir = "src/features/chat-ai/config/agent-actions";
  const mine = readdirSync(new URL(`../../${dir}`, import.meta.url)).map((f) => read(`${dir}/${f}`)).filter((s) => s.includes("@features/my-horses/server"))
    .flatMap((s) => [...s.matchAll(/^\s+key: "([a-z_]+)"/gm)].map((m) => m[1]));
  assert.deepEqual([...lookups, ...mine].sort(), [...listed].sort());
});

test("inbreeding is counted from the names on file, and only with both parents", () => {
  assert.equal(crossOf(new Map([["S", "Sample Sire"]]), 4), null);
  const half = crossOf(new Map([["S", "Sample Sire"], ["D", "Sample Dam"], ["SS", "Sample Grandsire"], ["DS", "Sample Grandsire"], ["SD", "Sample A"], ["DD", "Sample B"]]), 4);
  assert.equal(half.coi, 0.125);
  assert.deepEqual(half.common.map((c) => c.name.toLowerCase()), ["sample grandsire"]);
});

test("a horse lookup with nothing to give says so, and one that didn't load never passes for empty", () => {
  const horse = { horse: "Sample Dusty Echo", nothing: "No ancestors on file." };
  assert.equal(nothingOn({ ...horse, any: true, failed: true }), null);
  assert.equal(nothingOn({ ...horse, any: false, failed: false }).found, 0);
  const failed = nothingOn({ ...horse, any: false, failed: true });
  assert.match(failed.error, /didn't load/);
  assert.equal("found" in failed, false);
});

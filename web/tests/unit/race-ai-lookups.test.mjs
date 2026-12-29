// The AI's race lookups wait for an admin: the row starts off, so nothing about them reaches the AI until it is turned on. None of them may talk odds or bets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { twoStepLoad } from "../../src/features/chat-ai/domain/tool-loader.ts";
import { scopedToolNames } from "../../src/features/chat-ai/domain/tool-scope.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const m = /\('(\w+)', '([\w-]+)', 'read', (true|false), (true|false), '\{(.*?)\}'/.exec(read("supabase/migrations/20261226156040_horsegpt_race_ai_lookups.sql"));
const row = { tool_key: m[1], app_id: m[2], risk_tier: "read", enabled: m[3] === "true", always_on: m[4] === "true", ai_tools: m[5].split(","), words: [], pages: [] };
const names = (r) => [...scopedToolNames(twoStepLoad("what races can I pick today", [r]).tools)];
const code = read("src/features/racing-fan/services/ai-tools.ts");

test("off at the start, and on for every question once an admin turns it on", () => {
  assert.equal(row.enabled, false);
  assert.deepEqual(names(row), []);
  assert.deepEqual(names({ ...row, enabled: true }), ["race_list", "race_look", "my_race_picks"]);
});

test("the row names exactly the lookups the code has", () => {
  assert.deepEqual(row.ai_tools, [...code.matchAll(/^ {4}(\w+): tool\(/gm)].map((x) => x[1]));
});

test("every lookup tells the AI never to give odds or betting advice, and none sends the program line", () => {
  assert.equal([...code.matchAll(/description: `[^`]*\$\{NEVER\}`/g)].length, row.ai_tools.length);
  assert.match(code, /Never give odds, a chance of winning or betting advice/);
  assert.doesNotMatch(code, /morning_line/);
});

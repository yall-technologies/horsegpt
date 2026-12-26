// The AI's result lookups wait for an admin: the row starts off, so nothing about them reaches the AI until it is turned on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { twoStepLoad } from "../../src/features/chat-ai/domain/tool-loader.ts";
import { scopedToolNames } from "../../src/features/chat-ai/domain/tool-scope.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const m = /\('(\w+)', '([\w-]+)', 'read', (true|false), (true|false), '\{(.*?)\}'/.exec(read("supabase/migrations/20261225120200_horsegpt_results_ai_lookups.sql"));
const row = { tool_key: m[1], app_id: m[2], risk_tier: "read", enabled: m[3] === "true", always_on: m[4] === "true", ai_tools: m[5].split(","), words: [], pages: [] };
const names = (r) => [...scopedToolNames(twoStepLoad("how is Sample Horse running lately", [r]).tools)];

test("off at the start, and on for every question once an admin turns it on", () => {
  assert.equal(row.enabled, false);
  assert.deepEqual(names(row), []);
  assert.deepEqual(names({ ...row, enabled: true }), ["result_form", "my_season", "chance_of_check"]);
});

test("the row names exactly the lookups the code has", () => {
  const made = [...read("src/features/results-standings/services/ai-tools.ts").matchAll(/^ {4}(\w+): tool\(/gm)].map((x) => x[1]);
  assert.deepEqual(row.ai_tools, made);
});

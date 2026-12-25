// Every question can use our records, results, standings, saved facts and the web. The rows below come from the change
// file, so what Admin starts with is what is tested here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { twoStepLoad } from "../../src/features/chat-ai/domain/tool-loader.ts";
import { scopedToolNames } from "../../src/features/chat-ai/domain/tool-scope.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const apps = new Map([...read("supabase/migrations/20261221034100_horsegpt_lane5_ai_specialists.sql")
  .matchAll(/\('(\w+)', '([\w-]+)', '(?:read|navigate|safe_write|high_risk_write)', (?:true|false)/g)].map((m) => [m[1], m[2]]));
const list = (s) => s.split(",").filter(Boolean);
const ROWS = [...read("supabase/migrations/20261223087000_horsegpt_ai_tools_as_settings.sql")
  .matchAll(/\('(\w+)', (true|false),\s*'\{(.*?)\}'(?:::text\[\])?,\s*'\{(.*?)\}'(?:::text\[\])?,\s*'\{(.*?)\}'/g)]
  .map((m) => ({ tool_key: m[1], app_id: apps.get(m[1]), enabled: true, risk_tier: "read", always_on: m[2] === "true", ai_tools: list(m[3]), words: list(m[4]), pages: list(m[5]) }));
const LOOKUPS = ["search_published_results", "standings", "saved_facts", "web_search", "find_past_events", "event_placings"];
const toolsFor = (q, rows = ROWS, page) => scopedToolNames(twoStepLoad(q, rows, 2, page).tools);

test("every row of the AI tool list has its settings", () => {
  assert.equal(apps.size, 13);
  assert.deepEqual(ROWS.map((r) => r.tool_key).sort(), [...apps.keys()].sort());
});

for (const q of ["How many different horses has Tessa Quillan ran", "Is Tessa Quillan in the WPRA standings?", "who sold the barrel mare", "hello"])
  test(`lookups are ready for: ${q}`, () => {
    const names = toolsFor(q);
    assert.deepEqual(LOOKUPS.filter((n) => !names.has(n)), []);
  });

test("Admin's switches decide: off means off, and every question can be turned off too", () => {
  const change = (patch) => ROWS.map((r) => (r.tool_key === "search_knowledge" ? { ...r, ...patch } : r));
  assert.equal(toolsFor("How many horses has she run", change({ enabled: false })).has("standings"), false);
  assert.equal(toolsFor("How many horses has she run", change({ always_on: false })).has("standings"), false);
  assert.equal(toolsFor("what does the rulebook say", change({ always_on: false })).has("standings"), true);
});

test("saving tools load only for the app the question or page is about", () => {
  assert.equal(toolsFor("who won the reining").has("add_expense"), false);
  assert.equal(toolsFor("add this", ROWS, "/money/new").has("add_expense"), true);
});

test("no lookup in the chat is left out of the list", () => {
  const dir = new URL("../../src/features/chat-ai/services/", import.meta.url);
  const built = readdirSync(dir).filter((f) => /^(tools-.*|shortcut-tools)\.ts$/.test(f))
    .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/^\s+(\w+): tool\(/gm)].map((m) => m[1]));
  const every = scopedToolNames(ROWS);
  assert.ok(built.length > 15);
  assert.deepEqual(built.filter((n) => !every.has(n)), []);
});

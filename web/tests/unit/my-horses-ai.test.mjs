// The AI's horse lookups and actions: every one is on Admin's list, and nothing on the list is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { crossOf } from "../../src/features/my-horses/domain/cross-of.ts";
import { nothingOn } from "../../src/features/chat-ai/domain/horse-found.ts";
import { twoStepLoad } from "../../src/features/chat-ai/domain/tool-loader.ts";
import { switchedOffNames } from "../../src/features/chat-ai/domain/tool-scope.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const ROW = read("supabase/migrations/20261225118000_horsegpt_horse_ai_tools.sql");
// Every action the AI can take, as its own file says: its key, and whether it starts off.
const ACTION_DIR = "src/features/chat-ai/config/agent-actions";
const ACTIONS = readdirSync(new URL(`../../${ACTION_DIR}`, import.meta.url)).flatMap((f) => [...read(`${ACTION_DIR}/${f}`).matchAll(/^\s+key: "([a-z_]+)".*$/gm)]
  .map(([line, key]) => ({ key, startsOff: line.includes("startsOff: true") })));
// DealPapers' row on the same list, off as well: starting a contract.
const PAPERS_ROW = /\('papers_draft', 'legal-papers', 'safe_write', (\w+), \w+, '\{([a-z_,]+)\}'/.exec(read("supabase/migrations/20261227050000_horsegpt_legal_library.sql"));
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

test("the row starts off, and while it is off it changes nothing about which tools a question gets", () => {
  assert.match(ROW, /'high_risk_write', false, false,/);
  const rows = [
    { tool_key: "log_care_or_feed", app_id: "horse-health", enabled: true, risk_tier: "safe_write", ai_tools: ["log_care"], words: ["feed"], pages: [] },
    { tool_key: "add_expense_or_split", app_id: "money", enabled: true, risk_tier: "high_risk_write", ai_tools: ["add_expense"], words: ["bill"], pages: [] },
  ];
  const mine = { tool_key: "horse_story_and_sharing", app_id: "my-horses", enabled: false, risk_tier: "high_risk_write", ai_tools: listed, words: ["horse"], pages: ["/horses"] };
  const ask = (r) => { const { apps, tools } = twoStepLoad("bill me for feed for this horse", r, 2, "/horses"); return { apps, tools }; };
  assert.deepEqual(ask([...rows, mine]), ask(rows));
  assert.ok(ask([...rows, { ...mine, enabled: true }]).apps.includes("my-horses"));
  // The AI's instructions name the actions; a switched-off one is left out, and one that another row still holds stays.
  assert.deepEqual([...switchedOffNames([...rows, mine])], listed);
  assert.equal(switchedOffNames([...rows, { ...mine, ai_tools: ["log_care"] }]).size, 0);
  assert.equal(switchedOffNames([...rows, { ...mine, enabled: true }]).size, 0);
  // An action that starts off is named only while a switched-on row holds it, so also not when the list is empty or couldn't be read.
  const starts = ACTIONS.filter((a) => a.startsOff).map((a) => a.key);
  assert.equal(PAPERS_ROW[1], "false");
  const papers = { tool_key: "papers_draft", app_id: "legal-papers", enabled: true, risk_tier: "safe_write", ai_tools: PAPERS_ROW[2].split(","), words: ["contract"], pages: [] };
  assert.deepEqual([...starts].sort(), [...listed, ...papers.ai_tools].filter((name) => ACTIONS.some((a) => a.key === name)).sort());
  assert.deepEqual([...switchedOffNames([], starts)], starts);
  assert.deepEqual([...switchedOffNames(rows, starts)], starts);
  assert.deepEqual([...switchedOffNames([...rows, { ...mine, enabled: true }], starts)], papers.ai_tools);
  assert.equal(switchedOffNames([...rows, { ...mine, enabled: true }, papers], starts).size, 0);
});

test("the instructions leave out what starts off when the router gives nothing back", () => {
  const prompt = read("src/features/chat-ai/services/system-prompt.ts");
  assert.match(prompt, /off: ReadonlySet<string> = switchedOffNames\(\[\], STARTS_OFF\)/);
  assert.match(read("src/features/chat-ai/services/chat-route.ts"), /systemPrompt\([^\n]*, routed\?\.off\)/);
  assert.match(read("src/features/chat-ai/services/center-router-run.ts"), /switchedOffNames\(registry, STARTS_OFF\)/);
});

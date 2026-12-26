// An answer cites the right page, never shows lookup code, always gets written, and copes when web search hits its limit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateText, isStepCount, jsonSchema, tool } from "ai";
import * as mocks from "ai/test";
import { citer, FIRST_SOURCE } from "../../src/features/chat-ai/domain/source-numbers.ts";
import { tidyCitations } from "../../src/features/chat-ai/domain/citations.ts";
import { askAgain, isWritten, onlyPromises, withoutLookupCode } from "../../src/core/ai/written-answer.ts";
import { RULES, prompts } from "./chat-check-rules.mjs";
import { stepTools } from "../../src/core/ai/last-steps.ts";
import { partsOf } from "../../src/core/ai/parts-of.ts";
import { askSearch } from "../../src/core/ai/ask-search.ts";
import { sumTokens } from "../../src/core/ai/sum-tokens.ts";
import { keyVerdict } from "../../src/core/ai/pool/key-check.ts";

const WRITE_NOW = { role: "user", content: RULES.writeNow };
const CODE = '<tool_call>web_search<arg_key>queries</arg_key><arg_value>["nbha helmet"]</arg_value></tool_call>';

test("numbers a model counts by itself never land on a page; copied ones do, shown from 1", () => {
  const list = [], cite = citer(list);
  assert.equal(cite("My horse", "/horses/a"), FIRST_SOURCE);
  const rule = cite("Rule book", "https://rules.example/4");
  assert.equal(cite("Rule book again", "https://rules.example/4"), rule);
  const own = tidyCitations("Helmets are required [1][2].", list);
  assert.deepEqual([own.text, own.citations], ["Helmets are required.", []]);
  const copied = tidyCitations(`Helmets are required [${rule}].`, list);
  assert.equal(copied.text, "Helmets are required [1].");
  assert.deepEqual(copied.citations.map((c) => [c.id, c.label]), [[1, "Rule book"]]);
  assert.match(prompts["chat.source_rule"], /start at \{\{first_source\}\}/);
});

test("the same source twice in a row shows once", () => {
  const list = [], cite = citer(list), a = cite("A", "/a"), b = cite("B", "/b");
  assert.equal(tidyCitations(`Red [${a}][${a}] [${a}], fast [${b}][${a}].`, list).text, "Red [1], fast [2][1].");
});

test("a member with more than 99 pages still gets the right source", () => {
  const list = [], cite = citer(list);
  for (let i = 0; i < 150; i++) cite(`Page ${i}`, `/p/${i}`);
  const r = tidyCitations(`Yes [${FIRST_SOURCE + 149}].`, list);
  assert.equal(r.citations[0].label, "Page 149");
});

test("lookup code is never shown, whole, cut short or still arriving", () => {
  assert.equal(withoutLookupCode(CODE), "");
  assert.equal(withoutLookupCode(`Yes. ${CODE}`), "Yes. ");
  assert.equal(withoutLookupCode("Yes. <tool_call>web_se"), "Yes. ");
  assert.equal(withoutLookupCode("Yes. <tool_"), "Yes. ");
  assert.equal(withoutLookupCode("Times < 17.5 are 1D"), "Times < 17.5 are 1D");
  let shown = "";
  for (let i = 1; i <= CODE.length + 4; i++) {
    const now = withoutLookupCode(`${CODE}Yes.`.slice(0, i));
    assert.ok(now.startsWith(shown) || now === shown.slice(0, now.length));
    assert.ok(!now.includes("<tool"));
    shown = now;
  }
  assert.equal(shown, "Yes.");
});

test("only next questions, or only code, is not an answer", () => {
  assert.equal(isWritten("<<follow-ups>> A? | B?"), false);
  assert.equal(isWritten(CODE), false);
  assert.equal(isWritten("Water every 3 hours. <<follow-ups>> A?"), true);
});

test("asking again keeps what the lookups found and drops the failed try", () => {
  const found = { role: "tool", content: [] };
  const out = askAgain([{ role: "user", content: "q" }], [{ role: "assistant", content: "look" }, found, { role: "assistant", content: CODE }], WRITE_NOW);
  assert.deepEqual(out.map((m) => m.role), ["user", "assistant", "tool", "user"]);
  assert.equal(out.at(-1), WRITE_NOW);
});

test("the last steps tell the model once that lookups are finished", async () => {
  const Mock = mocks.MockLanguageModelV4 ?? mocks.MockLanguageModelV3;
  const usage = { inputTokens: { total: 1 }, outputTokens: { total: 1 } };
  const notes = [];
  const model = new Mock({ doGenerate: async (o) => {
    notes.push(JSON.stringify(o.prompt).split("lookups are finished").length - 1);
    return notes.length < 4
      ? { content: [{ type: "tool-call", toolCallId: `c${notes.length}`, toolName: "look", input: "{}" }], finishReason: { unified: "tool-calls" }, usage, warnings: [] }
      : { content: [{ type: "text", text: "Written." }], finishReason: { unified: "stop" }, usage, warnings: [] };
  } });
  const look = tool({ description: "look", inputSchema: jsonSchema({ type: "object", properties: {} }), execute: async () => "found" });
  await generateText({ model, prompt: "q", tools: { look }, stopWhen: isStepCount(4), prepareStep: stepTools({ maxSteps: 4, writeNow: WRITE_NOW }), maxRetries: 0 });
  assert.deepEqual(notes, [0, 0, 1, 1]);
});

test("lookups end when their time is up, however few were made, and the note comes once", () => {
  let clock = 0;
  const step = stepTools({ maxSteps: 10, writeNow: WRITE_NOW, lookupMs: 55_000 }, () => clock);
  const at = (stepNumber, ms) => { clock = ms; return step({ stepNumber, messages: [] }); };
  assert.equal(at(0, 0), undefined);
  assert.equal(at(1, 54_000), undefined);
  assert.deepEqual(at(2, 56_000), { activeTools: [], messages: [WRITE_NOW] });
  assert.deepEqual(at(3, 60_000), { activeTools: [] });
});

test("a second pass runs only when the first left nothing to read", async () => {
  const pass = (...t) => ({ fullStream: (async function* () { yield* t; })() });
  const all = async (it) => { const out = []; for await (const x of it) out.push(x); return out; };
  assert.deepEqual(await all(partsOf(pass("a"), () => false, async () => pass("b"))), ["a"]);
  assert.deepEqual(await all(partsOf(pass("a"), () => true, async () => pass("b"))), ["a", "b"]);
  assert.deepEqual(sumTokens([{ inputTokens: 2, outputTokens: 1 }, undefined, { inputTokens: 3 }]), { inputTokens: 5, outputTokens: 1 });
});

const replies = (...list) => { const seen = []; return { seen, ask: async (_u, o) => { seen.push(o); const [status, body, headers] = list[seen.length - 1]; return new Response(body, { status, headers }); } }; };
const Q = { query: "q", max_results: 6 };

test("a busy web search is asked once more; one that stays busy is not hammered and does not rest the account", async () => {
  const again = replies([429, "slow down"], [200, '{"results":[{"url":"https://a.example"}]}']);
  assert.deepEqual(await askSearch("k", Q, 5000, again.ask), { ok: true, rows: [{ url: "https://a.example" }] });
  const long = replies([429, "weekly usage limit", { "retry-after": "3600" }]);
  const r = await askSearch("k", Q, 5000, long.ask);
  assert.equal(long.seen.length, 1);
  assert.equal(keyVerdict(new Error(r.error)), "failed");
});

test("an account without credits is named so it rests", async () => {
  const r = await askSearch("k", Q, 5000, replies([402, "x"]).ask);
  assert.equal(keyVerdict(new Error(r.error)), "no_credits");
});

test("which words only promise to look is Admin's list", () => {
  for (const said of ["I'll look this up for you.", "Let me now check that.", "I’m going to search for it."]) assert.ok(onlyPromises(said, RULES), said);
  assert.ok(!onlyPromises("Dash For Cash was by Rocket Wrangler.", RULES));
  assert.ok(!onlyPromises("I'll look this up for you.", { ...RULES, promiseWords: "hold on" }));
  assert.ok(onlyPromises("Hold on a second.", { ...RULES, promiseWords: "hold on" }));
});

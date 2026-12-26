// Thinking that runs long ends in an answer, a mistake that survives the rewrite is said, and pages on another subject are left out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { jsonSchema, isStepCount, simulateReadableStream, streamText, tool } from "ai";
import * as mocks from "ai/test";
import { thinksInTime } from "../../src/core/ai/thinks-in-time.ts";
import { reviewReply, stillSays, unprovenParents, withoutSaying, withoutWords } from "../../src/core/ai/review-reply.ts";
import { stepTools } from "../../src/core/ai/last-steps.ts";
import { relevantHits } from "../../src/core/ai/search-filter.ts";
import { rightLookup } from "../../src/core/ai/right-lookup.ts";
import { nothingYet, writtenParts } from "../../src/core/ai/written-parts.ts";
import { registryWords } from "../../src/features/chat-ai/domain/registry-words.ts";
import { pagesIn, parentsInTables } from "../../src/core/ai/pedigree-table.ts";
import { RULES } from "./chat-check-rules.mjs";

const Model = mocks[Object.keys(mocks).filter((k) => /^MockLanguageModelV\d+$/.test(k)).sort().at(-1)];
const usage = { inputTokens: { total: 1 }, outputTokens: { total: 1 } };
const end = (unified) => ({ type: "finish", finishReason: { unified, raw: unified }, usage });
const slow = (type, pieces) => [{ type: `${type}-start`, id: "1" }, ...Array.from({ length: pieces }, () => ({ type: `${type}-delta`, id: "1", delta: "so " })), { type: `${type}-end`, id: "1" }, end("stop")];
const LOOK = [{ type: "tool-call", toolCallId: "c1", toolName: "web_search", input: "{}" }, end("tool-calls")];
const PIECE_MS = 10, PIECES = 40, LATE_MS = 120;

async function ask(second) {
  const replies = [LOOK, second], clock = thinksInTime(new AbortController().signal, LATE_MS);
  const model = new Model({ doStream: async () => ({ stream: simulateReadableStream({ chunks: replies.shift(), chunkDelayInMs: PIECE_MS }) }) });
  const pass = streamText({ model, ...clock.watch, prompt: "q", stopWhen: isStepCount(5), onError: () => {}, tools: { web_search: tool({ inputSchema: jsonSchema({ type: "object" }), execute: () => "Found it" }) } });
  const seen = [];
  for await (const part of pass.fullStream) seen.push(part.type);
  clock.done();
  return { seen, said: clock.said };
}

test("a model still thinking when time runs short is stopped, and what it looked up is kept", async () => {
  const { seen, said } = await ask(slow("reasoning", PIECES));
  assert.equal(seen.at(-1), "abort");
  assert.match(JSON.stringify(said), /Found it/);
});

test("a model that is writing by then is left to finish", async () => {
  const { seen } = await ask(slow("text", PIECES));
  assert.ok(!seen.includes("abort"));
});

test("a statement still in the rewritten answer is noticed, one left out is not", () => {
  const said = "Sample High Grove is the sire of Sample Echo";
  assert.ok(stillSays("Yes.\nSample Echo is by Sample High Grove. It ran.", said));
  assert.ok(!stillSays("Sample Echo ran 17.5. Nothing names its sire, and Sample High Grove is another horse.", said));
  assert.ok(!stillSays("Feed hay.", "feed hay"));
});

test("a corrected answer never opens by talking about the check", () => {
  const answer = "Give the horse 8 to 16 gallons a day [104].";
  assert.equal(reviewReply(`===\nThe 25 gallons were my own estimates, so I'll drop them.\n\n${answer}`, answer, RULES).better, answer);
  assert.equal(reviewReply(`===\nBottom line first.\n\n${answer}`, answer, RULES).better, `Bottom line first.\n\n${answer}`);
});

test("a page that shares one everyday word with the question is left out", () => {
  const page = (url, text) => ({ title: "", url, text });
  const hits = [page("https://a.example", "Press under the jaw to feel the pulse of a horse"), page("https://b.example", "They take off for the stars")];
  assert.deepEqual(relevantHits(hits, ["How do I take my horse's pulse?"], 2).map((h) => h.url), ["https://a.example"]);
  assert.equal(relevantHits([page("https://c.example", "Laminitis is a foot disease")], ["laminitis"], 2).length, 1);
});

test("two calls for a lookup that doesn't exist end the lookups, and the answer gets written", () => {
  const next = stepTools({ maxSteps: 10, writeNow: { role: "user", content: RULES.writeNow } });
  const lost = { toolCalls: [{ invalid: true }] }, fine = { toolCalls: [{}] };
  assert.equal(next({ stepNumber: 2, messages: [], steps: [lost, fine] }), undefined);
  const ended = next({ stepNumber: 3, messages: [], steps: [lost, fine, lost] });
  assert.deepEqual([ended.activeTools, ended.messages.at(-1).content], [[], RULES.writeNow]);
});

test("a lookup asked for by a wrong name runs when only one fits, and never one that changes something", async () => {
  const shape = (properties, required) => ({ properties: Object.fromEntries(properties.map((k) => [k, {}])), required });
  const shapes = { horse_pedigree: shape(["horse_id", "name"], ["horse_id"]), search_horses: shape(["name"], ["name"]), search_app_horses: shape(["name"], ["name"]), delete_horse: shape(["horse_id"], ["horse_id"]) };
  const fix = (toolName, input) => rightLookup(["horse_pedigree", "search_horses", "search_app_horses"])({ toolCall: { toolName, input: JSON.stringify(input) }, tools: shapes, inputSchema: async ({ toolName: name }) => shapes[name] });
  assert.equal((await fix("house_pedigree", { horse_id: "1" })).toolName, "horse_pedigree");
  assert.equal((await fix("housekeeping:=", { horse_id: "1", name: "Sample" })).toolName, "horse_pedigree");
  assert.equal(await fix("find", { name: "Sample" }), null);
  assert.equal(await fix("find", { place: "Sample" }), null);
  assert.equal(await fix("horse_pedigree", {}), null);
});

test("nothing in our own listings is an answer; nothing on the web is not", async () => {
  const looked = async (toolName, output, alsoMissed) => {
    const so = nothingYet(), fullStream = (async function* () { yield { type: "start-step" }; yield { type: "tool-result", toolName, output }; if (alsoMissed) yield { type: "tool-result", toolName: "search_horses", output: [] }; yield { type: "text-delta", text: "None are listed." }; yield { type: "finish-step", finishReason: "stop" }; })();
    for await (const part of writtenParts(so, { fullStream }, async () => ({ fullStream }), () => false, [], [], ["search_member_pages"])) void part;
    return so.looked || (so.ownNone && !so.missed);
  };
  assert.deepEqual([await looked("search_member_pages", []), await looked("search_member_pages", { error: "down" }), await looked("web_search", { found: 0 }), await looked("search_member_pages", [], true)], [true, false, false, false]);
});

test("registry codes are read out in full, and a blank is called a blank", () => {
  assert.deepEqual(registryWords({ color: "b", sex: null }), { color: "bay", sex: "not recorded" });
  assert.equal(registryWords({ color: "dkb/br", sex: "mare" }).color, "dark bay/brown");
  assert.equal(registryWords({ color: "perl", sex: "mare" }).color, "perl");
});

test("an answer written twice in one reply is shown once", () => {
  const answer = "Feed hay first [104].\n\nThen turn the horse out [105].";
  assert.equal(reviewReply(`===\n${answer}\n\n${answer}`, answer, RULES).better, answer);
  assert.equal(reviewReply(`===\n${answer}`, answer, RULES).better, answer);
});

test("a parent said the other way round is found in the source too", () => {
  const page = JSON.stringify({ parents: ["Sample Echo: sire Sample High Grove, dam Sample Prissy"] });
  const unproven = (said) => unprovenParents([{ said, words: null }], page, "Who is the sire of Sample Echo?", RULES);
  for (const said of ["The sire of Sample Echo is Sample High Grove", "Sample Echo's sire is Sample High Grove", "Its sire: Sample High Grove"]) assert.deepEqual(unproven(said), [], said);
  assert.equal(unproven("The sire of Sample Echo is Sample Chant").length, 1);
});

test("a list under a heading leaves out the horse it is about; the line that says it is still found, and can be taken out", () => {
  const asked = "What foals did Sample Bay have?", said = "Sample Its Echo is a foal of Sample Bay";
  const answer = "Foals of Sample Bay:\n- Its Echo [104]\n- High Grove [104]\n\nIts Echo ran 17.5. The page lists no more.";
  assert.ok(stillSays(answer, said, asked));
  assert.equal(withoutSaying(answer, [said], asked), "Foals of Sample Bay:\n- High Grove [104]\n\nThe page lists no more.");
});

test("a horse called a sire is no claim about a parent", () => {
  const unproven = (said) => unprovenParents([{ said, words: null }], "", "Was Sample High Grove a good sire?", RULES);
  assert.deepEqual(unproven("Sample High Grove is a sire"), []);
  for (const said of ["Foals: a foal's pulse is 70 to 120 BPM", "Normal foal pulse: 70 to 120", "a foal's pulse"]) assert.deepEqual(unproven(said), [], said);
  for (const said of ["Sire: Sample Chant", "Sire: Chico", "Its sire is Chico", "Chico is the sire"]) assert.equal(unproven(said).length, 1, said);
});

test("the opening answer is never cut out from under the rest", () => {
  const answer = "The sire is Sample Chant [104].\n\nIt ran at Sample Park. The sire is Sample Chant.";
  assert.equal(withoutSaying(answer, ["The sire is Sample Chant"], "Who is the sire of Sample Echo?"), "The sire is Sample Chant [104].\n\nIt ran at Sample Park.");
});

test("NOT FOUND counts with a reason behind it", () => {
  assert.equal(reviewReply("The next place is skipped | 104 | NOT FOUND (no page says so)\nIt is 5 | NOT FOUND | no page | says so\n===\nOK", "x", RULES).lines.map((l) => l.words).join(), ",");
});

test("a scale no source gives counts as unproven; when to call the vet always stays", () => {
  const lines = [{ said: "Score 3: Moderate", words: null, notFound: true }, { said: "Call the vet now", words: null, notFound: true }, { said: "Feed 20 pounds", words: "20 pounds" }, { said: "Keep clean water in front of them", words: null, notFound: true }, { said: "Walk 10 minutes", words: null }];
  assert.deepEqual(withoutWords(lines, RULES.keepWords), ["Score 3: Moderate"]);
  assert.ok(stillSays("| 3 | Moderate |", "3: Moderate"));
});

test("a pedigree table names the sire first and the dam second, for the horse in the page's title", () => {
  const row = (a, b, c) => `| ${a} | ${b} | ${c} |`, text = [row("SAMPLE HIGH GROVE 1968 Sorrel", "SAMPLE LEO", "X"), row(" ", " ", "Y"), row("SAMPLE PRISSY 1961", "SAMPLE IKE", "Z")].join("\n");
  const output = { results: [{ title: "Sample Echo - Sample Ranch", text }] }, page = parentsInTables(pagesIn(output)).join("\n");
  const unproven = (said) => unprovenParents([{ said, words: null }], page, "Who is the sire of Sample Echo?", RULES);
  assert.deepEqual(unproven("The sire of Sample Echo is Sample High Grove"), []);
  assert.equal(unproven("The sire of Sample Echo is Sample Leo").length, 1);
  assert.deepEqual(parentsInTables([{ title: "Times", text: `${text}\n${row("SAMPLE THIRD", "1", "2")}` }]), []);
});

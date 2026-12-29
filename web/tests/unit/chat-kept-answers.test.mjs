// An answer written before its button is kept, a finished one ends there, and one cut short says so.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateText, isStepCount, jsonSchema, simulateReadableStream, streamText, tool } from "ai";
import * as mocks from "ai/test";
import { answeredBeside, besideOnly, fullest } from "../../src/core/ai/kept-answer.ts";
import { plainTags } from "../../src/features/chat-ai/domain/plain-tags.ts";
import { splitFollowUps } from "../../src/features/chat-ai/domain/answer-format.ts";
import { nothingYet, writtenParts } from "../../src/core/ai/written-parts.ts";

const Mock = mocks.MockLanguageModelV4 ?? mocks.MockLanguageModelV3;
const usage = { inputTokens: { total: 1 }, outputTokens: { total: 1 } };
const BESIDE = ["open_feature"];
const run = tool({ description: "t", inputSchema: jsonSchema({ type: "object", properties: {} }), execute: async () => "shown" });
const tools = { open_feature: run, web_search: run };
const FULL = "Feed 1.5 to 2 percent of body weight, about 17 to 22 pounds of hay a day.";
const LINE = "Tap the button below.";

async function said(steps, options = {}) {
  let n = 0;
  const model = new Mock({ doStream: async () => {
    const { text, call, why, wait } = steps[n++];
    const chunks = [{ type: "stream-start", warnings: [] }, { type: "text-start", id: "t" }, { type: "text-delta", id: "t", delta: text }, ...(wait ? [{ type: "text-delta", id: "t", delta: " more" }] : []), { type: "text-end", id: "t" },
      ...(call ? [{ type: "tool-call", toolCallId: `c${n}`, toolName: call, input: "{}" }] : []), { type: "finish", finishReason: { unified: why ?? (call ? "tool-calls" : "stop") }, usage }];
    return { stream: simulateReadableStream({ chunks, chunkDelayInMs: wait ?? null }) };
  } });
  const first = streamText({ model, prompt: "q", tools, maxRetries: 0, onError: () => {}, stopWhen: [isStepCount(5), answeredBeside(BESIDE)], ...options });
  const so = nothingYet();
  let screen = "";
  for await (const ev of writtenParts(so, first, async () => { throw new Error("no second pass expected"); }, () => false, Object.keys(tools), BESIDE)) {
    if (ev.type === "step") screen = "";
    if (ev.type === "text") screen += ev.text;
  }
  return { screen, asked: n, cut: so.cut };
}

test("a full answer written with its button stays when the next step only names the button", async () => {
  assert.deepEqual(await said([{ text: FULL, call: "open_feature" }, { text: LINE }]), { screen: FULL, asked: 2, cut: false });
});

test("an answer that already ends with its next questions is done: the AI is not asked again", async () => {
  const text = `${FULL}\n<<follow-ups>> How often? | Which hay?`;
  assert.deepEqual(await said([{ text, call: "open_feature" }, { text: LINE }]), { screen: text, asked: 1, cut: false });
});

test("a short line before the button gives way to the full answer after it", async () => {
  assert.equal((await said([{ text: LINE, call: "open_feature" }, { text: FULL }])).screen, FULL);
});

test("words before a real lookup are still thinking out loud, however long", async () => {
  assert.equal((await said([{ text: FULL, call: "web_search" }, { text: "Yes." }])).screen, "Yes.");
  assert.equal(besideOnly({ text: FULL, tools: ["open_feature", "web_search"] }, BESIDE), false);
  assert.equal(besideOnly({ text: FULL, tools: [] }, BESIDE), false);
});

test("an answer cut short is marked, by room or by time", async () => {
  assert.equal((await said([{ text: FULL, why: "length" }])).cut, true);
  const late = await said([{ text: FULL, wait: 150 }], { timeout: { totalMs: 400 } });
  assert.deepEqual([late.cut, late.screen.startsWith(FULL)], [true, true]);
});

test("time running out before a word is a failure, so the next AI account can try", async () => {
  await assert.rejects(said([{ text: "", why: "length" }]), /no second pass|timed out/);
});

test("the answer without a stream keeps the same text", async () => {
  let n = 0;
  const model = new Mock({ doGenerate: async () => (++n === 1
    ? { content: [{ type: "text", text: `${FULL}\n<<follow-ups>> A?` }, { type: "tool-call", toolCallId: "c", toolName: "open_feature", input: "{}" }], finishReason: { unified: "tool-calls" }, usage, warnings: [] }
    : { content: [{ type: "text", text: LINE }], finishReason: { unified: "stop" }, usage, warnings: [] }) });
  await generateText({ model, prompt: "q", tools, stopWhen: [isStepCount(5), answeredBeside(BESIDE)], maxRetries: 0 });
  assert.equal(n, 1);
  assert.equal(fullest(FULL, LINE), FULL);
  assert.equal(fullest("", LINE), LINE);
});

test("a model's private tags are gone, and what was not checked is said once", () => {
  assert.equal(plainTags("The search came back empty [tool]. See [help](/help) and [1]."), "The search came back empty. See [help](/help) and [1].");
  assert.equal(plainTags("Yes.\n\n<follow-ups>> A? | B?"), "Yes.\n\n<<follow-ups>> A? | B?");
  assert.equal(plainTags("Yes.\n\n<<open_feature>> reports_and_blocks"), "Yes.\n\n");
  assert.equal(plainTags("Yes.\n\nopen_feature: feature=new_profile"), "Yes.\n\n");
  assert.equal(plainTags("Yes.\n\nopen_feature(profiles)"), "Yes.\n\n");
  for (const code of ["<<open_feature:account>>", "<<open_feature: new_profile>>", "feature: account", "<<open_feature feature=\"your_data\">>"]) assert.equal(plainTags(`Yes.\n\n${code}`), "Yes.\n\n", code);
  assert.equal(plainTags("Yes.\n<<follow-ups>> A?"), "Yes.\n<<follow-ups>> A?");
  assert.equal(plainTags("By Leo (source 102), [source 103]."), "By Leo [102], [103].");
  assert.equal(plainTags("Note: feed first.\nHe said: go."), "Note: feed first.\nHe said: go.");
  assert.deepEqual(splitFollowUps("Yes.\n\n<<follow-ups>> Is it so? | Why?\n\nAnd more."), { body: "Yes.\n\nAnd more.", followUps: ["Is it so?", "Why?"] });
  assert.equal(plainTags("Yes.\n\n<<follow-ups>> A?"), "Yes.\n\n<<follow-ups>> A?");
  assert.equal(plainTags("100 to 101 [general knowledge, not checked]. Gums are wet [general knowledge, not checked].\n\n<<follow-ups>> A?"),
    "100 to 101. Gums are wet.\n\nAnything here without a source number is general knowledge, not checked.\n\n<<follow-ups>> A?");
});

test("a screen's inside name is shown as the name members see", () => {
  const screens = { video_saddle: { label: "Saddle fit photos" } };
  assert.equal(plainTags("Try `video_saddle` or video_saddle, not made_up.", screens), 'Try "Saddle fit photos" or "Saddle fit photos", not made_up.');
});

test("next questions stuck to the end of a sentence get their own line", () => {
  assert.equal(plainTags("It ran. <<follow-ups>> A? | B?"), "It ran.\n\n<<follow-ups>> A? | B?");
});

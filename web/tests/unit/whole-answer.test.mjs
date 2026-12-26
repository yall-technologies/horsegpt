// The partner API and the weekly answer test get the same checked answer as the chat screen, in one piece.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { wholeAnswer } from "../../src/core/ai/whole-answer.ts";
import { thinksInTime } from "../../src/core/ai/thinks-in-time.ts";
import { plainTags } from "../../src/features/chat-ai/domain/plain-tags.ts";
import { prompts, settings } from "./chat-check-rules.mjs";
import { SPARE_LINES } from "../../src/core/policy/spare-lines.ts";

async function* events(list) { yield* list; }

test("thinking out loud before a new step is dropped, and an answer cut short says so", async () => {
  const got = await wholeAnswer(events([
    { type: "text", text: "Let me look." }, { type: "step" }, { type: "tool", name: "web_search" }, { type: "tool-done", name: "web_search" },
    { type: "text", text: "Hay " }, { type: "text", text: "first." }, { type: "done", model: "m", modelLabel: "M", unfinished: true },
  ]));
  assert.deepEqual(got, { text: "Hay first.", model: "m", unfinished: true });
});

test("an answer sent in one piece goes through the same checks as a streamed one", () => {
  const route = readFileSync(new URL("../../src/features/chat-ai/services/chat-route.ts", import.meta.url), "utf8");
  assert.equal(route.match(/streamAnswer\(\{ \.\.\.asking/g).length, 2);
  assert.doesNotMatch(route, /[^A-Za-z]answer\(\{/);
});

test("a round stopped for time still counts what its finished steps used", () => {
  const clock = thinksInTime(new AbortController().signal, 60_000);
  clock.watch.onStepEnd({ response: { messages: [] }, usage: { inputTokens: 900, outputTokens: 40 } });
  clock.done();
  assert.deepEqual(clock.spent, [{ inputTokens: 900, outputTokens: 40 }]);
});

test("the line about general knowledge and the Help instruction come from Admin", () => {
  assert.equal(settings.chat_line_general, SPARE_LINES.chat_line_general);
  assert.match(plainTags("Gums are pink [general knowledge].", {}, "Check this yourself."), /Check this yourself\.$/);
  assert.match(prompts["chat.app_help"], /\{\{pages\}\}/);
});

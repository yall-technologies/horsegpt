// The one order every AI job follows: the account Admin picked first, one without credits is skipped, and an answer is
// never lost because the model asked for one lookup too many.
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateText, isStepCount, jsonSchema, tool } from "ai";
import * as mocks from "ai/test";
import { orderedKeys, platformPicks } from "../../src/core/ai/pool/platform-default.ts";
import { keyRests, restKey } from "../../src/core/ai/pool/key-health.ts";
import { stepTools } from "../../src/core/ai/last-steps.ts";

const NONE = { fast: "", tools: "", deep: "", vision: "" };
const env = { OLLAMA_API_KEY: "main-k", OLLAMA_API_KEY_BACKUP: "backup-k", OLLAMA_MODEL_FAST: "a", OLLAMA_MODEL_TOOLS: "b" };

test("Admin's choice of account goes first, on every model", () => {
  assert.deepEqual(orderedKeys(env, 2).map((k) => k.apiKey), ["backup-k", "main-k"]);
  assert.deepEqual(platformPicks("fast", env, NONE, 3, 2).map((p) => [p.model, p.keyIndex]), [["a", 1], ["a", 0], ["b", 1]]);
  assert.deepEqual(orderedKeys({ OLLAMA_API_KEY: "main-k" }, 2).map((k) => k.keyIndex), [0]);
});

test("an account out of credits rests for the cooldown, then comes back; other errors don't rest it", () => {
  restKey(0, new Error("Add usage credits or subscribe"), 60, 1000);
  assert.equal(keyRests(0, 2, 2000), true);
  assert.equal(keyRests(0, 2, 62_000), false);
  restKey(1, new Error("fetch failed"), 60, 1000);
  assert.equal(keyRests(1, 2, 2000), false);
});

test("when every account rests, they are all tried again", () => {
  for (const i of [0, 1]) restKey(i, new Error("quota"), 60, 100_000);
  assert.equal(keyRests(0, 2, 101_000), false);
});

test("a model that asks for one lookup too many still gets to write its answer", async () => {
  const Mock = mocks.MockLanguageModelV4 ?? mocks.MockLanguageModelV3;
  const usage = { inputTokens: { total: 1 }, outputTokens: { total: 1 } };
  const offered = [];
  const model = new Mock({
    doGenerate: async (o) => {
      const n = offered.push((o.tools ?? []).length);
      return n < 4
        ? { content: [{ type: "tool-call", toolCallId: `c${n}`, toolName: "look", input: "{}" }], finishReason: { unified: "tool-calls" }, usage, warnings: [] }
        : { content: [{ type: "text", text: "Written." }], finishReason: { unified: "stop" }, usage, warnings: [] };
    },
  });
  const look = tool({ description: "look", inputSchema: jsonSchema({ type: "object", properties: {} }), execute: async () => "found" });
  const r = await generateText({ model, prompt: "q", tools: { look }, stopWhen: isStepCount(4), prepareStep: stepTools({ maxSteps: 4, writeNow: { role: "user", content: "Write it now." } }), maxRetries: 0 });
  assert.equal(r.text, "Written.");
  assert.deepEqual(offered, [1, 1, 0, 0]);
});

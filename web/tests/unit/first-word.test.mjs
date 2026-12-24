import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { streamText } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { firstWordLimit } from "../../src/core/ai/first-word.ts";

const later = (ms) => new Promise((r) => setTimeout(r, ms));
const never = () => new AbortController().signal;

test("an AI that takes the question and never answers is given up on in time", async () => {
  const server = http.createServer(() => undefined);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const model = createOpenAICompatible({ name: "drill", baseURL: `http://127.0.0.1:${server.address().port}/v1` })("m");
  const first = firstWordLimit(80, never());
  first.wait();
  const from = Date.now(), seen = [];
  for await (const part of streamText({ model, prompt: "hi", maxRetries: 0, abortSignal: first.signal, onError() {} }).fullStream) { first.saw(part); seen.push(part.type); }
  server.closeAllConnections(); server.close();
  assert.equal(seen.at(-1), "abort");
  assert.ok(Date.now() - from < 2000);
});

test("the first piece ends the wait, and each new step gets its own", async () => {
  const first = firstWordLimit(40, never());
  first.wait(); first.saw({ type: "start-step" }); first.saw({ type: "reasoning-delta" });
  await later(80);
  assert.equal(first.signal.aborted, false);
  first.saw({ type: "finish-step" });
  await later(80);
  assert.equal(first.signal.aborted, true);
});

test("the member's Stop still stops it", () => {
  const stop = new AbortController();
  const first = firstWordLimit(1000, stop.signal);
  stop.abort();
  assert.equal(first.signal.aborted, true);
});

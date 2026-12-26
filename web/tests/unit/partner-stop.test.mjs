// Turning partners off has to end an answer that is already being written, not only refuse the next question.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cutWhenStopped } from "../../src/features/open-ag/domain/cut-when-stopped.ts";

const word = new TextEncoder().encode("word ");
function endless() {
  let timer;
  const state = { cancelled: false };
  const body = new ReadableStream({
    start(c) { timer = setInterval(() => c.enqueue(word), 5); },
    cancel() { state.cancelled = true; clearInterval(timer); },
  });
  return { body, state };
}
const drain = async (s) => { let n = 0; for await (const _ of s) n += 1; return n; };

test("a stop ends a running answer and tells the writer to quit", async () => {
  const { body, state } = endless();
  let off = false;
  setTimeout(() => { off = true; }, 40);
  assert.ok((await drain(cutWhenStopped(body, async () => off, 10))) > 0);
  assert.ok(state.cancelled);
});

test("a check that fails counts as a stop", async () => {
  const { body, state } = endless();
  await drain(cutWhenStopped(body, async () => { throw new Error("no database"); }, 10));
  assert.ok(state.cancelled);
});

test("an allowed answer passes through whole", async () => {
  const text = await new Response(cutWhenStopped(new Response("the whole answer").body, async () => false, 10)).text();
  assert.equal(text, "the whole answer");
});

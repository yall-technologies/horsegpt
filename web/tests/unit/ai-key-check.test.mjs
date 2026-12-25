// The AI key check turns a provider's refusal into one safe word (core/ai/pool/key-check.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { keyVerdict } from "../../src/core/ai/pool/key-check.ts";

test("each refusal gets its own word", () => {
  assert.equal(keyVerdict(new Error("Add usage credits or subscribe to use this model")), "no_credits");
  assert.equal(keyVerdict(new Error("Unauthorized")), "key_refused");
  assert.equal(keyVerdict(new Error("model 'x' not found")), "model_missing");
  assert.equal(keyVerdict(new DOMException("signal", "TimeoutError")), "timed_out");
});
test("anything else is failed, and the provider's own words never come through", () => {
  assert.equal(keyVerdict(new Error("boom key=abc123")), "failed");
  assert.equal(keyVerdict("odd"), "failed");
});

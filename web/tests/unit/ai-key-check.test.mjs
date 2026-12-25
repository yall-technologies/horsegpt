// The AI key check turns a provider's refusal into one safe word (core/ai/pool/key-check.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { keyVerdict } from "../../src/core/ai/pool/key-check.ts";
import { keyRests, restKey } from "../../src/core/ai/pool/key-health.ts";
import { aiCheckWords } from "../../src/features/chat-ai/domain/ai-check-words.ts";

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
test("an unpaid account is told apart from one with no credits, and rests like it", () => {
  const unpaid = new Error("your subscription payment is past due. update your payment method: https://ollama.com/settings/billing");
  assert.equal(keyVerdict(unpaid), "payment_due");
  restKey(1, unpaid, 60, 0);
  assert.equal(keyRests(1, 2, 1000), true);
  assert.equal(keyRests(1, 2, 61_000), false);
});
test("Admin reads why in plain words for every result", () => {
  for (const r of ["ok", "payment_due", "no_credits", "key_refused", "model_missing", "timed_out", "failed"]) assert.match(aiCheckWords(r), /^[A-Z].{5,190}\.$/);
  assert.match(aiCheckWords("payment_due"), /past due/);
});

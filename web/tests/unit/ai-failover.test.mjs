// Failover preserves backup keys and backup models when only one provider is in the pool,
// while still failing over across providers when another provider exists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hasOtherProvider, nextProvider, providerOf } from "../../src/core/ai/failover.ts";

function runSlots(slots) {
  const allLabels = slots.map((s) => s.label);
  const tried = [];
  let failedProvider = null;
  for (const slot of slots) {
    const kind = providerOf(slot.label);
    const otherProvider = hasOtherProvider(allLabels, failedProvider);
    if (failedProvider && nextProvider(failedProvider) && otherProvider && kind === failedProvider) continue;
    tried.push(slot.label);
    if (slot.ok) return { winner: slot.label, tried };
    failedProvider = kind;
  }
  return { winner: null, tried };
}

test("when only Ollama slots exist and slot 1 fails, backup key slot 2 is tried and succeeds", () => {
  const res = runSlots([
    { label: "ollama/qwen3:8b", ok: false },
    { label: "ollama/qwen3:8b (backup key)", ok: true },
    { label: "ollama/llama3.3:70b", ok: true },
  ]);
  assert.equal(res.winner, "ollama/qwen3:8b (backup key)");
  assert.deepEqual(res.tried, ["ollama/qwen3:8b", "ollama/qwen3:8b (backup key)"]);
});

test("when only Ollama slots exist and both keys on model 1 fail, backup model slot 3 succeeds", () => {
  const res = runSlots([
    { label: "ollama/qwen3:8b", ok: false },
    { label: "ollama/qwen3:8b (backup key)", ok: false },
    { label: "ollama/llama3.3:70b", ok: true },
  ]);
  assert.equal(res.winner, "ollama/llama3.3:70b");
  assert.deepEqual(res.tried, [
    "ollama/qwen3:8b",
    "ollama/qwen3:8b (backup key)",
    "ollama/llama3.3:70b",
  ]);
});

test("when another provider exists in the pool, failing on Ollama skips remaining Ollama slots for Gemini", () => {
  const res = runSlots([
    { label: "ollama/qwen3:8b", ok: false },
    { label: "ollama/qwen3:8b (backup key)", ok: true },
    { label: "gemini/gemini-2.5-flash", ok: true },
  ]);
  assert.equal(res.winner, "gemini/gemini-2.5-flash");
  assert.deepEqual(res.tried, ["ollama/qwen3:8b", "gemini/gemini-2.5-flash"]);
});

test("nextProvider walks the failover order and stops at the end", () => {
  assert.equal(nextProvider("ollama"), "gemini");
  assert.equal(nextProvider("gemini"), "openai");
  assert.equal(nextProvider("openai"), "anthropic");
  assert.equal(nextProvider("anthropic"), null);
});

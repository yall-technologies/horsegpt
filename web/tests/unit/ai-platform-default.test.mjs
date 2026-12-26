// The platform-default AI account (core/ai/pool/platform-default.ts): used only when the admin pool is empty.
import { test } from "node:test";
import assert from "node:assert/strict";
import { platformPicks, platformKeys } from "../../src/core/ai/pool/platform-default.ts";

const ADMIN = { fast: "m-fast", tools: "m-tools", deep: "c", vision: "d" };
const keyed = { OLLAMA_API_KEY: "main-k", OLLAMA_API_KEY_BACKUP: "backup-k" };

test("keys come main first, then backup; blanks are skipped", () => {
  assert.deepEqual(platformKeys(keyed), ["main-k", "backup-k"]);
  assert.deepEqual(platformKeys({ OLLAMA_API_KEY: "", OLLAMA_API_KEY_BACKUP: "backup-k" }), ["backup-k"]);
  assert.deepEqual(platformKeys({}), []);
});
test("no key set means no picks", () => {
  assert.deepEqual(platformPicks("tools", {}, ADMIN, 3), []);
});
test("each model is tried on the main key then the backup key, capped at maxTries", () => {
  const picks = platformPicks("fast", keyed, ADMIN, 3);
  assert.deepEqual(picks.map((p) => [p.model, p.keyIndex]), [["m-fast", 0], ["m-fast", 1], ["m-tools", 0]]);
});
test("model names come from Admin; a test machine can name its own", () => {
  const env = { OLLAMA_API_KEY: "k", OLLAMA_MODEL_FAST: "a", OLLAMA_MODEL_TOOLS: "b", OLLAMA_MODEL_DEEP: "c", OLLAMA_MODEL_VISION: "d" };
  assert.equal(platformPicks("deep", { OLLAMA_API_KEY: "k" }, ADMIN, 5)[0].model, "c");
  assert.deepEqual(platformPicks("vision", env, ADMIN, 5).map((p) => p.model), ["d", "b", "c"]);
  assert.equal(platformPicks("tools", { OLLAMA_API_KEY: "k", OLLAMA_MODEL: "legacy" }, ADMIN, 1)[0].model, "legacy");
});
test("the key is carried per pick and never invented", () => {
  const [a, b] = platformPicks("tools", keyed, ADMIN, 2);
  assert.equal(a.apiKey, "main-k");
  assert.equal(b.apiKey, "backup-k");
});

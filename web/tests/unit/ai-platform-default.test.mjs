// The platform-default AI account (core/ai/pool/platform-default.ts): used only when Admin allows cloud AI and added no cloud account.
import { test } from "node:test";
import assert from "node:assert/strict";
import { platformPicks, platformKeys } from "../../src/core/ai/pool/platform-default.ts";

const models = { fast: "m-fast", tools: "m-tools", deep: "m-deep", vision: "m-vision" };
const keyed = { OLLAMA_API_KEY: "main-k", OLLAMA_API_KEY_BACKUP: "backup-k" };

test("keys come main first, then backup; blanks are skipped", () => {
  assert.deepEqual(platformKeys(keyed), ["main-k", "backup-k"]);
  assert.deepEqual(platformKeys({ OLLAMA_API_KEY: "", OLLAMA_API_KEY_BACKUP: "backup-k" }), ["backup-k"]);
  assert.deepEqual(platformKeys({}), []);
});
test("no key set means no picks", () => {
  assert.deepEqual(platformPicks("tools", models, {}, 3), []);
});
test("each model is tried on the main key then the backup key, capped at maxTries", () => {
  const picks = platformPicks("fast", models, keyed, 3);
  assert.deepEqual(picks.map((p) => [p.model, p.keyIndex]), [["m-fast", 0], ["m-fast", 1], ["m-tools", 0]]);
});
test("model names come from the Admin settings, never from the code or the environment", () => {
  const env = { OLLAMA_API_KEY: "k", OLLAMA_MODEL: "legacy", OLLAMA_MODEL_FAST: "legacy" };
  assert.equal(platformPicks("deep", models, env, 5)[0].model, "m-deep");
  assert.deepEqual(platformPicks("vision", models, env, 5).map((p) => p.model), ["m-vision", "m-tools", "m-deep"]);
  assert.deepEqual(platformPicks("fast", { fast: "", tools: "", deep: "", vision: "" }, env, 5), [], "a name Admin cleared is never guessed");
});
test("the key is carried per pick and never invented", () => {
  const [a, b] = platformPicks("tools", models, keyed, 2);
  assert.equal(a.apiKey, "main-k");
  assert.equal(b.apiKey, "backup-k");
});

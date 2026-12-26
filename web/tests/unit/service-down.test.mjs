import test from "node:test";
import assert from "node:assert/strict";
import { serviceDown } from "../../src/core/ai/service-down.ts";

test("account and service trouble is told apart from a paper the AI can't read", () => {
  for (const statusCode of [401, 402, 403, 429, 500, 503]) assert.equal(serviceDown({ statusCode }), true, String(statusCode));
  for (const e of [{ statusCode: 400 }, { statusCode: 415 }, { statusCode: 422 }, new Error("timed out"), null, undefined, "x"]) assert.equal(serviceDown(e), false);
});

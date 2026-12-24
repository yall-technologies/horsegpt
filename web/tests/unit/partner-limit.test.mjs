// What a partner gets back from /api/v1/chat when a key is wrong or over a limit (SAAS-184).
import { test } from "node:test";
import assert from "node:assert/strict";
import { apiKeyOf, refusalFor } from "../../src/features/open-ag/domain/partner-limit.ts";

test("a limit answers 429 with the seconds to wait", () => {
  for (const outcome of ["minute", "day"]) {
    const refusal = refusalFor({ outcome, retry_after: 42 });
    assert.equal(refusal.status, 429);
    assert.equal(refusal.headers["Retry-After"], "42");
  }
});

test("a wrong key is 401, and anything unknown or not set up lets nobody in", () => {
  assert.equal(refusalFor({ outcome: "missing" }).status, 401);
  assert.equal(refusalFor({ outcome: "invalid" }).status, 401);
  for (const outcome of ["off", "unset", "error", undefined]) assert.equal(refusalFor({ outcome }).status, 503);
  assert.deepEqual(refusalFor({ outcome: "invalid", retry_after: null }).headers, {});
});

test("the key is read from either header", () => {
  assert.equal(apiKeyOf(new Headers({ authorization: "Bearer  abc " })), "abc");
  assert.equal(apiKeyOf(new Headers({ "x-api-key": " abc" })), "abc");
  assert.equal(apiKeyOf(new Headers()), "");
});

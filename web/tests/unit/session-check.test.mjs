import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { ServiceDownError, checkedClaims, isDown } from "../../src/core/supabase/session-check.ts";
import { patientFetch } from "../../src/core/supabase/patient-fetch.ts";

const says = (data, error = null) => async () => ({ data, error });

test("signed in, signed out and couldn't check are three different answers", async () => {
  assert.equal((await checkedClaims(says({ claims: { sub: "a" } }))).sub, "a");
  assert.equal(await checkedClaims(says(null)), null);
  assert.equal(await checkedClaims(says(null, { name: "AuthInvalidJwtError", status: 400 })), null);
  await assert.rejects(checkedClaims(says(null, { name: "AuthRetryableFetchError", status: 0 })), ServiceDownError);
  await assert.rejects(checkedClaims(says(null, { name: "AuthApiError", status: 500 })), ServiceDownError);
});

test("a sign-in service that never answers is down, not signed out", async () => {
  await assert.rejects(checkedClaims(() => new Promise(() => undefined), 20), ServiceDownError);
});

test("no answer and a server fault are down; a refusal isn't", () => {
  assert.deepEqual([0, 500, 503, 200, 401, 406, undefined].map(isDown), [true, true, true, false, false, false, false]);
});

test("a caller's own stop still works", async () => {
  const s = http.createServer(() => undefined);
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  await assert.rejects(patientFetch(`http://127.0.0.1:${s.address().port}/`, { signal: AbortSignal.timeout(20) }), { name: "TimeoutError" });
  s.closeAllConnections(); s.close();
});

// An error's saved words never say who, and the same error always gets the same code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { errorNote, errorTitle } from "../../src/core/observability/error-print.ts";

test("names in quotes, emails, addresses, numbers and ids are taken out", () => {
  const t = errorTitle(new Error('Key (email)=(rider@example.test) for "Sample Rider" at https://example.test/join/abc?x=1 id 11111111-1111-4111-8111-111111111111 phone 555-010-0000'));
  for (const bad of ["rider", "Sample", "example.test", "1111", "555", "abc"]) assert.ok(!t.includes(bad), `${bad} in ${t}`);
});

test("the same error on two horses is one code; another part of the app or error is a different one", async () => {
  const a = await errorNote(new TypeError("horse 12 not loaded"), "/horses/12");
  const b = await errorNote(new TypeError("horse 9345 not loaded"), "/horses/9345?tab=files");
  assert.deepEqual(a, b);
  assert.match(a.print, /^[0-9a-f]{16}$/);
  assert.notEqual((await errorNote(new TypeError("horse 12 not loaded"), "/barn")).print, a.print);
  assert.notEqual((await errorNote(new RangeError("horse 12 not loaded"), "/horses/12")).print, a.print);
});

test("something thrown that isn't an error still gets words", () => {
  for (const x of [null, undefined, 7, {}, new Error("")]) assert.match(errorTitle(x), /no message$/);
  assert.equal(errorTitle("plain words"), "Error: plain words");
});

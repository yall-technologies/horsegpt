import test from "node:test";
import assert from "node:assert/strict";
import { logLine } from "../../src/core/observability/log-line.ts";
import { scrubLog } from "../../src/core/observability/scrub-log.ts";
import { isRequestId } from "../../src/core/observability/request-id.ts";

const ID = "3e0b2225-0906-4a10-8123-456789012345";

test("a log line is one JSON object with the request's number", () => {
  const line = logLine("error", ID, ["billing.portal", new Error("no\nluck"), { a: 1 }], new Date(0));
  assert.equal(line.includes("\n"), false);
  const o = JSON.parse(line);
  assert.deepEqual([o.at, o.level, o.request_id], ["1970-01-01T00:00:00.000Z", "error", ID]);
  assert.match(o.message, /^billing\.portal Error: no\nluck[\s\S]*\{"a":1\}$/);
});

test("emails, phones, keys, tokens and private links never reach a log", () => {
  const seen = scrubLog('jane.d+x@ex.co 801-555-0100 (801) 555-0100 +18015550100 sk_test_abcdefghijklmnop eyJhb.eyJz.sig Bearer abc.def /join/@rider /claim/s3cret?code=99 ?email=a%40b.co {"phone":"8015550100"}');
  for (const leak of ["jane", "555", "abcdefgh", "eyJ", "abc.def", "rider", "s3cret", "99", "a%40b"]) assert.equal(seen.includes(leak), false, `${leak} in ${seen}`);
});

test("ids, dates and counts stay readable", () => {
  for (const s of [ID, "2026-12-24T20:47:52.480Z", "took 1234567 ms", "status 500", "20261224191000"]) assert.equal(scrubLog(s), s);
});

test("only a real number counts as one", () => {
  assert.equal(isRequestId(ID), true);
  for (const s of [null, "", "x", `${ID}\n`, ID.toUpperCase()]) assert.equal(isRequestId(s), false);
});

test("something that can't be turned into JSON still logs", () => {
  const loop = {}; loop.me = loop;
  assert.equal(JSON.parse(logLine("warn", null, [loop, undefined])).request_id, null);
});

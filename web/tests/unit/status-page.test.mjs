// The status page's one line: our own checks come first, and not being able to read notices is never "all good".
import { test } from "node:test";
import assert from "node:assert/strict";
import { headline } from "../../src/features/trust-safety/domain/status-words.ts";

const ok = [{ name: "Records", ok: true }, { name: "Sign-in", ok: true }];
const notice = (fixed_at) => ({ id: "1", title: "Slow chat", parts: ["AI chat"], started_at: "2026-12-01T00:00:00Z", fixed_at, updates: [] });

test("all good only when every check answers and nothing is open", () => {
  assert.deepEqual(headline(ok, [notice("2026-12-02T00:00:00Z")]), { ok: true, words: "Everything we check is working" });
  assert.equal(headline(ok, [notice(null)]).words, "We're working on 1 problem");
  assert.equal(headline(ok, [notice(null), notice(null)]).words, "We're working on 2 problems");
});

test("a check that fails shows by name even with nothing posted, and unreadable notices are not all good", () => {
  assert.deepEqual(headline([ok[0], { name: "Sign-in", ok: false }], []), { ok: false, words: "Not working right now: Sign-in" });
  assert.equal(headline(ok, null).ok, false);
});

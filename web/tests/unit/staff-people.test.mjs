// Staff money parsing, refund math, and the words for looking at an account.
//   node --test tests/unit/staff-people.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { parseDollars, parseRefundLimit, refundRefusal, refundState, refundWords } from "../../src/features/admin-support/domain/staff-people.ts";
import { appId, isUuid, lookState, plain, timeLeft } from "../../src/features/admin-support/domain/member-look-words.ts";

test("typed dollars become cents", () => {
  assert.equal(parseDollars("25"), 2500);
  assert.equal(parseDollars(" $1,250.5 "), 125050);
  assert.equal(parseDollars("0.07"), 7);
  for (const bad of ["", "-3", "2.345", "ten", "1,5", "1e3"]) assert.equal(parseDollars(bad), null, bad);
});

test("an empty refund limit means the usual one, and there is a ceiling", () => {
  assert.deepEqual(parseRefundLimit("  "), { cents: null });
  assert.deepEqual(parseRefundLimit("40"), { cents: 4000 });
  assert.ok("error" in parseRefundLimit("abc"));
  assert.ok("error" in parseRefundLimit("1000001"));
});

test("refund limits read in words", () => {
  assert.equal(refundWords("owner", null, 0), "Any amount");
  assert.equal(refundWords("helper", 5000, 0), "Up to $50.00");
  assert.equal(refundWords("helper", null, 1000), "Up to $10.00 (the usual helper limit)");
  assert.equal(refundWords("helper", null, null), "The usual helper limit");
});

test("what is left on a bill counts asked, pending and done refunds only", () => {
  const row = (status, amount_cents, extra = {}) => ({ invoice_id: "a", kind: "refund", status, amount_cents, ...extra });
  const rows = [row("requested", 100), row("succeeded", 200), row("pending", 50), row("failed", 900), row("requested", 400, { invoice_id: "b" }), row("lost", 300, { kind: "chargeback" })];
  assert.deepEqual(refundState("a", 1000, rows), { left: 650, asked: 100, sent: 250 });
  assert.equal(refundState("a", 100, rows).left, 0);
});

test("refund refusals show dollars, never cents or codes", () => {
  assert.equal(refundRefusal("HG_OVER_LIMIT: your refund limit is 2500 cents; ask the Owner"), "Your refund limit is $25.00. Ask the Owner.");
  assert.equal(refundRefusal("HG_BAD_AMOUNT: between 1 and 999 cents"), "Type an amount up to $9.99.");
  assert.equal(refundRefusal("HG_BAD_AMOUNT: between 1 and 0 cents"), "There is nothing left to refund on this bill.");
  assert.match(refundRefusal("HG_NOT_REFUNDABLE: only a paid invoice can be refunded"), /paid bill/);
  assert.equal(refundRefusal("something else"), null);
});

test("time left and past looks read in words", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");
  assert.equal(timeLeft("2026-01-01T12:12:30Z", now), "About 12 minutes left");
  assert.equal(timeLeft("2026-01-01T12:01:05Z", now), "About 1 minute left");
  assert.equal(timeLeft("2026-01-01T12:00:20Z", now), "Less than a minute left");
  assert.equal(timeLeft("2026-01-01T11:00:00Z", now), "No time left");
  assert.equal(lookState({ ended_at: "2026-01-01T11:00:00Z", expires_at: "2026-01-01T13:00:00Z" }, now), "ended");
  assert.equal(lookState({ ended_at: null, expires_at: "2026-01-01T11:00:00Z" }, now), "ran out");
  assert.equal(lookState({ ended_at: null, expires_at: "2026-01-01T13:00:00Z" }, now), "open");
});

test("stored words and ids are cleaned up", () => {
  assert.equal(plain("needs_review"), "Needs review");
  assert.equal(plain(null), "Not known");
  assert.equal(appId("app_horse_health"), "horse-health");
  assert.equal(isUuid("00000000-0000-4000-8000-000000000000"), true);
  assert.equal(isUuid("12"), false);
});

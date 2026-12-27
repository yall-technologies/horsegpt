import test from "node:test";
import assert from "node:assert/strict";
import { isRepeat, noticeFailed, sendAgain } from "../../src/features/plans-billing/domain/notice-result.ts";
import { giftFromSession } from "../../src/features/plans-billing/domain/gift-from-session.ts";
import { patiently } from "../../src/features/plans-billing/domain/patiently.ts";

const NOW = Date.UTC(2026, 11, 24, 12);
const ago = (seconds) => NOW / 1000 - seconds;
const GIFT = "11111111-1111-4111-8111-000000000001";

test("a real fault is sent again however old the notice is", () => {
  assert.equal(noticeFailed("error: deadlock detected"), true);
  assert.equal(sendAgain("error: deadlock detected", ago(86_400), NOW), true);
  assert.equal(sendAgain("invoice_paid", ago(1), NOW), false);
  assert.equal(sendAgain(null, ago(1), NOW), false);
});
test("a customer we don't know is tried again for an hour only", () => {
  assert.equal(sendAgain("error: HG_UNKNOWN_CUSTOMER: x", ago(60), NOW), true);
  assert.equal(sendAgain("error: HG_UNKNOWN_CUSTOMER: x", ago(3_601), NOW), false);
});
test("only a finished notice is a repeat", () => {
  assert.deepEqual(["processed", "received", "failed", "dead", undefined].map(isRepeat), [true, false, false, false, false]);
});
test("a gift is read from a paid checkout only", () => {
  const session = { id: "cs_test_1", payment_status: "paid", amount_total: 2500, metadata: { donation_id: GIFT } };
  assert.deepEqual(giftFromSession(session), { gift: GIFT, session: "cs_test_1", cents: 2500 });
  assert.equal(giftFromSession({ ...session, payment_status: "unpaid" }), "unpaid");
  assert.equal(giftFromSession({ ...session, metadata: { donation_id: "x" } }), null);
  assert.equal(giftFromSession({ ...session, metadata: null }), null);
});
test("a call that is safe to repeat is asked again; one that could charge twice is not", async () => {
  let asked = 0;
  const flaky = async () => { asked++; if (asked === 1) throw new Error("timeout"); return new Response("ok"); };
  assert.equal((await patiently(true, flaky, 2, 0)).status, 200);
  assert.equal(asked, 2);
  asked = 0;
  await assert.rejects(patiently(false, flaky, 2, 0), /timeout/);
  assert.equal(asked, 1);
  let dead = 0;
  await assert.rejects(patiently(true, async () => { dead++; throw new Error("down"); }, 2, 0), /down/);
  assert.equal(dead, 2);
});

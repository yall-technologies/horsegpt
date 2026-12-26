import test from "node:test";
import assert from "node:assert/strict";
import { refundOnce } from "../../src/features/plans-billing/domain/refund-once.ts";
import { refundSaid, refundTrouble } from "../../src/features/plans-billing/domain/refund-answer.ts";
import { StripeError } from "../../src/features/plans-billing/domain/stripe-error.ts";

/** Stripe for one payment: it keeps refunds, refuses more than was paid, and forgets repeat keys when a day has passed. */
function payment(paid) {
  const refunds = [], keys = new Map(), calls = [];
  const ask = async (method, path, params, key) => {
    calls.push(method);
    assert.equal(path, "/refunds");
    if (method === "GET") {
      if (ask.lookFails) throw ask.lookFails;
      const from = refunds.findIndex((r) => r.id === params.starting_after) + 1;
      return { data: refunds.slice(from, from + params.limit), has_more: from + params.limit < refunds.length };
    }
    if (keys.has(key)) return keys.get(key);
    const back = refunds.reduce((sum, r) => sum + r.amount, 0);
    if (back >= paid) throw new StripeError("Charge has already been refunded.", 400, "charge_already_refunded");
    if (back + params.amount > paid) throw new StripeError("More than is left.", 400);
    const made = { id: `re_${refunds.length + 1}`, status: "succeeded", amount: params.amount, metadata: params.metadata };
    refunds.push(made);
    keys.set(key, made);
    if (ask.dropAnswer) { ask.dropAnswer = false; throw new Error("timeout"); }
    return made;
  };
  return { ask, refunds, calls, dayLater: () => keys.clear() };
}
const job = (amount_cents, refund_id = "job-1") => ({ refund_id, charge: null, payment_intent: "pi_1", amount_cents });

for (const [what, amount] of [["part of a plan", 500], ["all of a payment", 2000]]) {
  test(`${what}: Stripe paid, the answer got lost, and checking again a day later finds that refund instead of sending another`, async () => {
    const p = payment(2000);
    p.ask.dropAnswer = true;
    await assert.rejects(refundOnce(p.ask, job(amount)), /timeout/);
    p.dayLater();
    assert.deepEqual(refundSaid(await refundOnce(p.ask, job(amount))), { status: "succeeded", ref: "re_1" });
    assert.equal(p.refunds.length, 1, "money left once");
  });
}
test("a refund that never reached Stripe is sent when checked again", async () => {
  const p = payment(2000);
  p.refunds.push({ id: "re_0", status: "succeeded", amount: 300, metadata: { refund_request_id: "another" } }, { id: "re_00", status: "succeeded", amount: 100, metadata: null });
  assert.equal((await refundOnce(p.ask, job(500))).amount, 500);
  assert.deepEqual(p.calls, ["GET", "POST"]);
});
test("a refund past the first page is found too", async () => {
  const p = payment(100_000);
  for (let i = 0; i < 150; i++) p.refunds.push({ id: `re_x${i}`, status: "succeeded", amount: 1, metadata: { refund_request_id: `old-${i}` } });
  assert.equal((await refundOnce(p.ask, job(1, "old-140"))).id, "re_x140");
  assert.deepEqual(p.calls, ["GET", "GET"]);
});
test("when we can't look, nothing is sent and the refund stays open, even on a clear no", async () => {
  for (const trouble of [new Error("timeout"), new StripeError("This key may not list refunds.", 403)]) {
    const p = payment(2000);
    p.ask.lookFails = trouble;
    const e = await refundOnce(p.ask, job(500)).catch((x) => x);
    assert.equal(refundTrouble(e), "unknown");
    assert.deepEqual([p.calls, p.refunds.length], [["GET"], 0]);
  }
});

// The payment interface: the same rules for today's Stripe provider and a pretend second card company.   node --test tests/unit/payment-provider.test.mjs
import "./harness/app-modules.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { pretendCards, stripe } from "./fixtures/card-companies.mjs";
import { answers } from "./harness/app-modules.mjs";
globalThis.app = { service: answers({ data: [["stripe_answer_seconds", 5], ["stripe_tries", 1], ["stripe_retry_pause_ms", 0]].map(([key, value]) => ({ key, value })), error: null }), server: null, userId: null };
console.error = () => {};
const { PaymentError } = await import("../../src/features/plans-billing/domain/payment-provider.ts");
const { refundTrouble } = await import("../../src/features/plans-billing/domain/refund-answer.ts");
const { stripePayments } = await import("../../src/features/plans-billing/services/stripe-payments.ts");
const { payments } = await import("../../src/features/plans-billing/services/payments.ts");

const ORDER = { mode: "payment", line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: 1500, product_data: { name: "Lesson" } } }], metadata: { event_id: "e1" } };
const JOB = { refund_id: "r1", charge: null, payment_intent: "pi_9", amount_cents: 500 };

for (const [name, start] of [["Stripe", () => ({ ...stripe(), provider: stripePayments })], ["a pretend second company", () => pretendCards(PaymentError)]]) {
  test(`${name}: a payment page opens once for each key, and can be asked about`, async () => {
    const s = start(), p = s.provider;
    assert.deepEqual([p.ready(), p.quickReady()], [true, true]);
    const first = await p.openCheckout(ORDER, "once-1");
    assert.match(first.url, /^https:/);
    assert.equal((await p.openCheckout(ORDER, "once-1")).id, first.id);
    assert.equal(s.pages(), 1, "tapping twice is one payment page");
    assert.equal((await p.getCheckout(first.id, ["payment_intent"])).payment_status, "unpaid");
    await assert.rejects(p.getCheckout("cs_test_none"), (e) => e instanceof PaymentError && e.status === 404);
  });

  test(`${name}: a ticket or gift answers null, never an error, when the company is down`, async () => {
    const s = start(), p = s.provider;
    const page = await p.openQuickCheckout({ mode: "payment" });
    assert.match(page.url, /^https:/);
    assert.equal((await p.getQuickCheckout(page.id)).payment_status, "unpaid");
    assert.equal(await p.getQuickCheckout("cs_test_none"), null);
    s.goDown();
    assert.equal(await p.openQuickCheckout({ mode: "payment" }), null);
    assert.equal(await p.getQuickCheckout(page.id), null);
  });

  test(`${name}: one refund, never twice, even after the company forgot the key`, async () => {
    const s = start(), p = s.provider;
    const made = await p.refund(JOB);
    s.forgetKeys();
    assert.equal((await p.refund(JOB)).id, made.id);
    assert.equal(s.refunds(), 1);
    const no = await p.refund({ ...JOB, refund_id: "r2", payment_intent: "pi_empty" }).catch(refundTrouble);
    assert.deepEqual(no, { status: "failed", ref: null }, "a clear no is told apart");
    s.goDown();
    assert.equal(await p.refund({ ...JOB, refund_id: "r3" }).catch(refundTrouble), "unknown", "no answer is never called failed");
  });

  test(`${name}: members, subscriptions and card holds`, async () => {
    const { provider: p } = start();
    const who = { email: "pat@example.com", metadata: { account_id: "a1" } };
    const made = await p.addCustomer(who, "hg-customer-a1");
    assert.equal((await p.addCustomer(who, "hg-customer-a1")).id, made.id);
    assert.ok((await p.openAccountPage(made.id, "https://horsegpt.com/plans")).url.endsWith(made.id));
    assert.equal((await p.getSubscription("sub_1")).status, "active");
    await p.endSubscription("sub_1");
    await p.endSubscription("sub_1"); // already gone counts as ended
    await assert.rejects(p.getSubscription("sub_1"));
    assert.equal(await p.releaseHold("pi_1"), true);
    assert.equal(await p.releaseHold("pi_1"), true, "already let go");
    assert.equal((await p.getPrice("price_1")).livemode, false);
    assert.equal((await p.noticeDoors(100)).length, 1);
  });
}

test("Stripe is asked exactly what it was asked before", async () => {
  const s = stripe(), p = stripePayments;
  process.env.STRIPE_PORTAL_CONFIG_ID = "bpc_1";
  await p.openCheckout(ORDER, "k1");
  await p.getCheckout("cs_test_1", ["subscription"]);
  await p.openQuickCheckout({ mode: "payment", "metadata[event_id]": "e1" });
  await p.openAccountPage("cus_1", "https://horsegpt.com/plans");
  await p.releaseHold("pi_1");
  delete process.env.STRIPE_PORTAL_CONFIG_ID;
  assert.deepEqual(s.asked.map((a) => [a.what, a.key]), [
    ["POST /checkout/sessions", "k1"], ["GET /checkout/sessions/cs_test_1", undefined], ["POST /checkout/sessions", undefined],
    ["POST /billing_portal/sessions", undefined], ["POST /payment_intents/pi_1/cancel", "hg-hold-release-pi_1"],
  ]);
  assert.equal(s.asked[0].sent["line_items[0][price_data][unit_amount]"], "1500");
  assert.equal(s.asked[1].query["expand[0]"], "subscription");
  assert.deepEqual(s.asked[3].sent, { customer: "cus_1", return_url: "https://horsegpt.com/plans", configuration: "bpc_1" });
});

test("test mode only: any other key means payments are off, and nothing is asked", async () => {
  const s = stripe();
  for (const [key, mode, plans, quick] of [["sk_live_x", "test", false, false], ["sk_test_x", "live", false, true], ["rk_test_x", "test", true, false], ["", "test", false, false]]) {
    Object.assign(process.env, { STRIPE_SECRET_KEY: key, STRIPE_MODE: mode });
    assert.deepEqual([stripePayments.ready(), stripePayments.quickReady()], [plans, quick], `${key} ${mode}`);
    if (!plans) await assert.rejects(stripePayments.openCheckout(ORDER), (e) => e.status === 503);
    if (!quick) assert.equal(await stripePayments.openQuickCheckout({}), null);
  }
  assert.deepEqual(s.asked, []);
});

test("the setting picks the card company, and a wrong name stops payments", () => {
  assert.equal(payments().name, "stripe");
  process.env.PAYMENT_PROVIDER = "elsewhere";
  try { assert.throws(payments, /elsewhere/); } finally { delete process.env.PAYMENT_PROVIDER; }
});

test("only Stripe's own side talks to Stripe", () => {
  const found = (pattern) => {
    try {
      return execFileSync("git", ["grep", "--untracked", "-lE", pattern, "--", "app", "components", "lib", "src"], { cwd: new URL("../../", import.meta.url), encoding: "utf8" }).trim().split("\n");
    } catch { return []; }
  };
  const at = (f) => `src/features/plans-billing/services/${f}.ts`;
  assert.deepEqual(found("api\\.stripe\\.com"), [at("gift-stripe-call"), at("stripe-request")]);
  assert.deepEqual(found("from \"\\./gift-stripe-call\""), [at("stripe-payments")]);
  // Its provider, its two notice doors, and the two readers those doors use.
  assert.deepEqual(found("/stripe-request\""), ["handle-learn-event", "invoice-extras", "stripe-connect-webhook-route", "stripe-payments", "stripe-webhook-route"].map(at));
});

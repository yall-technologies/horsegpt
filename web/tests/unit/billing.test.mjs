// Unit tests for the Stripe billing helpers (no network, no keys).  node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkoutSessionParams, dbErrorToResponse, formEncode, keyAllowed, parseCheckoutBody, safeOrigin, signForTest,
  verifyStripeSignature, HANDLED_EVENTS,
} from "../../src/features/plans-billing/domain/billing-rules.ts";

const SECRET = "whsec_unit_test_only";
const HASH = "a".repeat(64);
const ctx = (over = {}) => ({
  intent_id: "11111111-1111-4111-8111-111111111111", account_id: "22222222-2222-4222-8222-222222222222",
  email: "rider@example.com", plan_slug: "plus", plan_name: "Plus", billing_interval: "month",
  stripe_price_id: "price_1Un77v2MeX640A0igsjP4Fai", seats: 1, trial_days: 0, stripe_customer_id: null,
  allow_promo_codes: true, ...over,
});

test("form encoding matches Stripe's bracket style", () => {
  const s = formEncode({ a: 1, line_items: [{ price: "price_x", quantity: 2 }], meta: { k: "v w" }, skip: undefined });
  assert.equal(decodeURIComponent(s), "a=1&line_items[0][price]=price_x&line_items[0][quantity]=2&meta[k]=v w");
});

test("a correctly signed body passes", () => {
  const body = JSON.stringify({ id: "evt_123456", type: "invoice.paid" });
  const r = verifyStripeSignature(body, signForTest(body, SECRET, 1000), SECRET, 1010);
  assert.deepEqual(r, { ok: true, timestamp: 1000 });
});

test("tampered body, wrong secret, old timestamp and missing header are refused", () => {
  const body = '{"id":"evt_123456"}';
  const h = signForTest(body, SECRET, 1000);
  assert.equal(verifyStripeSignature(body + " ", h, SECRET, 1000).ok, false);
  assert.equal(verifyStripeSignature(body, h, "whsec_other", 1000).ok, false);
  assert.equal(verifyStripeSignature(body, h, SECRET, 1000 + 301).ok, false);
  assert.equal(verifyStripeSignature(body, null, SECRET, 1000).ok, false);
  assert.equal(verifyStripeSignature(body, "t=1000", SECRET, 1000).ok, false);
});

test("a header with several v1 signatures passes if one matches (secret rotation)", () => {
  const body = "{}";
  const good = signForTest(body, SECRET, 50).split(",")[1];
  assert.equal(verifyStripeSignature(body, `t=50,v1=deadbeef,${good}`, SECRET, 50).ok, true);
});

test("only test keys in test mode are allowed", () => {
  assert.equal(keyAllowed("sk_test_abc", "test"), true);
  assert.equal(keyAllowed("rk_test_abc", "test"), true);
  assert.equal(keyAllowed("sk_live_abc", "test"), false);
  assert.equal(keyAllowed("sk_test_abc", "live"), false);
  assert.equal(keyAllowed("sk_test_abc", undefined), false);
  assert.equal(keyAllowed(undefined, "test"), false);
});

test("checkout for a single-person plan: 1 seat, intent ids on session and subscription, no trial", () => {
  const p = checkoutSessionParams(ctx(), "cus_ABCDEF", "https://horsegpt-web.vercel.app");
  assert.equal(p.mode, "subscription");
  assert.equal(p.client_reference_id, ctx().intent_id);
  assert.deepEqual(p.line_items, [{ price: "price_1Un77v2MeX640A0igsjP4Fai", quantity: 1 }]);
  assert.equal(p.subscription_data.metadata.intent_id, ctx().intent_id);
  assert.equal(p.subscription_data.metadata.plan_slug, "plus");
  assert.equal(p.subscription_data.trial_period_days, undefined);
  assert.equal(p.allow_promotion_codes, true);
  assert.equal(p.success_url, "https://horsegpt-web.vercel.app/plans?checkout=done&session={CHECKOUT_SESSION_ID}");
});

test("a member who asks for seats on a single plan still gets 1", () => {
  assert.equal(checkoutSessionParams(ctx({ seats: 9 }), "cus_ABCDEF", "https://x.test").line_items[0].quantity, 1);
});

test("Business: quantity = seats, adjustable 1-500, yearly price used", () => {
  const p = checkoutSessionParams(
    ctx({ plan_slug: "business", seats: 3, billing_interval: "year", stripe_price_id: "price_1Un78A2MeX640A0i0bOFdAQI" }),
    "cus_ABCDEF", "https://x.test",
  );
  assert.deepEqual(p.line_items[0], {
    price: "price_1Un78A2MeX640A0i0bOFdAQI", quantity: 3, adjustable_quantity: { enabled: true, minimum: 1, maximum: 500 },
  });
});

test("a 7-day trial is passed to Stripe and cancels if no card", () => {
  const p = checkoutSessionParams(ctx({ trial_days: 7 }), "cus_ABCDEF", "https://x.test");
  assert.equal(p.subscription_data.trial_period_days, 7);
  assert.equal(p.subscription_data.trial_settings.end_behavior.missing_payment_method, "cancel");
  assert.equal(p.payment_method_collection, "always");
});

test("a plan without a price cannot start checkout", () => {
  assert.throws(() => checkoutSessionParams(ctx({ stripe_price_id: null }), "cus_ABCDEF", "https://x.test"), /HG_PLAN_NOT_READY/);
});

test("checkout body: every paid tier, both intervals; Free and bad input refused", () => {
  for (const plan of ["starter", "plus", "pro", "max", "business"]) {
    for (const interval of ["month", "year"]) {
      const r = parseCheckoutBody({ plan, interval, seats: 2, consent: true, termsVersion: "v1", consentHash: HASH });
      assert.equal(r.ok, true, `${plan}/${interval}`);
      assert.equal(r.seats, plan === "business" ? 2 : 1);
    }
  }
  assert.equal(parseCheckoutBody({ plan: "free", interval: "month", consent: true, termsVersion: "v1", consentHash: HASH }).ok, false);
  assert.equal(parseCheckoutBody({ plan: "plus", interval: "week", consent: true, termsVersion: "v1", consentHash: HASH }).ok, false);
  assert.equal(parseCheckoutBody({ plan: "plus", interval: "month", consent: false, termsVersion: "v1", consentHash: HASH }).ok, false);
  assert.equal(parseCheckoutBody({ plan: "plus", interval: "month", consent: true, termsVersion: "v1", consentHash: "x" }).ok, false);
  assert.equal(parseCheckoutBody({ plan: "business", interval: "month", seats: 0, consent: true, termsVersion: "v1", consentHash: HASH }).ok, false);
  assert.equal(parseCheckoutBody({ plan: "business", interval: "month", seats: 501, consent: true, termsVersion: "v1", consentHash: HASH }).ok, false);
  assert.equal(parseCheckoutBody(null).ok, false);
});

test("database errors become plain member messages with the right status", () => {
  assert.deepEqual(dbErrorToResponse("HG_ALREADY_SUBSCRIBED: use Manage plan to switch plans"),
    { status: 409, error: "Use Manage plan to switch plans." });
  assert.equal(dbErrorToResponse("HG_PLAN_NOT_READY: this plan's price is not set yet").status, 503);
  assert.equal(dbErrorToResponse("HG_CONSENT_REQUIRED: tick the box to agree to renewal").status, 400);
  assert.equal(dbErrorToResponse("some internal failure").status, 502);
});

test("return links only go to our own https site (or localhost)", () => {
  assert.equal(safeOrigin("https://horsegpt-web.vercel.app/api/billing/checkout"), "https://horsegpt-web.vercel.app");
  assert.equal(safeOrigin("http://localhost:3000/api/x"), "http://localhost:3000");
  assert.equal(safeOrigin("http://evil.test/api/x", "https://horsegpt.com/"), "https://horsegpt.com");
  assert.throws(() => safeOrigin("http://evil.test/api/x"));
});

test("the endpoint's 16 subscribed events are all handled", () => {
  assert.equal(HANDLED_EVENTS.size, 16);
  for (const e of ["checkout.session.completed", "checkout.session.async_payment_succeeded", "customer.subscription.updated", "invoice.paid", "charge.refunded"]) {
    assert.ok(HANDLED_EVENTS.has(e));
  }
});

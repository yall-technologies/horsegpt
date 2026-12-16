// Unit tests for featured listings: sorting, badges, Stripe test-mode checks.   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkoutForm, featuredLeft, isFeatured, money, sessionPaysFor, sortFeaturedFirst, stripeTestKey, withFeatured } from "../../lib/featured.ts";

const now = new Date("2026-12-16T12:00:00Z");

test("featured only while the end time is ahead", () => {
  assert.equal(isFeatured("2026-12-17T00:00:00Z", now), true);
  assert.equal(isFeatured("2026-12-16T11:59:59Z", now), false);
  assert.equal(isFeatured(null, now), false);
  assert.equal(isFeatured("nonsense", now), false);
});

test("featured first, then newest", () => {
  const items = [
    { id: "old", featuredUntil: null, listedAt: "2026-12-01" },
    { id: "f1", featuredUntil: "2026-12-20T00:00:00Z", listedAt: "2026-11-01" },
    { id: "new", featuredUntil: null, listedAt: "2026-12-15" },
    { id: "gone", featuredUntil: "2026-12-10T00:00:00Z", listedAt: "2026-12-14" },
    { id: "f2", featuredUntil: "2027-01-10T00:00:00Z", listedAt: "2026-10-01" },
  ];
  assert.deepEqual(sortFeaturedFirst(items, now).map((i) => i.id), ["f2", "f1", "new", "gone", "old"]);
  assert.equal(items[0].id, "old", "input not changed");
});

test("withFeatured marks items from featured_active rows", () => {
  const out = withFeatured([{ id: "a" }, { id: "b" }], [{ item_id: "b", featured_until: "2027-01-01T00:00:00Z" }]);
  assert.deepEqual(out, [{ id: "a", featuredUntil: null }, { id: "b", featuredUntil: "2027-01-01T00:00:00Z" }]);
});

test("words and money", () => {
  assert.equal(featuredLeft("2026-12-23T13:00:00Z", now), "Featured for 7 more days");
  assert.equal(featuredLeft("2026-12-17T13:00:00Z", now), "Featured for 1 more day");
  assert.equal(featuredLeft("2026-12-16T20:00:00Z", now), "Featured for less than a day more");
  assert.equal(featuredLeft("2026-12-01T00:00:00Z", now), "Feature ended");
  assert.equal(money(500), "$5");
  assert.equal(money(1550), "$15.50");
});

test("payments only with a Stripe test key", () => {
  assert.equal(stripeTestKey({ STRIPE_SECRET_KEY: "sk_test_abc" }), "sk_test_abc");
  assert.equal(stripeTestKey({ STRIPE_SECRET_KEY: "sk_live_abc" }), null);
  assert.equal(stripeTestKey({}), null);
});

test("checkout form and paid-session check", () => {
  const f = checkoutForm({ placementId: "p1", title: "Sample Horse", days: 7, amountCents: 500, origin: "https://app.example.test" });
  assert.equal(f.get("mode"), "payment");
  assert.equal(f.get("client_reference_id"), "p1");
  assert.equal(f.get("line_items[0][price_data][unit_amount]"), "500");
  assert.equal(f.get("success_url"), "https://app.example.test/featured/return?p=p1&session_id={CHECKOUT_SESSION_ID}");
  const s = { id: "cs_test_123456", livemode: false, payment_status: "paid", client_reference_id: "p1", amount_total: 500 };
  assert.equal(sessionPaysFor(s, "p1", 500), true);
  assert.equal(sessionPaysFor({ ...s, livemode: true }, "p1", 500), false);
  assert.equal(sessionPaysFor({ ...s, payment_status: "unpaid" }, "p1", 500), false);
  assert.equal(sessionPaysFor({ ...s, client_reference_id: "p2" }, "p1", 500), false);
  assert.equal(sessionPaysFor({ ...s, amount_total: 100 }, "p1", 500), false);
  assert.equal(sessionPaysFor(null, "p1", 500), false);
});

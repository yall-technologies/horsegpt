// What Stripe is asked for when a card page pays a seller's own account (domain/seller-checkout.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { paidAddress, sellerCheckoutParams } from "../../src/features/plans-billing/domain/seller-checkout.ts";
import { giftCheckoutParams } from "../../src/features/plans-billing/domain/gift-checkout-params.ts";
import { formEncode } from "../../src/features/plans-billing/domain/billing-rules.ts";
import { ticketCheckoutParams } from "../../lib/event-tickets.ts";

const charge = { id: "c1", sale: "s1", account: "acct_madeup01", amount: 1500, fee: 374, percent: 24.93, session: null, expires: 1800000000, wait: null };

test("a one-off sale names the seller, the fee and when the page closes, and keeps what was there", () => {
  const p = sellerCheckoutParams({ mode: "payment", metadata: { kind: "x" }, payment_intent_data: { metadata: { kind: "x" }, description: "Sample" }, success_url: "https://a/{CHECKOUT_SESSION_ID}" }, charge);
  assert.deepEqual(p.payment_intent_data, { metadata: { kind: "x", seller_charge: "c1" }, description: "Sample", on_behalf_of: "acct_madeup01", transfer_data: { destination: "acct_madeup01" }, application_fee_amount: 374 });
  assert.deepEqual([p.metadata, p.expires_at, p.subscription_data], [{ kind: "x", seller_charge: "c1" }, 1800000000, undefined]);
});

test("a monthly membership takes the fee as a percent, on the subscription", () => {
  const p = sellerCheckoutParams({ mode: "subscription", subscription_data: { description: "Sample" } }, charge);
  assert.deepEqual(p.subscription_data, { description: "Sample", metadata: { seller_charge: "c1" }, on_behalf_of: "acct_madeup01", transfer_data: { destination: "acct_madeup01" }, application_fee_percent: 24.93 });
  assert.equal(p.payment_intent_data, undefined);
});

test("no fee is left out, because Stripe refuses a fee of nothing", () => {
  const text = decodeURIComponent(formEncode(sellerCheckoutParams({ mode: "payment" }, { ...charge, fee: 0, percent: 0 })));
  assert.doesNotMatch(text, /application_fee/);
  assert.match(text, /payment_intent_data\[transfer_data\]\[destination\]=acct_madeup01/);
});

test("the address after paying has the page's name in it", () => assert.equal(paidAddress({ success_url: "https://a/b?paid={CHECKOUT_SESSION_ID}" }, "cs_test_1"), "https://a/b?paid=cs_test_1"));

test("a ticket's page sends Stripe the same fields as before", () => {
  const p = ticketCheckoutParams({ ticketId: "t1", eventId: "e1", name: "Day pass", priceCents: 1500, qty: 2, buyerId: "b1" }, "https://a");
  assert.deepEqual(Object.fromEntries(new URLSearchParams(formEncode(p))), {
    mode: "payment", "line_items[0][quantity]": "2", "line_items[0][price_data][currency]": "usd", "line_items[0][price_data][unit_amount]": "1500", "line_items[0][price_data][product_data][name]": "Day pass",
    "metadata[event_id]": "e1", "metadata[ticket_id]": "t1", "metadata[kind]": "event_ticket", "metadata[buyer_id]": "b1", "metadata[qty]": "2", "metadata[ticket_name]": "Day pass", client_reference_id: "b1",
    success_url: "https://a/event/e1?tab=visit&paid={CHECKOUT_SESSION_ID}", cancel_url: "https://a/event/e1?tab=visit",
  });
});

test("a gift's page sends Stripe the same fields as before", () => {
  const p = giftCheckoutParams({ amountCents: 2500, name: `Gift to ${"x".repeat(200)}`, successUrl: "https://a/thanks?gift=g1&session_id={CHECKOUT_SESSION_ID}", cancelUrl: "https://a/f1?canceled=1", metadata: { donation_id: "g1", fundraiser_id: "f1" } });
  assert.deepEqual(Object.fromEntries(new URLSearchParams(formEncode(p))), {
    mode: "payment", success_url: "https://a/thanks?gift=g1&session_id={CHECKOUT_SESSION_ID}", cancel_url: "https://a/f1?canceled=1", "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": "2500", "line_items[0][price_data][product_data][name]": `Gift to ${"x".repeat(112)}`, submit_type: "donate", "metadata[donation_id]": "g1", "metadata[fundraiser_id]": "f1",
  });
});

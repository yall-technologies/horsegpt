// Unit tests for card ticket sales (lib/event-tickets.ts): which Checkout sessions become orders, and the producer's totals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isTicketSession, salesTotals, ticketOrderFromSession } from "../../lib/event-tickets.ts";

const EV = "2f764733-1111-4222-8333-444455556666";
const TK = "0a0b0c0d-1111-4222-8333-444455556666";
const BY = "b9969a7f-ebbd-4497-98b2-97c1a0acb3f1";
const base = () => ({
  id: "cs_test_a1B2c3", livemode: false, payment_status: "paid", amount_total: 3000, currency: "usd", payment_intent: "pi_3Abc",
  metadata: { kind: "event_ticket", event_id: EV, ticket_id: TK, buyer_id: BY, qty: "2", ticket_name: "Adult day pass" },
});

test("a paid TEST ticket session becomes one order keyed on the session id", () => {
  const v = ticketOrderFromSession(base(), EV);
  assert.equal(v.ok, true);
  assert.deepEqual(v.order, { session: "cs_test_a1B2c3", ticketId: TK, eventId: EV, buyerId: BY, qty: 2, amountCents: 3000, currency: "usd", paymentIntent: "pi_3Abc", name: "Adult day pass", test: true });
});

test("other sessions are left alone; live, unpaid, wrong event and junk are refused", () => {
  assert.equal(isTicketSession({ metadata: { kind: "learn_purchase" } }), false);
  assert.deepEqual(ticketOrderFromSession({ ...base(), metadata: { kind: "barn_invoice" } }), { ok: false, reason: "not_ticket" });
  assert.deepEqual(ticketOrderFromSession({ ...base(), livemode: true }), { ok: false, reason: "live_mode" });
  assert.deepEqual(ticketOrderFromSession({ ...base(), id: "cs_live_abc" }), { ok: false, reason: "live_mode" });
  assert.deepEqual(ticketOrderFromSession({ ...base(), payment_status: "unpaid" }), { ok: false, reason: "not_paid" });
  assert.deepEqual(ticketOrderFromSession(base(), "99999999-1111-4222-8333-444455556666"), { ok: false, reason: "wrong_event" });
  const b = base(); b.metadata.qty = "11";
  assert.deepEqual(ticketOrderFromSession(b), { ok: false, reason: "bad_data" });
  const c = base(); c.metadata.ticket_id = "nope";
  assert.deepEqual(ticketOrderFromSession(c), { ok: false, reason: "bad_data" });
});

test("expanded payment intent and a missing buyer still work", () => {
  const s = base(); s.payment_intent = { id: "pi_9" }; s.metadata.buyer_id = "";
  const v = ticketOrderFromSession(s);
  assert.equal(v.ok && v.order.paymentIntent, "pi_9");
  assert.equal(v.ok && v.order.buyerId, null);
});

test("producer totals count paid sales only and list refunds apart", () => {
  assert.deepEqual(salesTotals([
    { qty: 2, amount_cents: 3000, status: "paid" }, { qty: 1, amount_cents: 1500, status: "paid" }, { qty: 4, amount_cents: 6000, status: "refunded" },
  ]), { orders: 2, tickets: 3, cents: 4500, refunded: 1 });
  assert.deepEqual(salesTotals([]), { orders: 0, tickets: 0, cents: 0, refunded: 0 });
});

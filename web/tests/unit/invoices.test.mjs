// Barn and vet invoices: totals, the Stripe Checkout request, and the check before a webhook marks an invoice paid.
import { test } from "node:test";
import assert from "node:assert/strict";
import { balanceCents, barnCheckoutParams, careLineRows, dueWords, invoiceTotal, isBarnInvoiceSession, judgeBarnPayment, money, parseCents, shownStatus } from "../../lib/invoices.ts";
import { VISIT_TYPES, accessWords, billLine, isVisitType, visitTitle } from "../../lib/vet.ts";

const INV = "11111111-1111-4111-8111-0000000000aa", CLIENT = "22222222-2222-4222-8222-0000000000bb";
const line = (description, cents) => ({ description, qty: 1, unitCents: cents, cents, animalId: null, sourceKind: "board", careRecordId: null });
const inv = { id: INV, kind: "invoice", status: "sent", clientUserId: CLIENT, totalCents: 70000, paidCents: 0 };
const session = (over = {}) => ({ id: "cs_test_1", mode: "payment", payment_status: "paid", amount_total: 70000, currency: "usd", livemode: false,
  metadata: { kind: "barn_invoice", invoice_id: INV, client_user_id: CLIENT }, ...over });

test("money and parseCents", () => {
  assert.equal(money(70000), "$700.00");
  assert.equal(money(-1250), "-$12.50");
  assert.equal(parseCents("$1,200.5"), 120050);
  assert.equal(parseCents("85"), 8500);
  assert.equal(parseCents("0"), null);
  assert.equal(parseCents("12.345"), null);
  assert.equal(parseCents("abc"), null);
  assert.equal(parseCents("2000000"), null);
});

test("total and status words", () => {
  assert.equal(invoiceTotal([line("a", 65000), line("b", 5000)]), 70000);
  assert.equal(shownStatus("sent", "2026-01-01", "2026-02-01"), "overdue");
  assert.equal(shownStatus("sent", "2026-03-01", "2026-02-01"), "sent");
  assert.equal(shownStatus("paid", "2026-01-01", "2026-02-01"), "paid");
  const f = (d) => `on ${d}`;
  assert.equal(dueWords({ status: "sent", dueOn: "2026-03-01", paidOn: null }, "2026-02-01", f), "Due on 2026-03-01");
  assert.equal(dueWords({ status: "overdue", dueOn: "2026-01-01", paidOn: null }, "2026-02-01", f), "Overdue since on 2026-01-01");
  assert.equal(dueWords({ status: "paid", dueOn: null, paidOn: "2026-02-02" }, "2026-02-03", f), "Paid on 2026-02-02");
  assert.equal(dueWords({ status: "draft", dueOn: null, paidOn: null }, "2026-02-03", f), "Not sent yet");
});

test("checkout request: one Stripe line per invoice line, metadata names the invoice", () => {
  const p = barnCheckoutParams({ id: INV, kind: "invoice", paidCents: 0, number: "202612-ABC123", clientUserId: CLIENT, barnName: "Sample Barn", lines: [line("Board", 65000), line("Farrier", 5000)] },
    { success: "https://x.test/ok", cancel: "https://x.test/no" });
  assert.equal(p.mode, "payment");
  assert.equal(p.line_items.length, 2);
  assert.deepEqual(p.line_items[0].price_data, { currency: "usd", unit_amount: 65000, product_data: { name: "Board" } });
  assert.deepEqual(p.metadata, { kind: "barn_invoice", invoice_id: INV, client_user_id: CLIENT });
  assert.deepEqual(p.payment_intent_data.metadata, p.metadata);
  assert.equal(p.client_reference_id, INV);
  assert.equal(p.line_items.reduce((n, l) => n + l.price_data.unit_amount * l.quantity, 0), 70000);
});

test("checkout request: a credit line folds into one line for the total; nothing to pay gives null", () => {
  const p = barnCheckoutParams({ id: INV, kind: "invoice", paidCents: 0, number: null, clientUserId: CLIENT, barnName: "Sample Barn", lines: [line("Board", 65000), line("Credit", -5000)] }, { success: "s", cancel: "c" });
  assert.equal(p.line_items.length, 1);
  assert.equal(p.line_items[0].price_data.unit_amount, 60000);
  assert.equal(barnCheckoutParams({ id: INV, kind: "invoice", paidCents: 0, number: null, clientUserId: CLIENT, barnName: "B", lines: [line("Credit", -5000)] }, { success: "s", cancel: "c" }), null);
  assert.equal(barnCheckoutParams({ id: INV, kind: "invoice", paidCents: 0, number: null, clientUserId: CLIENT, barnName: "B", lines: [] }, { success: "s", cancel: "c" }), null);
});

test("webhook check: pays only a matching, finished, test-mode payment", () => {
  assert.deepEqual(judgeBarnPayment(session(), inv), { ok: true, action: "mark_paid" });
  assert.deepEqual(judgeBarnPayment(session(), { ...inv, status: "overdue" }), { ok: true, action: "mark_paid" });
  assert.equal(judgeBarnPayment(session({ amount_total: 69999 }), inv).reason, "amount_mismatch");
  assert.equal(judgeBarnPayment(session({ amount_total: 70000.5 }), inv).reason, "amount_mismatch");
  assert.equal(judgeBarnPayment(session({ currency: "eur" }), inv).reason, "amount_mismatch");
  assert.equal(judgeBarnPayment(session({ payment_status: "unpaid" }), inv).reason, "not_paid");
  assert.equal(judgeBarnPayment(session({ livemode: true }), inv).reason, "live_mode");
  assert.equal(judgeBarnPayment(session(), null).reason, "unknown_invoice");
  assert.equal(judgeBarnPayment(session({ metadata: { kind: "barn_invoice", invoice_id: "33333333-3333-4333-8333-000000000000" } }), inv).reason, "unknown_invoice");
  assert.equal(judgeBarnPayment(session({ metadata: { kind: "barn_invoice", invoice_id: INV, client_user_id: "x" } }), inv).reason, "wrong_client");
  assert.equal(judgeBarnPayment(session({ metadata: { kind: "gift" } }), inv).reason, "not_barn_invoice");
  assert.equal(judgeBarnPayment(session(), { ...inv, status: "void" }).reason, "not_open");
  assert.equal(judgeBarnPayment(session(), { ...inv, status: "draft" }).reason, "not_open");
});

test("part paid: one line for what is still owed, and only that amount is accepted", () => {
  const p = barnCheckoutParams({ id: INV, kind: "invoice", paidCents: 20000, number: "202612-ABC123", clientUserId: CLIENT, barnName: "Sample Barn", lines: [line("Board", 65000), line("Farrier", 5000)] }, { success: "s", cancel: "c" });
  assert.deepEqual(p.line_items, [{ quantity: 1, price_data: { currency: "usd", unit_amount: 50000, product_data: { name: "Still owed on invoice 202612-ABC123" } } }]);
  assert.equal(barnCheckoutParams({ id: INV, kind: "invoice", paidCents: 70000, number: null, clientUserId: CLIENT, barnName: "B", lines: [line("Board", 70000)] }, { success: "s", cancel: "c" }), null);
  assert.equal(balanceCents({ totalCents: 70000, paidCents: 80000 }), 0);
  const part = { ...inv, paidCents: 20000 };
  assert.deepEqual(judgeBarnPayment(session({ amount_total: 50000 }), part), { ok: true, action: "mark_paid" });
  assert.equal(judgeBarnPayment(session(), part).reason, "amount_mismatch");
  assert.deepEqual(judgeBarnPayment(session(), { ...inv, status: "paid", paidCents: 70000 }), { ok: true, action: "already_paid" });
});

test("an estimate is never charged and never marked paid", () => {
  assert.equal(barnCheckoutParams({ id: INV, kind: "estimate", paidCents: 0, number: null, clientUserId: CLIENT, barnName: "B", lines: [line("Board", 70000)] }, { success: "s", cancel: "c" }), null);
  assert.equal(judgeBarnPayment(session(), { ...inv, kind: "estimate" }).reason, "estimate");
});

test("webhook check: a repeated delivery is already_paid, never a second payment", () => {
  assert.deepEqual(judgeBarnPayment(session(), { ...inv, status: "paid" }), { ok: true, action: "already_paid" });
  assert.equal(isBarnInvoiceSession(session()), true);
  assert.equal(isBarnInvoiceSession({ metadata: { kind: "barn_invoice" } }), false);
  assert.equal(isBarnInvoiceSession(null), false);
});

test("a vet's bill: one care line per visit, tied to the record", () => {
  const rows = careLineRows(INV, [{ recordId: "r1", animalId: "a1", description: "Exam (Mar 3, 2026)", cents: 8500 }]);
  assert.deepEqual(rows, [{ invoice_id: INV, animal_id: "a1", description: "Exam (Mar 3, 2026)", qty: 1, unit_cents: 8500, source_kind: "care", care_record_id: "r1" }]);
});

test("vet visit titles and kinds match what the owner's care page shows", () => {
  assert.equal(visitTitle("exam", null, null), "Exam");
  assert.equal(visitTitle("exam", null, "lameness work-up"), "Exam: lameness work-up");
  assert.equal(visitTitle("treatment", "Banamine", null), "Treatment: Banamine");
  assert.equal(visitTitle("medicine", "Bute paste", null), "Medicine: Bute paste");
  assert.deepEqual(VISIT_TYPES.map((t) => t.kind), ["vet_visit", "vet_visit", "medication"]);
  assert.equal(isVisitType("exam"), true);
  assert.equal(isVisitType("surgery"), false);
  assert.equal(billLine("Exam", "Mar 3, 2026"), "Exam (Mar 3, 2026)");
  assert.match(accessWords(false, true), /Ask the owner to let you edit/);
  assert.match(accessWords(true, false), /health records/);
});

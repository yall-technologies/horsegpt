import test from "node:test";
import assert from "node:assert/strict";
import { eventPages, findRows } from "../../src/features/events-entries/domain/web-finds.ts";
import { cardFee, eventPayment } from "../../src/features/events-entries/domain/event-payment.ts";

const page = { title: "Sample Creek Barrel Race", url: "https://example.com/race", text: "Sample Creek barrel race, March 6, 2027 in Sampleville, TX. $2,000 added money." };
const event = { page: 1, name: "Sample Creek Barrel Race", kind: "race", starts_on: "2027-03-06", state: "tx", quote: "March 6, 2027 in Sampleville, TX", added_money_dollars: 2000, confidence: 91 };

test("only pages about horse events with a day this year or next are read", () => {
  const old = { ...page, text: "Barrel race results, March 6, 2019" }, other = { ...page, title: "Town news", text: "Bake sale March 6, 2027" };
  assert.deepEqual(eventPages([old, other, page], "2026-12-26"), [page]);
});
test("an event is kept with its page, its own words and whole cents", () => {
  const [r] = findRows([event], [page]);
  assert.equal(r.url, page.url);
  assert.equal(r.state, "TX");
  assert.equal(r.added_money_cents, 200_000);
  assert.equal(r.ends_on, null);
});
test("made-up quotes, wrong pages, bad days and odd shapes are dropped", () => {
  const bad = [{ ...event, quote: "Entries are free for everyone" }, { ...event, page: 7 }, { ...event, starts_on: "2027-02-30" }, { ...event, state: null }, "text", null];
  assert.deepEqual(findRows(bad, [page]), []);
  assert.deepEqual(findRows("nothing", [page]), []);
});
test("a card fee is a percent and a flat part, and never counts as paid to the show", () => {
  assert.equal(cardFee(10_000, { percent: 250, cents: 30 }), 280);
  assert.equal(cardFee(10_000, { percent: 0, cents: 0 }), 0);
  const id = "00000000-0000-4000-8000-000000000001";
  const s = (fee_cents) => ({ id: "cs_test_a1", payment_status: "paid", amount_total: 10_280, metadata: { kind: "event_entry", event_id: id, payer_id: id, ...(fee_cents && { fee_cents }) } });
  assert.equal(eventPayment(s("280")).pay.cents, 10_000);
  assert.equal(eventPayment(s()).pay.cents, 10_280);
  for (const odd of ["-5", "x", "10280"]) assert.equal(eventPayment(s(odd)).ok, false);
});

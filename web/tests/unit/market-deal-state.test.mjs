// A deal on the screen: who may call it off and how, who may report it, and whose words are shown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { callOff, dealLine, mayReport, QUIET_LINE, reasonWords } from "../../src/features/marketplace/domain/deal-state.ts";
import { seenCents } from "../../src/features/marketplace/domain/form.ts";
import { marketProblem } from "../../src/features/marketplace/domain/problems.ts";

const AT = "2026-05-01T12:00:00Z";
const deal = (set = {}) => ({ status: "open", side: "buyer", quiet: false, cancelled_at: null, done_at: null, refund_due_at: null, problem_at: null, sent_money_at: null, deposit_at: null, got_money_at: null, handed_at: null, got_item_at: null, cancel_asked_at: null, cancel_asked_mine: null, ...set });

test("calling off is done at once only while nothing has moved", () => {
  assert.equal(callOff(deal()), "now");
  for (const moved of ["sent_money_at", "deposit_at", "got_money_at", "handed_at", "got_item_at", "problem_at"]) assert.equal(callOff(deal({ [moved]: AT })), "ask", moved);
});

test("an open ask is agreed to by the other side, and a parent acts for their child", () => {
  const asked = { sent_money_at: AT, cancel_asked_at: AT };
  assert.equal(callOff(deal({ ...asked, cancel_asked_mine: true })), "asked");
  assert.equal(callOff(deal({ ...asked, cancel_asked_mine: false })), "agree");
  assert.equal(callOff(deal({ ...asked, cancel_asked_mine: false, side: "parent" })), "agree");
  assert.equal(dealLine(deal(asked)), "One side asked to call it off.");
});

test("a finished, called-off or card deal has no call-off; staff get it once something moved", () => {
  for (const over of [{ cancelled_at: AT }, { done_at: AT }, { status: "paid" }]) assert.equal(callOff(deal(over)), null);
  assert.equal(callOff(deal({ side: "staff" })), null);
  assert.equal(callOff(deal({ side: "staff", problem_at: AT })), "staff");
});

test("a called-off deal can be reported; a member under 18 leaves it to their parent", () => {
  assert.equal(mayReport(deal({ cancelled_at: AT })), true);
  assert.equal(mayReport(deal({ side: "parent" })), true);
  assert.equal(mayReport(deal({ quiet: true })), false);
  assert.equal(mayReport(deal({ status: "refunded" })), false);
  assert.equal(dealLine(deal({ cancelled_at: AT, problem_at: AT })), "Called off, with a problem open.");
});

test("the fixed line is for the one under 18; everybody else is sent to the notes", () => {
  assert.equal(reasonWords(QUIET_LINE, true), QUIET_LINE);
  assert.equal(reasonWords(QUIET_LINE, false), "The reason is in the notes below.");
  assert.equal(reasonWords("It limps", false), "It limps");
  assert.equal(reasonWords(null, false), null);
});

test("the seen price is whole cents or nothing", () => {
  const form = (v) => { const f = new FormData(); f.set("seen", v); return f; };
  assert.equal(seenCents(form("2000000000"), "seen"), 2_000_000_000);
  for (const bad of ["", "12.5", "-1", "abc"]) assert.equal(seenCents(form(bad), "seen"), null);
});

test("each new refusal has its own words", () => {
  const words = ["HG_PARENT_WRITES: x", "HG_PRICE_MOVED: x", "HG_CHANGED: x", "HG_ASKED: x"].map(marketProblem);
  assert.equal(new Set(words).size, 4);
  assert.ok(words.every(Boolean));
});

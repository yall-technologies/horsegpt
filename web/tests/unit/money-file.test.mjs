// The yearly money records file: dollars, minus amounts, and no spreadsheet formulas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { moneyFile } from "../../src/features/admin-support/domain/money-file.ts";

const line = { moved_at: "2026-06-01T12:00:00Z", record_id: "a1", record: "Lesson sale", detail: "Turns, part 1", member_no: 7, debit_cents: null, credit_cents: null, amount_cents: 2005, currency: "usd", status: "paid", reference: "pi_1" };

test("a sale shows in dollars with its reference", () => {
  const [head, row] = moneyFile([line]).split("\r\n");
  assert.equal(head.split(",").length, 11);
  assert.equal(row, '2026-06-01T12:00:00Z,Lesson sale,"Turns, part 1",7,,,20.05,USD,paid,pi_1,a1');
});
test("money going back stays a number a spreadsheet can add up", () => {
  assert.match(moneyFile([{ ...line, amount_cents: -2005 }]).split("\r\n")[1], /,-20\.05,USD/);
});
test("a zero is written, an empty amount is left blank", () => {
  assert.match(moneyFile([{ ...line, debit_cents: 0, credit_cents: 500, amount_cents: null }]).split("\r\n")[1], /,0\.00,5\.00,,USD/);
});
test("a title can't run as a formula", () => {
  assert.match(moneyFile([{ ...line, detail: "=1+1" }]).split("\r\n")[1], /'=1\+1/);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { amountInWords } from "../../src/features/producer-office/domain/amount-words.ts";
import { csvFile, dollarsCell } from "../../src/features/producer-office/domain/csv-lists.ts";
import { checkState, waitingTooLong, wonFor } from "../../src/features/producer-office/domain/pay-lines.ts";
import { settlement } from "../../src/features/producer-office/domain/settle-groups.ts";
import { pickYear } from "../../src/features/producer-office/domain/tax-year.ts";

test("check amounts are written out", () => {
  assert.equal(amountInWords(123405), "One thousand two hundred thirty-four and 05/100");
  assert.equal(amountInWords(99), "Zero and 99/100");
  assert.equal(amountInWords(2000), "Twenty and 00/100");
  assert.equal(amountInWords(11_500), "One hundred fifteen and 00/100");
  assert.equal(amountInWords(100_000_010), "One million and 10/100");
});

test("spreadsheet cells are escaped and formulas are defused", () => {
  const file = csvFile(["Name", "Amount"], [["=HYPERLINK(1)", dollarsCell(-1250)], ["+1", 5], ["-cmd", ""], ["@x", null], ['Sample "Sue", Jr', dollarsCell("5")]]);
  assert.equal(file, "\uFEFFName,Amount\r\n'=HYPERLINK(1),-12.50\r\n'+1,5\r\n'-cmd,\r\n'@x,\r\n\"Sample \"\"Sue\"\", Jr\",0.05\r\n");
});

test("settlement lines are grouped, with open classes and the purse gap kept apart", () => {
  const s = settlement([{ line: "fees", amount_cents: "5000" }, { line: "purse_gap", amount_cents: -100 }, { line: "open_classes", amount_cents: 2 }, { line: "office_keeps", amount_cents: 700 }]);
  assert.deepEqual(s.groups.map((g) => g.title), ["Coming in", "Going out", "Still open", "What the office keeps"]);
  assert.deepEqual(s.groups[0].rows, [{ key: "fees", label: "Entry fees charged", cents: 5000 }]);
  assert.equal(s.groups[3].rows[0].cents, 700);
  assert.equal(s.openClasses, 2);
  assert.equal(s.purseGap, -100);
  assert.ok(!s.groups.some((g) => g.rows.some((r) => r.key === "open_classes")));
});

test("check states, old checks, memo words and tax years", () => {
  assert.equal(checkState({ status: "claimed", method: "cash" }), "Paid in cash");
  assert.equal(checkState({ status: "claimed", method: "check" }), "Cashed");
  const now = Date.parse("2026-06-01T00:00:00Z");
  assert.equal(waitingTooLong({ status: "paid", paid_at: "2026-01-01T00:00:00Z" }, 120, now), true);
  assert.equal(waitingTooLong({ status: "claimed", paid_at: "2026-01-01T00:00:00Z" }, 120, now), false);
  assert.equal(wonFor({ class: "Sample Open", division: "1D", place: 2 }), "Sample Open 1D, place 2");
  assert.equal(pickYear("2025", 2026), 2025);
  assert.equal(pickYear("12", 2026), 2026);
});

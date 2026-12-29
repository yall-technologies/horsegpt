import { test } from "node:test";
import assert from "node:assert/strict";
import { amountInWords } from "../../src/features/producer-office/domain/amount-words.ts";
import { csvFile, dollarsCell } from "../../src/features/producer-office/domain/csv-lists.ts";
import { checkState, classesToRework, maybeTwoPeople, waitingTooLong, wonFor } from "../../src/features/producer-office/domain/pay-lines.ts";
import { settlement } from "../../src/features/producer-office/domain/settle-groups.ts";
import { withoutRuns } from "../../src/features/producer-office/domain/no-runs.ts";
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

test("the pay list says which classes to work out again, and when one name may be two people", () => {
  const line = (cls, horse, rework = false) => ({ payout: cls + horse, role: "rider", class: cls, division: "1D", place: 1, horse, cents: 100, rework });
  const d = (lines, payee_profile_id = null) => ({ payee_name: "Sample Lee", payee_profile_id, lines });
  assert.deepEqual(classesToRework(d([line("Open", "A", true), line("Open", "B", true), line("Youth", "A")])), ["Open"]);
  assert.equal(maybeTwoPeople(d([line("Open", "Sample One"), line("Youth", "sample one ")])), false);
  assert.equal(maybeTwoPeople(d([line("Open", "Sample One"), line("Open", "Sample Two")])), true);
  assert.equal(maybeTwoPeople(d([line("Open", "Sample One"), line("Open", "Sample Two")], "page")), false);
});

test("entries of a side pot with no run are named, and scratched ones are not", () => {
  const e = (id, status = "entered", class_id = "pot") => ({ id, class_id, status, rider_name: `Sample ${id}`, horse_name: "Sample Horse" });
  assert.deepEqual(withoutRuns("pot", [e("1"), e("2"), e("3", "scratched"), e("4", "entered", "open")], [{ entry_id: "1" }]), ["Sample 2 on Sample Horse"]);
});

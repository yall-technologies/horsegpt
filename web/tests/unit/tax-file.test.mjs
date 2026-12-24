// The 1099-NEC file: amounts, who is held back, and no spreadsheet formulas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { taxFile } from "../../src/features/admin-support/domain/tax-file.ts";
import { taxYears } from "../../src/features/admin-support/domain/tax-years.ts";

const line = { tax_year: 2026, member_no: 7, member_name: "Test Rider", legal_name: "Test Rider LLC", tin_last4: "0042", paid_cents: 200005, form_state: "ready" };

test("a paid person with a W-9 gets a 1099-NEC line in dollars, keeping leading zeros", () => {
  const [head, row] = taxFile([line]).split("\r\n");
  assert.match(head, /Box 1/);
  assert.match(row, /^2026,1099-NEC,2000\.05,Test Rider LLC,0042,7,Test Rider,/);
});

test("anyone without a good W-9 is held with the reason", () => {
  for (const form_state of ["missing", "rejected", "foreign", "new"]) assert.match(taxFile([{ ...line, form_state }]).split("\r\n")[1], /^2026,Hold,/);
});

test("a name can't run as a formula or break the columns", () => {
  assert.match(taxFile([{ ...line, legal_name: '=SUM(1,2)"' }]), /"'=SUM\(1,2\)"""/);
});

test("years run from 2026 to now, newest first", () => {
  assert.deepEqual(taxYears(new Date("2028-03-01T00:00:00Z")), [2028, 2027, 2026]);
  assert.deepEqual(taxYears(new Date("2025-03-01T00:00:00Z")), [2026]);
});

// Corral follower export: CSV cells are quoted right and can never run as a spreadsheet formula.
import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCsv } from "../../src/features/social-feed/domain/csv.ts";

test("plain text stays as is; empty and missing become blank", () => {
  assert.equal(csvCell("Sample Member"), "Sample Member");
  assert.equal(csvCell(null), "");
  assert.equal(csvCell(undefined), "");
});

test("commas, quotes and new lines are quoted", () => {
  assert.equal(csvCell("Smith, Sam"), '"Smith, Sam"');
  assert.equal(csvCell('Say "hi"'), '"Say ""hi"""');
  assert.equal(csvCell("a\nb"), '"a\nb"');
});

test("formula starters get an apostrophe so a spreadsheet shows them as text", () => {
  for (const bad of ["=1+1", "+1+cmd", "-2", "@SUM(A1)", "\tx", "\rx"]) {
    assert.ok(csvCell(bad).replace(/^"/, "").startsWith("'"), bad);
  }
});

test("phone numbers stay as is; a whole file has the header first and ends with a line break", () => {
  assert.equal(toCsv(["Name", "Phone"], [["Sample", "+15550000000"]]), "Name,Phone\r\nSample,+15550000000\r\n");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { problemsCsv, rowProblems } from "../../src/features/producer-office/domain/sheet-words.ts";
import { resultChanges } from "../../src/features/producer-office/domain/sheet-fix.ts";
import { backNumberSize, backNumbers, pages, paperKey, perSheet } from "../../src/features/producer-office/domain/print-labels.ts";
import { missingFacts, requiredLines } from "../../src/features/producer-office/domain/flyer-lines.ts";

const row = (over) => ({ row_no: 1, class_name: "Open", division: "2D", place: 1, back_number: "7", rider_name: "Sample Rider", horse_name: "Sample Horse", time_text: "15.234", no_time_code: null, money_cents: 0, issues: [], match_status: "matched", ...over });

test("problem file holds only rows with a problem, safely quoted", () => {
  const csv = problemsCsv([row({}), row({ row_no: 2, rider_name: "=SUM(A1)", horse_name: 'Sample "B", Horse', issues: ["No time."] })]);
  const lines = csv.trim().split("\r\n");
  assert.equal(lines.length, 2);
  assert.ok(lines[1].startsWith("2,Open,2D,1,7,'=SUM(A1),\"Sample \"\"B\"\", Horse\""));
});

test("a division that differs from the times is a problem", () => {
  assert.deepEqual(rowProblems(row({}), { row_no: 1, stated_division: "2D", computed_division: "1D", differs: true }), ["The sheet says 2D. The times say 1D."]);
});

test("a fix sends only what was typed, and a no-time code clears the time", () => {
  const empty = { time: null, code: null, place: null, moneyCents: null, rider: "", sameRider: true, horse: "" };
  assert.deepEqual(resultChanges(empty), {});
  assert.deepEqual(resultChanges({ ...empty, moneyCents: 0 }), { money_cents: 0 });
  assert.deepEqual(resultChanges({ ...empty, rider: "Sample Right" }), { rider_name: "Sample Right", same_rider: true });
  assert.deepEqual(resultChanges({ ...empty, rider: "Sample Other", sameRider: false }), { rider_name: "Sample Other", same_rider: false });
  assert.deepEqual(resultChanges({ ...empty, code: "DQ", place: 3 }), { no_time_code: "DQ", time_seconds: null, time_text: "DQ", place: null });
});

test("a back number is never sized wider than its own box", () => {
  assert.equal(backNumberSize(220, "101"), "min(220px, 50.51cqw)");
  assert.equal(backNumberSize(220, "1"), "min(220px, 100.00cqw)");
  assert.equal(backNumberSize(56, "1234567890"), "min(56px, 15.15cqw)");
  assert.equal(backNumberSize(110, "A-12"), "min(110px, 30.12cqw)");
});

test("label paging", () => {
  assert.deepEqual(pages([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(pages([], 4), []);
  assert.equal(paperKey("nope"), "letter");
  assert.equal(paperKey("toString"), "letter");
  assert.equal(perSheet("letter", "4"), 4);
  assert.equal(perSheet("label4x6", "4"), 1);
  const e = (back_number, status = "confirmed") => ({ back_number, rider_name: "Sample Rider", status });
  assert.deepEqual(backNumbers([e("10"), e("2"), e("2"), e("5", "scratched"), e(null)]).map((x) => x.number), ["2", "10"]);
});

test("flyer carries the office line only over the rule's limit", () => {
  const cls = (name, officeFeeCents, pct = 25) => ({ name, entryFeeCents: 4000, officeFeeCents, rule: { name: "Sample rule", flyerOfficePct: pct } });
  const line = "More than {n}% of the entry fee goes to the office.";
  const r = requiredLines([cls("Open", 1100), cls("Youth", 1000), cls("Senior", 3000, null)], line);
  assert.deepEqual(r.office, ["More than 25% of the entry fee goes to the office. (Open)"]);
  assert.deepEqual(r.rules, ["Sample rule: Open, Youth, Senior"]);
  assert.equal(requiredLines([cls("Open", 1100)], "").officeLineBlank, true);
});

test("missing flyer facts are named, never filled in", () => {
  const all = { published: true, place: "Sample Arena", contact: "Sample Secretary", closesAt: "2027-01-01T00:00:00Z", groundRules: "Sample rules",
    classes: [{ name: "Open", entryFeeCents: 0, officeFeeCents: 0, rule: { name: "Sample rule", flyerOfficePct: null } }], officeLineBlank: false };
  assert.deepEqual(missingFacts(all), []);
  assert.deepEqual(missingFacts({ ...all, groundRules: " " }), ["Add the ground rules before you print."]);
});

// Expenses: CSV export layouts, CSV import, splits and the report totals.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cell, equalSplit, exportExpensesCsv, guessKind, importExpensesCsv, totals } from "../../lib/expense-csv.ts";

const rows = [
  { id: "aaaaaaaa-1", date: "2026-03-14", kind: "vet", cents: 12050, vendor: "Sample Vet Clinic", notes: "Spring shots", horses: [{ name: "Pepper", cents: 6025 }, { name: "Tuff", cents: 6025 }] },
  { id: "bbbbbbbb-2", date: "2026-03-20", kind: "feed", cents: 41250, vendor: 'Sample "Feed" Store', notes: null, horses: [] },
];

test("QuickBooks layout: Date, Description, Amount with money out negative", () => {
  const out = exportExpensesCsv(rows, "quickbooks").split("\r\n");
  assert.equal(out[0], "Date,Description,Amount");
  assert.equal(out[1], "03/14/2026,Sample Vet Clinic - Vet - Pepper and Tuff - Spring shots,-120.50");
  assert.equal(out[2], '03/20/2026,"Sample ""Feed"" Store - Feed",-412.50');
});

test("Xero layout has its own columns", () => {
  const out = exportExpensesCsv(rows, "xero").split("\r\n");
  assert.equal(out[0], "*Date,*Amount,Payee,Description,Reference,Check Number");
  assert.match(out[1], /^2026-03-14,-120\.50,Sample Vet Clinic,/);
});

test("full layout has one row per horse and imports back the same", () => {
  const csv = exportExpensesCsv(rows, "full");
  assert.equal(csv.trim().split("\r\n").length, 4);
  const back = importExpensesCsv(csv);
  assert.equal(back.problems.length, 0);
  assert.equal(back.layout, "spreadsheet");
  assert.deepEqual(back.rows.map((r) => [r.date, r.kind, r.horse, r.cents]), [
    ["2026-03-14", "vet", "Pepper", 6025], ["2026-03-14", "vet", "Tuff", 6025], ["2026-03-20", "feed", null, 41250]]);
});

test("a cell that starts like a formula is defanged", () => {
  assert.equal(cell("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(cell("a,b"), '"a,b"');
  assert.equal(cell(-5), "-5");
});

test("import reads a QuickBooks or bank file: any date style, minus signs, dollar signs, guessed category", () => {
  const r = importExpensesCsv("Date,Description,Amount\n3/14/2026,Sample Farrier Co reset,-$140.00\n2026-03-15,Hay and grain,(412.50)\n");
  assert.equal(r.layout, "QuickBooks or bank file");
  assert.deepEqual(r.rows.map((x) => [x.date, x.kind, x.cents]), [["2026-03-14", "farrier", 14000], ["2026-03-15", "feed", 41250]]);
});

test("import says which line is wrong and keeps the good ones", () => {
  const r = importExpensesCsv("Date,Amount,Payee\n2026-03-14,10.00,A\nnot a date,5,B\n2026-03-16,abc,C\n\n2026-03-17,7.5,D\n");
  assert.equal(r.rows.length, 2);
  assert.equal(r.problems.length, 2);
  assert.match(r.problems[0].message, /Line 3/);
  assert.match(r.problems[1].message, /Line 4/);
});

test("import without a date or amount column explains itself", () => {
  const r = importExpensesCsv("Name,Thing\nx,y\n");
  assert.equal(r.rows.length, 0);
  assert.match(r.problems[0].message, /Date column and an Amount column/);
});

test("import stops at 500 rows and says so", () => {
  const body = Array.from({ length: 520 }, (_, i) => `2026-01-01,1.00,V${i}`).join("\n");
  const r = importExpensesCsv(`Date,Amount,Payee\n${body}`);
  assert.equal(r.rows.length, 500);
  assert.equal(r.problems.length, 1);
});

test("guess the category", () => {
  assert.equal(guessKind("Vet"), "vet");
  assert.equal(guessKind("Shavings delivery"), "bedding");
  assert.equal(guessKind("Trailer tire"), "hauling");
  assert.equal(guessKind("Something else"), "other");
});

test("equal split adds back to the total exactly", () => {
  const s = equalSplit(10000, ["a", "b", "c"]);
  assert.deepEqual(s.map((x) => x.cents), [3334, 3333, 3333]);
  assert.equal(s.reduce((n, x) => n + x.cents, 0), 10000);
  assert.deepEqual(equalSplit(500, []), []);
});

test("report totals: by horse (splits count each part), category and month", () => {
  const t = totals([
    { date: "2026-03-14", kind: "vet", cents: 12000, animalId: null, splits: [{ animalId: "p", cents: 6000 }, { animalId: "t", cents: 6000 }] },
    { date: "2026-03-20", kind: "feed", cents: 40000, animalId: null, splits: [] },
    { date: "2026-04-02", kind: "vet", cents: 5000, animalId: "p", splits: [] },
  ]);
  assert.equal(t.all, 57000);
  assert.deepEqual(t.byHorse, [{ key: "", cents: 40000 }, { key: "p", cents: 11000 }, { key: "t", cents: 6000 }]);
  assert.deepEqual(t.byKind, [{ key: "feed", cents: 40000 }, { key: "vet", cents: 17000 }]);
  assert.deepEqual(t.byMonth, [{ key: "2026-03", cents: 52000 }, { key: "2026-04", cents: 5000 }]);
});

import { detailWords, reportCsv } from "../../lib/care-report.ts";

test("care report CSV: header, plain details, and spreadsheet formulas are defanged", () => {
  const csv = reportCsv([
    { date: "2026-04-06", area: "Vaccines", kind: "Vaccine", title: "West Nile", details: { product: "West Nile", lot: "WN2231", app_kind: "vaccine", cost: 85 }, provider: "Sample Vet Clinic", nextDue: "2027-04-06", expires: null, files: 0 },
    { date: "2026-04-07", area: "Health", kind: "Measurement", title: "=HYPERLINK(x)", details: { temp_f: 100.4, note: "calm, eating" }, provider: null, nextDue: null, expires: null, files: 2 },
  ]).split("\r\n");
  assert.equal(csv[0], "Date,Area,Type,Title,Details,Provider,Next due,Expires,Files");
  assert.equal(csv[1], "2026-04-06,Vaccines,Vaccine,West Nile,Product: West Nile; Lot: WN2231,Sample Vet Clinic,2027-04-06,,");
  assert.equal(csv[2], `2026-04-07,Health,Measurement,'=HYPERLINK(x),"Temp °F: 100.4; Note: calm, eating",,,,2`);
  assert.equal(detailWords({ a_b: "x", n: null, o: {} }), "A b: x");
});

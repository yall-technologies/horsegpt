// The stallion's season numbers, the breeding report and reading one back in.   node --test tests/unit/breeding-report.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { seasonSum } from "../../src/features/breeding-stallions/domain/season-sum.ts";
import { REPORT_LAYOUTS, csvCell, reportCsv, reportLayout, reportLines } from "../../src/features/breeding-stallions/domain/breeding-report.ts";
import { alreadyHere, parseReport, readDay, splitRows } from "../../src/features/breeding-stallions/domain/report-csv.ts";

const b = (status, extra = {}) => ({ mare_name: "Mare A", mare_registry_id: null, method: null, bred_dates: ["2026-04-02"], status, ...extra });
const read = (text, extra = {}) => parseReport(text, { season: 2026, maxLines: 50, today: "2026-12-01", ...extra });

test("season numbers leave out requests and cancelled bookings", () => {
  const s = seasonSum([b("in_foal"), b("open"), b("foaled", { fee_cents: 1000, fee_paid_cents: 400 }), b("lost"),
    b("bred"), b("booked", { bred_dates: [] }), b("cancelled"), b("booked", { booking_state: "waiting" })]);
  assert.deepEqual([s.booked, s.bred, s.inFoal, s.open, s.lost, s.foaled], [6, 5, 1, 1, 1, 1]);
  assert.equal(s.tookPct, 75);
  assert.equal(s.liveFoalPct, 33);
  assert.equal(s.owedCents, 600);
  assert.equal(s.paidCents, 400);
});

test("no percentages before any mare is checked", () => {
  const s = seasonSum([b("bred")]);
  assert.equal(s.tookPct, null);
  assert.equal(s.liveFoalPct, null);
});

test("report has one line a mare with every date", () => {
  const lines = reportLines([b("open"), b("in_foal", { bred_dates: ["2026-05-01"] }), b("booked", { mare_name: "Mare B", bred_dates: [] })]);
  assert.equal(lines.length, 1);
  assert.deepEqual([lines[0].first, lines[0].last, lines[0].times, lines[0].outcome], ["2026-04-02", "2026-05-01", "2", "In foal"]);
});

test("cells that look like formulas are made safe", () => {
  for (const start of ["=", "+", "-", "@"]) assert.equal(csvCell(`${start}1`), `'${start}1`);
  assert.equal(csvCell('=A("x"),2'), '"\'=A(""x""),2"');
  assert.equal(csvCell("Plain"), "Plain");
});

test("layouts pick the columns", () => {
  assert.equal(REPORT_LAYOUTS.length, 3);
  assert.equal(reportLayout("nope").key, "all");
  assert.equal(reportCsv(reportLines([b("bred")]), reportLayout("dates")),
    "Mare,Registration number,First breeding date,Last breeding date\r\nMare A,,2026-04-02,2026-04-02\r\n");
});

test("quotes, commas and line breaks inside cells", () => {
  const rows = splitRows('Mare,Reg\r\n"Smith, ""Dot""","1\n2"\r\n\r\nB,3\r\n');
  assert.deepEqual(rows.map((r) => r.cells), [["Mare", "Reg"], ['Smith, "Dot"', "1\n2"], ["B", "3"]]);
  assert.equal(rows[2].line, 5);
});

test("tabs from a spreadsheet paste", () => {
  const r = read("Mare Name\tReg No\tDate\nDot, the mare\t55\t4/2/26");
  assert.deepEqual([r.mares[0].mare, r.mares[0].registration, r.mares[0].dates, r.mares[0].status], ["Dot, the mare", "55", ["2026-04-02"], "bred"]);
});

test("dates in the usual ways", () => {
  assert.equal(readDay("04/02/2026"), "2026-04-02");
  assert.equal(readDay("2026-04-02"), "2026-04-02");
  assert.equal(readDay("2/30/2026"), null);
  assert.equal(readDay("April"), null);
});

test("our own download reads back", () => {
  const made = reportCsv(reportLines([b("in_foal", { mare_name: "=Dot", method: "frozen" })]), reportLayout("all"));
  const [m] = read(made).mares;
  assert.deepEqual([m.mare, m.method, m.status, m.season], ["=Dot", "frozen", "in_foal", 2026]);
});

test("rows for the same mare and season join up", () => {
  const r = read("mare,date,result\nDot,2026-04-02,\nDot,2026-04-23,in foal\nDot,2025-04-01,open");
  assert.equal(r.mares.length, 2);
  assert.deepEqual([r.mares[0].dates.length, r.mares[0].status], [2, "in_foal"]);
});

test("lines that can't be read say why", () => {
  const r = read("mare,first date,method,result\n,2026-04-02,,\nA,soon,,\nB,,carrier pigeon,\nC,,,maybe\nD,2027-01-01,,\nE,,,");
  assert.equal(r.problems.length, 5);
  assert.deepEqual([r.mares.length, r.mares[0].status, r.mares[0].season], [1, "booked", 2026]);
});

test("no Mare heading, nothing to read, or too long", () => {
  assert.match(read("name,date\nA,2026-04-02").problem, /Mare/);
  assert.match(read("  \n").problem, /nothing/);
  assert.match(read("mare\nA\nB", { maxLines: 1 }).problem, /more than 1/);
});

test("already here matches number or name within the season", () => {
  const [m] = read("mare,registration,date\nDot,AB1,2026-04-02").mares;
  assert.equal(alreadyHere(m, [{ season_year: 2026, mare_name: "Other", mare_registry_id: "ab1" }]), true);
  assert.equal(alreadyHere(m, [{ season_year: 2026, mare_name: "dot", mare_registry_id: null }]), true);
  assert.equal(alreadyHere(m, [{ season_year: 2025, mare_name: "Dot", mare_registry_id: "AB1" }]), false);
});

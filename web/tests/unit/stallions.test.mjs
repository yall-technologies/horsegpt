// Unit tests for the stallion directory and incentive logic (lib/incentives.ts).
//   node --test tests/unit/stallions.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  amountLabel, daysBetween, daysLeftLabel, groupPrograms, mergeStallions, nameKey, nextDeadline, nominationYear, parseAmount,
  parseDueDate, parseFoalYear, parseYearRange, priceBars, programSlug, relevantSireYear, sortFees, stallionHref, verdictText,
} from "../../lib/incentives.ts";

test("parseAmount reads messy money text", () => {
  assert.equal(parseAmount("$1,500"), 1500);
  assert.equal(parseAmount("1500.50 USD"), 1500.5);
  assert.equal(parseAmount(" $ 250 late fee"), 250);
  assert.equal(parseAmount("$1,000 - $1,500"), 1000);
  assert.equal(parseAmount("$2.5k"), 2500);
  assert.equal(parseAmount("Free"), 0);
  assert.equal(parseAmount("$0"), 0);
  assert.equal(parseAmount("TBA"), null);
  assert.equal(parseAmount(""), null);
  assert.equal(parseAmount(null), null);
  assert.equal(parseAmount(750), 750);
});

test("amountLabel tidies clean amounts and keeps the program's words otherwise", () => {
  assert.equal(amountLabel("1500"), "$1,500");
  assert.equal(amountLabel("$1,500.00"), "$1,500");
  assert.equal(amountLabel("$1,000 - $1,500"), "$1,000 - $1,500");
  assert.equal(amountLabel("free"), "No fee");
  assert.equal(amountLabel("Call the office"), "Call the office");
  assert.equal(amountLabel(""), null);
});

test("parseYearRange reads single years and seasons", () => {
  assert.deepEqual(parseYearRange("2025-26"), { from: 2025, to: 2026 });
  assert.deepEqual(parseYearRange("2019-2026"), { from: 2019, to: 2026 });
  assert.deepEqual(parseYearRange("2025/2026"), { from: 2025, to: 2026 });
  assert.deepEqual(parseYearRange("2024"), { from: 2024, to: 2024 });
  assert.deepEqual(parseYearRange(2023), { from: 2023, to: 2023 });
  assert.equal(parseYearRange("n/a"), null);
});

test("parseDueDate reads ISO, US numeric and month-name dates", () => {
  assert.equal(parseDueDate("2026-02-01"), "2026-02-01");
  assert.equal(parseDueDate("Feb 1, 2026"), "2026-02-01");
  assert.equal(parseDueDate("February 1st 2026"), "2026-02-01");
  assert.equal(parseDueDate("Postmarked by Sept. 15, 2026"), "2026-09-15");
  assert.equal(parseDueDate("2/1/2026"), "2026-02-01");
  assert.equal(parseDueDate("02/01/26"), "2026-02-01");
  assert.equal(parseDueDate("Feb 30, 2026"), null);
  assert.equal(parseDueDate("TBA"), null);
  assert.equal(parseDueDate(""), null);
});

test("parseDueDate without a year takes it from the fee row's season", () => {
  assert.equal(parseDueDate("Feb 1", "2025-26"), "2026-02-01");
  assert.equal(parseDueDate("Oct 15", "2025-26"), "2025-10-15");
  assert.equal(parseDueDate("Dec 31", "2026"), "2026-12-31");
  assert.equal(parseDueDate("Dec 31", null), null);
});

test("daysBetween and daysLeftLabel", () => {
  assert.equal(daysBetween("2026-12-16", "2027-02-01"), 47);
  assert.equal(daysBetween("2026-12-16", "2026-12-16"), 0);
  assert.equal(daysBetween("2026-12-16", "2026-12-01"), -15);
  assert.equal(daysLeftLabel(0), "Due today");
  assert.equal(daysLeftLabel(1), "1 day left");
  assert.equal(daysLeftLabel(47), "47 days left");
  assert.equal(daysLeftLabel(-1), "Passed yesterday");
  assert.equal(daysLeftLabel(-15), "Passed 15 days ago");
});

const FEES = [
  { year: "2027", item: "Late foal nomination", amount: "$2,500", due_date: "Jun 1, 2027" },
  { year: "2027", item: "Stallion enrollment", amount: "$1,500", due_date: "2027-03-01" },
  { year: "2026-27", item: "Foal nomination", amount: "1500", due_date: "Feb 1" },
  { year: "2026", item: "Yearling payment", amount: "TBA", due_date: "TBA" },
  { year: "2026", item: "Early stallion enrollment", amount: "$1,000", due_date: "12/31/2026" },
];

test("sortFees orders by due date, marks past ones and flags the next", () => {
  const s = sortFees(FEES, "2027-01-10");
  assert.deepEqual(s.map((f) => f.item), ["Early stallion enrollment", "Foal nomination", "Stallion enrollment", "Late foal nomination", "Yearling payment"]);
  assert.equal(s[0].past, true);
  assert.equal(s[1].due, "2027-02-01");
  assert.equal(s[1].next, true);
  assert.equal(s[1].days, 22);
  assert.equal(s.filter((f) => f.next).length, 1);
  assert.equal(s[4].due, null);
  assert.equal(s[4].past, false);
  assert.equal(s[1].amountText, "$1,500");
});

test("nextDeadline picks the next upcoming one, preferring foal nominations when asked", () => {
  assert.equal(nextDeadline(FEES, "2027-01-10")?.item, "Foal nomination");
  assert.equal(nextDeadline(FEES, "2027-02-02")?.item, "Stallion enrollment");
  assert.equal(nextDeadline(FEES, "2027-02-02", /foal|nominat/i)?.item, "Late foal nomination");
  assert.equal(nextDeadline(FEES, "2028-01-01"), null);
  assert.equal(nextDeadline([], "2026-01-01"), null);
});

const ROW = { program: "Royal Crown", discipline: "barrel", sire_enrolled: true, sire_years: ["2021", "2022", "2023"], foal_nominated: true,
  nomination_year: "2024", payouts_count: 3, payouts_total: 4200, verdict: "eligible", note: null, source_url: "https://example.test/royal-crown" };

test("verdictText says it in plain words", () => {
  assert.equal(verdictText(ROW, 2024).line, "Eligible: sire enrolled for 2023, foal nominated 2024");
  const s = verdictText({ ...ROW, verdict: "sire_enrolled", foal_nominated: false, nomination_year: null }, 2024, { due: "2026-02-01", amountText: "$1,500" });
  assert.equal(s.line, "Sire enrolled for 2023, foal not nominated yet: next deadline Feb 1, 2026, fee $1,500");
  assert.equal(s.tone, "warn");
  assert.match(verdictText({ ...ROW, verdict: "sire_enrolled" }, 2024, null).line, /no upcoming deadline listed/);
  const n = verdictText({ ...ROW, verdict: "not_enrolled", sire_enrolled: false, sire_years: [] }, 2024);
  assert.equal(n.title, "Not enrolled");
  assert.equal(n.line, "Not enrolled: the sire isn't listed for 2023 or 2024");
  assert.equal(verdictText({ ...ROW, verdict: "weird" }, null).line, "Not enrolled");
});

test("relevantSireYear prefers the breeding year, then the foal year, then the latest", () => {
  assert.equal(relevantSireYear(["2021", "2023", "2024"], 2024), "2023");
  assert.equal(relevantSireYear(["2024"], 2024), "2024");
  assert.equal(relevantSireYear(["2019-2026"], 2024), "2023");
  assert.equal(relevantSireYear(["2018", "2020"], 2024), "2020");
  assert.equal(relevantSireYear([], 2024), null);
});

test("nominationYear and parseFoalYear", () => {
  assert.equal(nominationYear({ nomination_year: "2025-26" }, 2024), 2025);
  assert.equal(nominationYear({ nomination_year: null }, 2024), 2024);
  assert.equal(parseFoalYear("2024", new Date("2026-12-16")), 2024);
  assert.equal(parseFoalYear("2028", new Date("2026-12-16")), null);
  assert.equal(parseFoalYear("abc"), null);
  assert.equal(parseFoalYear(""), null);
});

test("groupPrograms groups by discipline and sorts by stallion count", () => {
  const g = groupPrograms([
    { program: "Pink Buckle", discipline: "barrel", stallion_count: 210 },
    { program: "Riata Buckle", discipline: "roping", stallion_count: 90 },
    { program: "Royal Crown", discipline: "barrel", stallion_count: 450 },
    { program: "Mystery", discipline: null, stallion_count: 1 },
  ]);
  assert.deepEqual(g.map((x) => x.discipline), ["barrel", "roping", "other"]);
  assert.deepEqual(g[0].programs.map((p) => p.program), ["Royal Crown", "Pink Buckle"]);
});

test("names, slugs and links", () => {
  assert.equal(nameKey("  Sample   Lone   Creek "), "SAMPLE LONE CREEK");
  assert.equal(stallionHref("sample lone creek"), "/stallions/SAMPLE%20LONE%20CREEK");
  assert.equal(programSlug("WPRA Pro Elite Sire Incentive (PESI)"), "wpra-pro-elite-sire-incentive-pesi");
});

test("mergeStallions joins member and registry stallions on upper(name)", () => {
  const members = [
    { animal_id: "a1", name: "Sample Lone Creek", fee_cents: 250000, fee_year: 2027, methods: ["cooled"], incentives: ["Royal Crown"], state: "TX" },
    { animal_id: "a2", name: "Sample Stud", fee_cents: null, fee_year: null, methods: ["live_cover"], incentives: null, state: "OK" },
  ];
  const registry = [
    { stallion: "SAMPLE LONE CREEK", programs: ["Royal Crown", "Pink Buckle", "Future Fortunes"], years: "2015-2026", program_count: 3 },
    { stallion: "SAMPLE HIGH DRIFTER", programs: ["Future Fortunes"], years: "2012-2025", program_count: 1 },
  ];
  const m = mergeStallions(members, registry);
  assert.deepEqual(m.map((c) => c.key), ["SAMPLE LONE CREEK", "SAMPLE STUD", "SAMPLE HIGH DRIFTER"]);
  assert.equal(m[0].member?.animal_id, "a1");
  assert.equal(m[0].registry?.years, "2015-2026");
  assert.equal(m[0].programCount, 3);
  assert.deepEqual(new Set(m[0].programs), new Set(["Royal Crown", "Pink Buckle", "Future Fortunes"]));
  assert.equal(m[2].member, null);
});

test("priceBars scales bars to the highest median", () => {
  const b = priceBars([{ year: 2025, median_price: 20000, sold: 4 }, { year: 2023, median_price: 10000, sold: 2 }, { year: 2024, median_price: null, sold: 0 }]);
  assert.deepEqual(b.map((x) => x.year), [2023, 2024, 2025]);
  assert.deepEqual(b.map((x) => x.pct), [50, 0, 100]);
});

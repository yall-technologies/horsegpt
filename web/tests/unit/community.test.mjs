// Unit tests for results sheets (CSV reading and column mapping) and the community records rules.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicateLines, guessMapping, mapRows, parseCsv, parseDate, parseMoney, parsePlace, parseTime, sheetTotals } from "../../lib/csv-results.ts";
import { claimRule, claimSteps, canAppeal, countsForSire, rollupSire, statusLabel, trustOfResult, toVoting } from "../../lib/community-core.ts";

const SHEET = `﻿Place,Horse Name,Rider,Owner,Time,Div,Payout,Class
1,Sample Fast Mare,Sample Rider A,Sample Ranch,15.234,1D,"$1,250.00",Open 4D
2,"SAMPLE RUSTY DRIFTER, JR",Sample Rider B,,15.301,1D,$900,Open 4D
T-3,Sample Bay Gelding,Sample Rider C,,15.402,1D,450.5,Open 4D
,,,,,,,
NT,Sample Gray Mare,Sample Rider D,,NT,,,Open 4D
4,Sample Dun,Sample Rider E,,fast,2D,abc,Open 4D
`;

test("parseCsv handles BOM, quotes with commas, blank lines and short rows", () => {
  const t = parseCsv(SHEET);
  assert.equal(t.delimiter, ",");
  assert.deepEqual(t.headers, ["Place", "Horse Name", "Rider", "Owner", "Time", "Div", "Payout", "Class"]);
  assert.equal(t.rows.length, 5);
  assert.equal(t.rows[1][1], "SAMPLE RUSTY DRIFTER, JR");
  assert.equal(t.rows[0][6], "$1,250.00");
});

test("parseCsv reads semicolons, tabs, CRLF and doubled quotes", () => {
  const semi = parseCsv('Horse;Place\r\n"Say ""Ho"" Again";1\r\n');
  assert.equal(semi.delimiter, ";");
  assert.equal(semi.rows[0][0], 'Say "Ho" Again');
  const tab = parseCsv("Horse\tTime\nA\t15.1\n");
  assert.equal(tab.delimiter, "\t");
  assert.deepEqual(tab.rows[0], ["A", "15.1"]);
});

test("guessMapping picks each column once, exact words first", () => {
  const m = guessMapping(["Place", "Horse Name", "Rider", "Owner", "Time", "Div", "Payout", "Class"]);
  assert.deepEqual(m, { horse: 1, rider: 2, owner: 3, place: 0, time: 4, money: 6, class: 7, division: 5 });
  const m2 = guessMapping(["Contestant", "Horse", "Sire Name", "Dam Name", "Reg #", "Run Date", "Earnings"]);
  assert.equal(m2.rider, 0);
  assert.equal(m2.horse, 1);
  assert.equal(m2.sire, 2);
  assert.equal(m2.dam, 3);
  assert.equal(m2.reg_no, 4);
  assert.equal(m2.date, 5);
  assert.equal(m2.money, 6);
  assert.equal(guessMapping(["Foo", "Bar"]).horse, undefined);
});

test("value readers", () => {
  assert.equal(parseMoney("$1,250.00"), 1250);
  assert.equal(parseMoney(""), null);
  assert.ok(Number.isNaN(parseMoney("abc")));
  assert.deepEqual(parsePlace("T-3"), { place: 3, tie: true, note: null });
  assert.deepEqual(parsePlace("2nd"), { place: 2, tie: false, note: null });
  assert.deepEqual(parsePlace("NT"), { place: null, tie: false, note: "NT" });
  assert.equal(parsePlace("first"), null);
  assert.deepEqual(parseTime("15.234"), { time: "15.234", ok: true });
  assert.equal(parseTime("fast").ok, false);
  assert.equal(parseDate("3/14/2026"), "2026-03-14");
  assert.equal(parseDate("03/14/26"), "2026-03-14");
  assert.equal(parseDate("2026-03-14"), "2026-03-14");
  assert.equal(parseDate("14-Mar-2026"), "2026-03-14");
  assert.equal(parseDate("Mar 14, 2026"), "2026-03-14");
  assert.equal(parseDate("2/30/2026"), null);
});

test("mapRows uses the form's event and date, and lists problems by sheet line", () => {
  const t = parseCsv(SHEET);
  const r = mapRows(t, guessMapping(t.headers), { event: "Sample Winter Series", date: "2026-01-10" });
  assert.equal(r.rows.length, 5);
  assert.deepEqual(r.skipped, []);
  const first = r.rows[0];
  assert.equal(first.line, 2);
  assert.equal(first.horse, "SAMPLE FAST MARE");
  assert.equal(first.money, 1250);
  assert.equal(first.event, "Sample Winter Series");
  assert.equal(first.date, "2026-01-10");
  assert.equal(r.rows[2].tie, true);
  assert.equal(r.rows[2].money, 450.5);
  assert.equal(r.rows[3].place, null);
  const bad = r.problems.map((p) => `${p.line}:${p.field}`);
  assert.deepEqual(bad, ["7:time", "7:money"]);
  assert.deepEqual(sheetTotals(r.rows), { rows: 5, horses: 5, money: 2600.5, paid: 3 });
});

test("mapRows without event or date says so", () => {
  const t = parseCsv("Horse,Place\nA,1\n");
  const r = mapRows(t, { horse: 0, place: 1 });
  assert.deepEqual(r.problems.map((p) => p.field), ["event", "date"]);
});

test("duplicateLines finds a row pasted twice", () => {
  const t = parseCsv("Horse,Place,Time\nA,1,15.1\nB,2,15.2\nA,1,15.1\n");
  const r = mapRows(t, guessMapping(t.headers), { event: "X", date: "2026-01-01" });
  assert.deepEqual(duplicateLines(r.rows), [4]);
});

test("trust from source, and claim rules by field", () => {
  assert.equal(trustOfResult({ source: { kind: "registry", label: "" }, status: "official" }), 3);
  assert.equal(trustOfResult({ source: { kind: "report", label: "" }, status: "from-upload" }), 4);
  assert.equal(trustOfResult({ source: { kind: "upload", label: "" }, status: "added-by-rider" }), 5);
  assert.equal(trustOfResult({ source: { kind: "upload", label: "" }, status: "official", trust: 2 }), 2);
  const now = new Date("2026-12-16T12:00:00Z");
  const fresh = claimRule("placing", "2026-12-01", false, now);
  assert.equal(fresh.open, true);
  assert.equal(fresh.deadline, "2026-12-31");
  const late = claimRule("money", "2026-10-01", false, now);
  assert.equal(late.open, false);
  assert.equal(late.evidenceRequired, true);
  assert.equal(claimRule("rider", "2026-10-01", false, now).open, true);
  assert.deepEqual([claimRule("not_me", null, true, now).open, claimRule("not_me", null, true, now).evidenceRequired], [true, false]);
  assert.equal(claimRule("sire", "2001-01-01", true, now).deadline, null);
  assert.equal(claimRule("time", "2001-01-01", true, now).evidenceRequired, true);
});

test("status words and tracker steps", () => {
  assert.equal(statusLabel("disputed"), "Disputed: evidence under review");
  assert.equal(statusLabel("pending", { officialOn: "2027-01-02" }), "Pending: official Jan 2 unless disputed");
  assert.equal(statusLabel("corrected", { was: "3rd", now: "2nd" }), "Corrected: was 3rd, now 2nd");
  assert.deepEqual(claimSteps("in_review").map((s) => s.state), ["done", "now", "next"]);
  assert.deepEqual(claimSteps("corrected").map((s) => s.state), ["done", "done", "done"]);
  assert.equal(claimSteps("appealed").at(-1).state, "now");
  assert.equal(canAppeal("upheld", "2026-12-10T00:00:00Z", false, new Date("2026-12-16T00:00:00Z")), true);
  assert.equal(canAppeal("upheld", "2026-11-10T00:00:00Z", false, new Date("2026-12-16T00:00:00Z")), false);
  assert.equal(canAppeal("in_review", null, false), false);
  assert.deepEqual(toVoting({ rights: "new", accepted: 4, accountDays: 20 }), { days: 0, items: 6 });
  assert.equal(toVoting({ rights: "voter", accepted: 0, accountDays: 0 }), null);
});

test("sire roll-up counts only T4+ parentage and results, and keeps disputed rows out", () => {
  const base = { recordId: null, foalYear: 2018, dam: "D", discipline: "Barrels", division: "1D", status: "official", fromMember: false };
  const rows = [
    { ...base, horse: "A", parentageTrust: 1, event: "E1", date: "2025-05-01", place: 1, money: 1000, trust: 3, source: "Published results" },
    { ...base, horse: "A", parentageTrust: 1, event: "E2", date: "2026-05-01", place: 2, money: 500, trust: 4, source: "Member photo", fromMember: true, status: "pending" },
    { ...base, horse: "B", parentageTrust: 2, event: "E1", date: "2025-05-01", place: null, money: null, trust: 3, source: "Published results" },
    { ...base, horse: "C", parentageTrust: 5, event: "E1", date: "2025-05-01", place: 3, money: 300, trust: 3, source: "Published results" },
    { ...base, horse: "D", parentageTrust: 3, event: "E3", date: "2026-06-01", place: 1, money: 800, trust: 5, source: "Typed in" },
    { ...base, horse: "E", parentageTrust: 3, event: "E3", date: "2026-06-01", place: 1, money: 700, trust: 3, source: "Published results", status: "disputed" },
  ];
  assert.equal(countsForSire(rows[3]), false);
  const r = rollupSire(rows);
  assert.equal(r.offspring.value, 2);
  assert.equal(r.earners.value, 1);
  assert.equal(r.money.value, 1500);
  assert.equal(r.average, 1500);
  assert.equal(r.runs.value, 3);
  assert.equal(r.money.trust[3], 1);
  assert.equal(r.money.trust[4], 1);
  assert.equal(r.money.fromMembers, 1);
  assert.equal(r.money.pending, 1);
  assert.equal(r.notCounted.horses, 3);
  assert.equal(r.notCounted.results, 3);
  assert.equal(r.top[0].horse, "A");
  assert.equal(r.top[0].best, 3);
  const y = rollupSire(rows, { year: "2026" });
  assert.equal(y.money.value, 500);
  assert.deepEqual(r.years, ["2026", "2025"]);
});

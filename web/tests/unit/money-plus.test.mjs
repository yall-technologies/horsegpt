// Money extras: month compare, budgets, profit or loss, recurring bills, mileage and Schedule F lines.
import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, budgetRows, changeWords, compareMonths, horseByMonth, horseProfit, monthRows, parseBudgets, parseRecurring, roiPercent } from "../../lib/money-plus.ts";
import { equalSplit } from "../../lib/expense-csv.ts";
import { MILEAGE_RATE_CENTS_2026, SCHEDULE_F, KIND_TO_LINE, mileageCents, mileageNotes, parseMileage, scheduleFCsv, scheduleFSummary } from "../../lib/schedule-f.ts";

const ex = (date, kind, cents, animalId = null, splits = []) => ({ date, kind, cents, animalId, splits });

test("addMonths crosses year ends", () => {
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-03", -12), "2025-03");
});

test("compare this month, last month, same month last year and year to date", () => {
  const rows = [ex("2026-12-02", "vet", 10000, "a"), ex("2026-11-10", "vet", 5000, "a"), ex("2025-12-05", "feed", 2000, "b"), ex("2026-06-01", "feed", 3000, "b"),
    ex("2026-12-09", "farrier", 9000, null, [{ animalId: "a", cents: 4500 }, { animalId: "b", cents: 4500 }])];
  const c = compareMonths(rows, "2026-12");
  assert.equal(c.thisMonth.all, 19000);
  assert.equal(c.lastMonth.all, 5000);
  assert.equal(c.sameLastYear.all, 2000);
  assert.equal(c.ytd.all, 27000);
  assert.equal(c.thisMonth.byHorse.get("a"), 14500);
  assert.equal(c.thisMonth.byHorse.get("b"), 4500);
});

test("change words", () => {
  assert.equal(changeWords(150, 100), "up 50%");
  assert.equal(changeWords(50, 100), "down 50%");
  assert.equal(changeWords(5, 0), "nothing to compare");
  assert.equal(changeWords(100, 100), "same");
});

test("cost per horse per month", () => {
  const m = horseByMonth([ex("2026-11-02", "vet", 100, "a"), ex("2026-12-02", "vet", 300, "a"), ex("2026-12-03", "feed", 50)], ["2026-11", "2026-12"]);
  assert.equal(m.get("a").get("2026-12"), 300);
  assert.equal(m.get("").get("2026-12"), 50);
});

test("budgets show over, near and under", () => {
  const rows = budgetRows(new Map([["vet", 12000], ["feed", 9500], ["board", 1000]]), { vet: 10000, feed: 10000, board: 50000, fuel: 0 });
  assert.deepEqual(rows.map((r) => [r.kind, r.state, r.diff]), [["vet", "over", -2000], ["feed", "near", 500], ["board", "under", 49000]]);
  assert.deepEqual(parseBudgets('{"vet":100.4,"x":-1,"y":"z"}'), { vet: 100 });
  assert.deepEqual(parseBudgets("not json"), {});
});

test("profit or loss never invents winnings", () => {
  const none = horseProfit(100000, { winnings: null, board: 0, other: 0 });
  assert.equal(none.hasWinnings, false);
  assert.equal(none.net, -100000);
  const some = horseProfit(100000, { winnings: 250000, board: 20000, other: 0 });
  assert.equal(some.net, 170000);
  assert.equal(roiPercent(some.net, 100000), 170);
  assert.equal(roiPercent(5, 0), null);
});

test("recurring bills make the month once", () => {
  const t = [{ id: "r1", label: "Insurance", kind: "insurance", cents: 10001, vendor: "Acme", day: 31, horses: ["a", "b"] }];
  const first = monthRows(t, "2026-02", [], equalSplit);
  assert.equal(first.length, 1);
  assert.equal(first[0].date, "2026-02-28");
  assert.deepEqual(first[0].horses.map((h) => h.cents), [5001, 5000]);
  assert.equal(monthRows(t, "2026-02", [first[0].notes], equalSplit).length, 0);
  assert.equal(monthRows(t, "2026-03", [first[0].notes], equalSplit).length, 1);
  assert.equal(parseRecurring('[{"id":"x","kind":"board","cents":5,"day":1},{"bad":1}]').length, 1);
});

test("mileage: IRS 2026 business rate is 72.5 cents, trips are saved in words and read back", () => {
  assert.equal(MILEAGE_RATE_CENTS_2026, 72.5);
  assert.equal(mileageCents(120, 72.5), 8700);
  const n = mileageNotes({ miles: 120, rateCents: 72.5, route: "Barn to show" });
  assert.deepEqual(parseMileage(n), { miles: 120, rateCents: 72.5 });
  assert.equal(parseMileage("Spring shots"), null);
});

test("Schedule F: line numbers match the IRS form and every kind has a line", () => {
  assert.deepEqual([SCHEDULE_F.feed.line, SCHEDULE_F.vet.line, SCHEDULE_F.car.line, SCHEDULE_F.fuel.line, SCHEDULE_F.insurance.line, SCHEDULE_F.freight.line, SCHEDULE_F.labor.line, SCHEDULE_F.supplies.line, SCHEDULE_F.other.line],
    ["16", "31", "10", "19", "20", "18", "22", "28", "32"]);
  for (const k of ["vet", "farrier", "dental", "feed", "supplements", "bedding", "board", "training", "entries", "fuel", "hauling", "equipment", "insurance", "breeding", "staff", "other"]) assert.ok(SCHEDULE_F[KIND_TO_LINE[k]], k);
});

test("Schedule F summary groups by line, puts mileage on line 10 and explains line 32", () => {
  const s = scheduleFSummary([{ kind: "vet", vendor: "Clinic", cents: 10000 }, { kind: "dental", vendor: null, cents: 5000 }, { kind: "hauling", vendor: "Mileage", cents: 8700 },
    { kind: "farrier", vendor: null, cents: 3000 }, { kind: "entries", vendor: null, cents: 2000 }, { kind: "feed", vendor: null, cents: 700 }]);
  assert.deepEqual(s.lines.map((l) => [l.line, l.cents]), [["10", 8700], ["16", 700], ["31", 15000], ["32", 5000]]);
  assert.equal(s.total, 29400);
  const csv = scheduleFCsv("2026", s);
  assert.match(csv, /^Schedule F line,Name,What is in it,Amount/);
  assert.match(csv, /Farrier 30\.00; Entry fees 20\.00/);
});

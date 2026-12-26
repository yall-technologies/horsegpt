// The records rules of the results app: filters, form, money splits, compare, rounds and the spreadsheet (made-up names).
import { test } from "node:test";
import assert from "node:assert/strict";
const D = "../../src/features/results-standings/domain";
const { applyView, readView, viewChoices, viewQuery } = await import(`${D}/line-view.ts`);
const { lastRuns, ratesOf, percent } = await import(`${D}/form.ts`);
const { moneyByMonth, moneyBySport, latestYear } = await import(`${D}/money-by.ts`);
const { heldOf } = await import(`${D}/held.ts`);
const { linesCsv, fileNameOf } = await import(`${D}/lines-csv.ts`);
const { headToHead } = await import(`${D}/compare.ts`);
const { roundsOf, whatItTook } = await import(`${D}/event-depth.ts`);

const line = (more = {}) => ({
  event_date: "2024-05-04", event_name: "Sample Show", event_src: "barrel", event_ref: "1", city: null, state: null, class_name: "Open", discipline: "Barrel racing", go_round: null,
  place: "1", time_sec: 15.1, score: null, money: 100, horse: "SAMPLE MOUNT", rider: "Sample Rider", source_label: "SGP", source_url: null, ...more,
});
const slow = line({ event_date: "2024-06-01", event_ref: "2", place: "4", time_sec: 16.2, money: null });
const noTime = line({ event_date: "2025-01-10", event_ref: "3", place: "No time", time_sec: 14.2, money: null });
const out = line({ event_date: "2025-02-01", event_ref: "4", place: "Out", time_sec: null, money: null });
const poles = line({ event_date: "2023-07-01", event_ref: "5", discipline: "Poles", place: "2", time_sec: 21.4, money: 50, source_label: null });
const ALL = [line(), slow, noTime, out, poles];

test("a view comes from the address, drops what fits nothing here, and goes back to the same address", () => {
  const c = viewChoices(ALL);
  assert.deepEqual(c, { sports: ["Barrel racing", "Poles"], years: ["2025", "2024", "2023"] });
  assert.equal(viewQuery(readView({ sport: "Poles", year: "2023", show: "paid", sort: "money" }, c)), "sport=Poles&year=2023&show=paid&sort=money");
  assert.equal(viewQuery(readView({ sport: "Curling", year: "1999", show: "toString", sort: "constructor" }, c)), "");
  assert.equal(readView({ sort: "fastest" }, c).sort, "newest", "times of two sports are never put in one order");
});

test("fastest first never leads with a clock reading that didn't count", () => {
  const v = readView({ sport: "Barrel racing", sort: "fastest" }, viewChoices(ALL));
  assert.deepEqual(applyView(ALL, v).map((l) => l.event_ref), ["1", "2", "4", "3"]);
  assert.deepEqual(applyView(ALL, { ...v, sport: null, show: "paid", sort: "oldest" }).map((l) => l.event_ref), ["5", "1"]);
  assert.deepEqual(applyView(ALL, { ...v, sport: null, show: "won", sort: "place" }).map((l) => l.event_ref), ["1"]);
});

test("form counts a run in two classes once, with its best place and all its money, and leaves scratches out", () => {
  const youth = line({ class_name: "Youth", place: "3", money: 40 });
  const runs = lastRuns([...ALL, youth], 3);
  assert.deepEqual(runs.map((r) => [r.line.event_ref, r.place, r.money]), [["3", null, 0], ["2", 4, 0], ["1", 1, 140]]);
  assert.deepEqual(ratesOf([...ALL, youth]), { runs: 4, won: 1, paid: 2, money: 190 });
  assert.deepEqual([percent(1, 3), percent(0, 0)], [33, null]);
});

test("money by sport and by month adds up to the lines", () => {
  assert.deepEqual(moneyBySport(ALL), [{ name: "Barrel racing", money: 100, results: 4 }, { name: "Poles", money: 50, results: 1 }]);
  assert.deepEqual(moneyByMonth(ALL, "2024"), [{ name: "05", money: 100, results: 1 }, { name: "06", money: 0, results: 1 }]);
  assert.deepEqual([latestYear(ALL), latestYear([])], ["2025", null]);
});

test("the page can say since when and from where", () => {
  assert.deepEqual(heldOf(ALL), { since: "2023-07-01", until: "2025-02-01", sources: [{ name: "SGP", results: 4 }, { name: "Published results", results: 1 }] });
  assert.deepEqual(heldOf([]), { since: null, until: null, sources: [] });
});

test("the spreadsheet never runs a name as a formula", () => {
  const csv = linesCsv([line({ horse: "=SUM(A1)", event_name: 'Big, "Sample" Show' })]);
  assert.match(csv, /,'=SUM\(A1\),/);
  assert.match(csv, /"Big, ""Sample"" Show"/);
  assert.equal(fileNameOf("Sample's Quick Dash!"), "sample-s-quick-dash-results.csv");
});

test("head to head goes by the source's places, and says nothing when divisions disagree", () => {
  const h = headToHead([line(), line({ event_ref: "7", place: "2" }), line({ event_ref: "8", place: "No time" })],
    [line({ place: "3", time_sec: 15.4 }), line({ event_ref: "7", place: "1", time_sec: 16.9 }), line({ event_ref: "8", place: "9" }), line({ event_ref: "9" })]);
  assert.deepEqual([h.meetings.length, h.a, h.b], [3, 1, 1]);
});

test("rounds add up only when every round has a time that counts", () => {
  const round = (rider, go_round, time_sec, place = "1") => line({ rider, horse: null, go_round, time_sec, place });
  const [t] = roundsOf([round("A", "1", 15.1), round("A", "2", 15.3), round("B", "2", 14.9), round("B", "1", 15.2), round("C", "1", 14.8), round("C", "2", 14.7, "No time"), round("D", "Average", 30)]);
  assert.deepEqual(t.rows.map((r) => [r.rider, r.total?.toFixed(3) ?? null, r.clean]), [["B", "30.100", 2], ["A", "30.400", 2], ["C", null, 1]]);
  assert.deepEqual(roundsOf([round("A", "1", 15.1)]), []);
});

test("what it took names the winner's time and the slowest check", () => {
  assert.deepEqual(whatItTook([["Open", [line(), line({ place: "5", time_sec: 15.9, money: 20 }), line({ place: "6", time_sec: 16, money: null })]], ["Scores", [line({ time_sec: null, score: 80 })]]]),
    [{ group: "Open", win: 15.1, check: 15.9, paid: 2 }]);
});

test("a place is read however the source wrote it", async () => {
  const { placeNumber } = await import(`${D}/lines.ts`);
  assert.deepEqual(["3", "3rd", "3rd 99D", "4D", "0 pts", "No time", null].map(placeNumber), [3, 3, 3, null, null, null, null]);
});

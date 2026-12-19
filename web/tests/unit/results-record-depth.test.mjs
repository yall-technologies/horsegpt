// StatBook W37: money by month, place rate per season, finals wins, sorting the full list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { finalsWins, monthlyMoney, placeRates, sortLines } from "../../src/features/results-standings/domain/record-depth.ts";

const l = (date, money, place, time, event = "SAMPLE JACKPOT") => ({ event_date: date, event_name: event, class_name: "Open", money, place, time_sec: time,
  event_src: null, event_ref: null, city: null, state: null, discipline: null, go_round: null, score: null, horse: null, horse_ref: null, rider: null,
  rider_ref: null, sire: null, source_label: null, source_url: null });
const lines = [l("2025-11-02", 100, "2", 15.2), l("2025-11-20", 50, "4", 15.4), l("2026-01-05", 0, null, 16), l("2026-02-01", 900, "1", 14.9, "SAMPLE WORLD FINALS")];

test("monthly money keeps the latest months, oldest first", () => {
  assert.deepEqual(monthlyMoney(lines, 2), [{ month: "2026-01", money: 0 }, { month: "2026-02", money: 900 }]);
  assert.equal(monthlyMoney(lines, 24)[0].money, 150);
});

test("place rate per season and finals wins", () => {
  assert.deepEqual(placeRates(lines).map((r) => [r.year, r.paid, r.results]), [["2026", 1, 2], ["2025", 2, 2]]);
  assert.equal(finalsWins(lines).length, 1);
});

test("sorting by money, place and time; unplaced and untimed go last", () => {
  assert.deepEqual(sortLines(lines, "money").map((x) => x.money), [900, 100, 50, 0]);
  assert.deepEqual(sortLines(lines, "place").map((x) => x.place), ["1", "2", "4", null]);
  assert.deepEqual(sortLines(lines, "time").map((x) => x.time_sec), [14.9, 15.2, 15.4, 16]);
  assert.equal(sortLines(lines, undefined)[0], lines[0]);
});

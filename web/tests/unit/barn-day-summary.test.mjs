// The summary of one past day at the barn, on a made-up barn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { daySummary, pickDay } from "../../src/features/barn-manager/domain/day-summary.ts";

const nothing = () => ({ feeds: [], lists: [], chores: [], jobs: [], problems: [], clock: null, repairs: { reported: [], fixed: [] }, moves: [] });
const by = (lines, key) => lines.find((l) => l.key === key);

test("a barn that uses nothing gets no lines", () => {
  assert.deepEqual(daySummary(nothing()), []);
  assert.deepEqual(daySummary({ ...nothing(), clock: [] }), []);
});
test("what went wrong comes first, and says what was left and who did the rest", () => {
  const lines = daySummary({
    ...nothing(),
    repairs: { reported: [], fixed: ["Gate latch"] },
    feeds: [{ name: "Pepper", time: "7:00 AM", ticked: true }, { name: "Biscuit", time: "5:00 PM", ticked: false }],
    lists: [{ name: "Night check", total: 3, left: ["Lights off"] }, { name: "Morning rounds", total: 2, left: [] }],
    chores: [{ title: "Sweep", done: false, who: [] }, { title: "Water", done: true, who: ["Sam", "Sam"] }],
  });
  assert.deepEqual(lines.map((l) => l.tone), ["warn", "warn", "warn", "ok", "ok", "ok"]);
  assert.equal(by(lines, "feed").words, "1 of 2 fed. Not ticked: Biscuit (5:00 PM)");
  assert.equal(by(lines, "lists-left").words, "Night check: 1 of 3 left (Lights off)");
  assert.equal(by(lines, "chores-done").words, "Water (Sam)");
  assert.equal(by(lines, "fixed").href, "/barn/repairs");
});
test("a day where all was done has no warnings", () => {
  const lines = daySummary({ ...nothing(), feeds: [{ name: "Pepper", time: "7:00 AM", ticked: true }], jobs: [{ horse: "Pepper", job: "Ride", done: true }] });
  assert.deepEqual(lines.map((l) => [l.title, l.words, l.tone]), [["Feedings", "1 of 1 fed", "ok"], ["Horse jobs", "1 of 1 done", "ok"]]);
});
test("hours add up by person, and a missing clock out or location is a warning", () => {
  const lines = daySummary({ ...nothing(), clock: [
    { name: "Sam", hours: 4, open: false, away: false }, { name: "Sam", hours: 3.5, open: false, away: true }, { name: "Lee", hours: 0, open: true, away: false },
  ] });
  assert.equal(by(lines, "hours").words, "7h 30m in all. Sam 7h 30m");
  assert.equal(by(lines, "open").words, "Lee");
  assert.equal(by(lines, "away").words, "Sam");
  assert.deepEqual(lines.map((l) => l.key), ["open", "away", "hours"]);
});
test("stock adds up by item, and moving or losing it is neither used nor received", () => {
  const move = (item, change, why) => ({ item, unit: "bales", change, why });
  const lines = daySummary({ ...nothing(), moves: [move("Hay", -2, "used"), move("Hay", -3, "used"), move("Hay", 40, "bought"), move("Hay", -1, "moved")] });
  assert.equal(by(lines, "used").words, "Hay: 5 bales");
  assert.equal(by(lines, "got").words, "Hay: 40 bales");
  assert.equal(lines.length, 2);
});
test("only a past day within reach is shown", () => {
  const today = "2026-03-20";
  assert.equal(pickDay("2026-03-15", today), "2026-03-15");
  for (const odd of [undefined, "soon", today, "2026-04-01", "2026-01-01"]) assert.equal(pickDay(odd, today), "2026-03-19");
});

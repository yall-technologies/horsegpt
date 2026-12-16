// Unit tests for the fantasy stable scoring and the fan-judging comparison.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { BUDGET, PICKS, checkPicks, costFromForm, leaderboard, ordinal, pointsByEntry, pointsForResult } from "../../lib/fantasy.ts";
import { compare, parseScore, placesFromScores } from "../../lib/fan-judging.ts";

test("cost from form: 10 base, 5 per top-3 finish, capped at 40", () => {
  assert.equal(costFromForm(0), 10);
  assert.equal(costFromForm(1), 15);
  assert.equal(costFromForm(4), 30);
  assert.equal(costFromForm(6), 40);
  assert.equal(costFromForm(20), 40);
  assert.equal(costFromForm(-3), 10);
  assert.equal(costFromForm(Number.NaN), 10);
});

test("points per result: placings, clean run outside top 8, no-time codes", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map((p) => pointsForResult(p)), [10, 8, 6, 5, 4, 3, 2, 1]);
  assert.equal(pointsForResult(12), 1);
  assert.equal(pointsForResult(1, "DQ"), 0);
  assert.equal(pointsForResult(null, "NT"), 0);
  assert.equal(pointsForResult(null), 0);
  assert.equal(pointsForResult(0), 0);
});

test("points add up across go-rounds", () => {
  const m = pointsByEntry([
    { entryId: "a", goRound: 1, place: 1, noTimeCode: null },
    { entryId: "a", goRound: 2, place: 3, noTimeCode: null },
    { entryId: "b", goRound: 1, place: null, noTimeCode: "NT" },
  ]);
  assert.equal(m.get("a"), 16);
  assert.equal(m.get("b"), 0);
});

test("pick rules: up to 5, budget 100, no repeats, only this event's runs", () => {
  const costs = new Map([["a", 40], ["b", 40], ["c", 25], ["d", 10], ["e", 10], ["f", 10]]);
  assert.equal(PICKS, 5);
  assert.equal(BUDGET, 100);
  assert.deepEqual(checkPicks(["a", "c", "d", "e"], costs), { ok: true, cost: 85 });
  assert.equal(checkPicks(["a", "b", "c"], costs).ok, false);
  assert.match(checkPicks(["a", "b", "c"], costs).error, /105 points/);
  assert.match(checkPicks(["c", "d", "e", "f", "a", "b"], costs).error, /up to 5/);
  assert.match(checkPicks(["d", "d"], costs).error, /once/);
  assert.match(checkPicks([], costs).error, /at least one/);
  assert.match(checkPicks(["zz"], costs).error, /isn't in this event/);
});

test("leaderboard: most points first, ties share a rank, then by name", () => {
  const pts = new Map([["a", 10], ["b", 8], ["c", 6], ["d", 0]]);
  const board = leaderboard([
    { userId: "1", name: "Sample Two", picks: ["b", "c"], mine: false },   // 14
    { userId: "2", name: "Sample One", picks: ["a", "d"], mine: true },    // 10
    { userId: "3", name: "Sample Alpha", picks: ["a", "c"], mine: false }, // 16
    { userId: "4", name: "Sample Beta", picks: ["b", "c"], mine: false },  // 14
  ], pts);
  assert.deepEqual(board.map((t) => [t.name, t.points, t.rank]), [
    ["Sample Alpha", 16, 1], ["Sample Beta", 14, 2], ["Sample Two", 14, 2], ["Sample One", 10, 4],
  ]);
});

test("ordinals", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st"]);
});

test("fan scores: parsing typed scores", () => {
  assert.equal(parseScore("72.5"), 72.5);
  assert.equal(parseScore(" 70 "), 70);
  assert.equal(parseScore("72,5"), 72.5);
  assert.equal(parseScore(""), null);
  assert.equal(parseScore("abc"), null);
  assert.equal(parseScore("72.555"), null);
  assert.equal(parseScore("-1"), null);
  assert.equal(parseScore("1001"), null);
});

test("fan scores: places from scores, ties share", () => {
  const p = placesFromScores([{ id: "a", score: 70 }, { id: "b", score: 74 }, { id: "c", score: 74 }, { id: "d", score: 68 }]);
  assert.deepEqual(["a", "b", "c", "d"].map((k) => p.get(k)), [3, 1, 1, 4]);
});

test("fan scores: comparison with the judges", () => {
  const c = compare([
    { entryId: "a", label: "A", mine: 72, official: 73.5, officialPlace: 1 },
    { entryId: "b", label: "B", mine: 73, official: 72, officialPlace: 2 },
    { entryId: "c", label: "C", mine: 70, official: 70.5, officialPlace: 3 },
    { entryId: "d", label: "D", mine: null, official: 69, officialPlace: 4 },
  ]);
  assert.equal(c.compared, 3);
  assert.equal(c.avgDiff, -0.33);
  assert.equal(c.avgAbsDiff, 1);
  assert.equal(c.closeCalls, 2);
  assert.equal(c.winnerMatch, false);
  assert.equal(c.myPlaces.get("b"), 1);
  assert.match(c.verdict, /1 points from the official score on average, a little tougher/);
});

test("fan scores: before results, a plain message", () => {
  const c = compare([{ entryId: "a", label: "A", mine: 72, official: null, officialPlace: null }]);
  assert.equal(c.compared, 0);
  assert.equal(c.verdict, "Official scores aren't posted yet.");
  assert.equal(c.winnerMatch, null);
});

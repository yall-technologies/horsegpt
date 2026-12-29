import { test } from "node:test";
import assert from "node:assert/strict";
import { closesIn, startsIn, todos } from "../../src/features/producer-office/domain/today-todo.ts";
import { groupStandings, parsePoints, POINTS_MAX } from "../../src/features/producer-office/domain/series-points.ts";

const quiet = {
  event_id: "e", event_name: "Sample Jackpot", slug: "sample", starts_on: "2027-03-10", status: "published", closes_at: null,
  entries: 4, new_entries: 0, scratched: 0, waiting: 0, not_checked_in: 4, taken_cents: "5000", due_cents: 5000,
  classes_to_draw: 0, classes_to_close: 0, sponsor_asks: 0, spots_open: 0, unpaid_people: 0,
};

test("a quiet event has nothing to do", () => {
  assert.deepEqual(todos(quiet, "2027-03-01"), []);
});

test("each job points at its screen; check-in shows only near the day", () => {
  const busy = { ...quiet, waiting: 1, classes_to_draw: 2, classes_to_close: 1, due_cents: "9000", unpaid_people: 3, sponsor_asks: 1, spots_open: 2 };
  assert.deepEqual(todos(busy, "2027-03-09").map((t) => t.to), ["?tab=entries", "/checkin", "?tab=draw", "?tab=scoring", "?tab=money", "?tab=money", "?tab=sponsors", "?tab=sponsors"]);
  assert.equal(todos(busy, "2027-03-09")[0].words, "entry waiting on the office");
  assert.equal(todos(busy, "2027-03-09").find((t) => t.cents !== undefined).cents, 4000);
  assert.ok(!todos(busy, "2027-03-01").some((t) => t.to === "/checkin"));
});

test("countdowns read in plain words", () => {
  assert.deepEqual(startsIn("2027-03-09", "2027-03-10"), { words: "Starts in", days: 1, unit: "day" });
  assert.equal(startsIn("2027-03-10", "2027-03-10").words, "Starts today");
  assert.equal(startsIn("2027-03-11", "2027-03-10").words, "Already started");
  assert.equal(closesIn("2027-03-01", null), null);
  assert.equal(closesIn("2027-03-02", "2027-03-01"), null);
  assert.equal(closesIn("2027-03-01", "2027-03-01").words, "Entries close today");
});

test("points lists are numbers of zero or more, first place first", () => {
  assert.deepEqual(parsePoints("10, 9 8;0.5"), [10, 9, 8, 0.5]);
  assert.equal(parsePoints(""), null);
  assert.equal(parsePoints("10, nine"), null);
  assert.equal(parsePoints("5, -1"), null);
  assert.equal(parsePoints(Array(POINTS_MAX + 1).fill(1).join(",")), null);
});

test("standings group by class and division in the order given", () => {
  const row = (class_name, division, rank) => ({ class_name, division, rank });
  const g = groupStandings([row("Open", "1D", 1), row("Open", "1D", 2), row("Open", "2D", 1), row("Youth", "1D", 1)]);
  assert.deepEqual(g.map((x) => [x.className, x.division, x.rows.length]), [["Open", "1D", 2], ["Open", "2D", 1], ["Youth", "1D", 1]]);
});

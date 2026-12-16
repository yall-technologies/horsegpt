// Goals: periods, progress, streaks and badges.
import { test } from "node:test";
import assert from "node:assert/strict";
import { goalProgress, goalRule, nextPeriodStart, periodStart, prevPeriodStart, streakWords } from "../../lib/goals.ts";

const logs = (...days) => days.map((on) => ({ on, amount: 1 }));
const weekly = { target: 3, period: "week", counts: "days", startsOn: "2026-01-01" };

test("periods start on Monday, the 1st, and Jan 1", () => {
  assert.equal(periodStart("2026-12-16", "week"), "2026-12-14"); // Wednesday -> Monday
  assert.equal(periodStart("2026-12-14", "week"), "2026-12-14");
  assert.equal(periodStart("2026-12-20", "week"), "2026-12-14"); // Sunday
  assert.equal(periodStart("2026-12-16", "month"), "2026-12-01");
  assert.equal(nextPeriodStart("2026-12-01", "month"), "2027-01-01");
  assert.equal(prevPeriodStart("2026-03-01", "month"), "2026-02-01");
  assert.equal(periodStart("2026-12-16", "year"), "2026-01-01");
});

test("goal words", () => {
  assert.equal(goalRule({ target: 5, period: "week", counts: "days" }), "5 days a week");
  assert.equal(goalRule({ target: 10, period: "total", counts: "times" }), "10 times in total");
  assert.equal(goalRule({ target: 1, period: "day", counts: "times" }), "1 time a day");
});

test("counting days: two logs on one day count once", () => {
  const p = goalProgress(weekly, logs("2026-12-14", "2026-12-14", "2026-12-15"), "2026-12-16");
  assert.equal(p.current, 2);
  assert.equal(p.met, false);
  assert.equal(p.left, 1);
  assert.equal(p.pct, 67);
  assert.equal(p.daysLeftInPeriod, 5);
});

test("counting times adds the amounts", () => {
  const g = { target: 10, period: "total", counts: "times", startsOn: "2026-01-01" };
  const p = goalProgress(g, [{ on: "2026-03-01", amount: 4 }, { on: "2026-05-01", amount: 7 }], "2026-12-16");
  assert.equal(p.current, 11);
  assert.equal(p.met, true);
  assert.deepEqual(p.badges.map((b) => [b.id, b.earnedOn]), [["first", "2026-03-01"], ["half", "2026-05-01"], ["met", "2026-05-01"]]);
  assert.equal(p.streak, 0);
});

test("streak counts weeks in a row that met the target, including this week once it is met", () => {
  const l = logs(
    "2026-11-23", "2026-11-24", "2026-11-25", // week of Nov 23: met
    "2026-11-30", "2026-12-01", "2026-12-02", // met
    "2026-12-07", "2026-12-08", "2026-12-09", // met
    "2026-12-14", "2026-12-15",               // this week: 2 so far
  );
  const p = goalProgress(weekly, l, "2026-12-16");
  assert.equal(p.streak, 3);
  assert.equal(p.bestStreak, 3);
  assert.ok(p.badges.some((b) => b.id === "streak3" && b.earnedOn === "2026-12-09"));
  const p2 = goalProgress(weekly, [...l, ...logs("2026-12-16")], "2026-12-16");
  assert.equal(p2.streak, 4);
  assert.equal(streakWords(4, "week"), "4 weeks in a row");
});

test("a missed week breaks the streak", () => {
  const l = logs("2026-11-23", "2026-11-24", "2026-11-25", "2026-12-07", "2026-12-08", "2026-12-09");
  const p = goalProgress(weekly, l, "2026-12-16");
  assert.equal(p.streak, 1);
  assert.equal(p.bestStreak, 1);
  assert.ok(!p.badges.some((b) => b.id === "streak3"));
});

test("logs before the goal started or after it ended do not count", () => {
  const g = { ...weekly, startsOn: "2026-12-15", endsOn: "2026-12-31" };
  const p = goalProgress(g, logs("2026-12-14", "2026-12-15"), "2026-12-16");
  assert.equal(p.current, 1);
});

test("no logs: nothing earned", () => {
  const p = goalProgress(weekly, [], "2026-12-16");
  assert.deepEqual([p.current, p.streak, p.badges.length], [0, 0, 0]);
});

test("50 logged badge", () => {
  const g = { target: 1, period: "day", counts: "times", startsOn: "2026-01-01" };
  const l = Array.from({ length: 50 }, (_, i) => ({ on: `2026-02-${String((i % 28) + 1).padStart(2, "0")}`, amount: 1 }));
  const p = goalProgress(g, l, "2026-12-16");
  assert.ok(p.badges.some((b) => b.id === "fifty"));
});

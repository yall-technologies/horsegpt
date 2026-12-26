// Unit tests for the riding goals, streaks, levels, records and summaries.  node --test tests/unit/riding-goals.test.mjs
// Badges are worked out by the database (ride_badge_board); tests/e2e/riding-goals.spec.ts checks them there.
import { test } from "node:test";
import assert from "node:assert/strict";

const D = "../../src/features/riding-training/domain";
const { restStreak, bestRestStreak, restLine, dayStreak } = await import(`${D}/streaks.ts`);
const { suggestType, whereFor, appName } = await import(`${D}/goal-type.ts`);
const { sameGoal, titleKey } = await import(`${D}/same-goal.ts`);
const { groupGoals } = await import(`${D}/all-goals.ts`);
const { levelFor } = await import(`${D}/level.ts`);
const { records, climbWords } = await import(`${D}/records.ts`);
const { weekCompare, yearReview, yearsOf } = await import(`${D}/summary.ts`);
const { togglePin, pinnedFirst, isChartPin } = await import(`${D}/chart-pins.ts`);

const L = (on_date, extra = {}) => ({ id: `${on_date}-${extra.kind ?? "ride"}-${extra.animal_id ?? ""}`, on_date, kind: "ride", animal_id: null, minutes: 30, distance_m: null,
  avg_speed_mps: null, climb_m: null, run_time_ms: null, ...extra });
const on = (...days) => days.map((d) => L(`2026-12-${String(d).padStart(2, "0")}`));

test("streak with no rest days is the plain day streak", () => {
  const logs = on(14, 15, 16, 12);
  for (const today of ["2026-12-16", "2026-12-17", "2026-12-18"]) assert.equal(restStreak(logs, today, 0), dayStreak(logs, today));
});

test("streak survives rest days up to the number allowed in any 7", () => {
  const logs = on(1, 2, 4, 6, 8);
  assert.equal(restStreak(logs, "2026-12-08", 3), 8);
  assert.equal(restStreak(logs, "2026-12-09", 3), 8, "today not ridden yet is not a miss");
  assert.equal(restStreak(logs, "2026-12-08", 2), 5, "three misses in Dec 2 to 8 start it over");
  assert.equal(restStreak(logs, "2026-12-20", 2), 0, "broken after a long gap");
  assert.equal(restStreak(on(1, 10), "2026-12-10", 2), 1);
  assert.equal(restStreak([], "2026-12-10", 2), 0);
  assert.equal(restStreak(on(1), "2026-12-03", 2), 2, "one day off after the ride keeps it");
  assert.equal(restStreak(on(1, 9), "2026-12-09", 7), 9, "seven days off a week never breaks");
  assert.equal(restStreak([L("2026-12-09", { kind: "rest" })], "2026-12-09", 2), 0);
  assert.equal(bestRestStreak(on(1, 2, 3, 4, 20), "2026-12-20", 1), 5);
});

test("the rest rule in one line", () => {
  assert.equal(restLine(2), "You can take up to 2 days off in any 7 and keep your streak.");
  assert.equal(restLine(1), "You can take up to 1 day off in any 7 and keep your streak.");
  assert.match(restLine(0), /starts your streak over/);
  assert.match(restLine(7), /never end/);
});

const types = [
  { key: "ride", label: "Riding", detail: { app: "riding", words: ["ride", "riding", "saddle", "lope", "trot"] } },
  { key: "trail", label: "Trail", detail: { app: "riding", words: ["trail"] } },
  { key: "barn", label: "Barn and chores", detail: { app: "barn", subject: "barn", words: ["barn", "stall", "clean"] } },
  { key: "money", label: "Money", detail: { app: "money", subject: "business", words: ["save $", "budget"] } },
];

test("the words of a title suggest the kind of goal and where it belongs", () => {
  assert.equal(suggestType("Clean the barn", types).key, "barn");
  assert.deepEqual(whereFor(suggestType("Clean the barn", types)), { app: "barn", subject: "barn" });
  assert.equal(suggestType("Ride 3 times a week", types).key, "ride");
  assert.equal(suggestType("Cleaning stalls", types).key, "barn");
  assert.equal(suggestType("Save $500 for a new trailer", types).key, "money");
  assert.equal(suggestType("Override the timer", types), null, "whole words only");
  assert.deepEqual(whereFor(null), { app: "riding", subject: "horse" });
  assert.equal(appName("barn"), "Barn");
});

test("the same goal twice is noticed", () => {
  const g = (title, kind = "custom", animalId = null) => ({ title, kind, animalId });
  assert.equal(titleKey("Clean the Barn!"), "clean barn");
  assert.equal(sameGoal(g("clean my barn."), g("Clean the Barn")), true);
  assert.equal(sameGoal(g("Clean the barn"), g("Clean the tack")), false);
  assert.equal(sameGoal(g("Ride 3 times", "rides_per_week", "h"), g("Ride 4 times", "rides_per_week", "h")), true);
  assert.equal(sameGoal(g("Ride 3 times", "rides_per_week", "h"), g("Ride 4 times", "rides_per_week", "i")), false);
  assert.equal(sameGoal(g("Canter"), g("Lope")), false);
});

test("riding goals are kept apart from other apps' goals, newest first", () => {
  const g = (id, app, done, createdAt) => ({ id, app, done, createdAt });
  const out = groupGoals([g("a", "riding", false, "1"), g("b", "barn", false, "2"), g("c", "riding", false, "3"), g("d", "riding", true, "4"), g("e", "care", true, "5")]);
  assert.deepEqual(out.riding.map((x) => x.id), ["c", "a"]);
  assert.deepEqual(out.other.map((x) => x.id), ["b"]);
  assert.deepEqual(out.riddenDone.map((x) => x.id), ["d"]);
  assert.deepEqual(out.otherDone.map((x) => x.id), ["e"]);
});

test("points and level", () => {
  const levels = [{ label: "Started", detail: { at: 100 } }, { label: "Green", detail: { at: 0 } }];
  assert.deepEqual(levelFor(3, 10, levels), { points: 30, label: "Green", next: { label: "Started", toGo: 70 } });
  assert.deepEqual(levelFor(10, 10, levels), { points: 100, label: "Started", next: null });
  assert.equal(levelFor(10, 0, levels), null);
  assert.equal(levelFor(10, 10, []), null);
});

test("personal records point at their ride, and GPS mistakes don't count", () => {
  const logs = [
    L("2026-12-01", { id: "a", distance_m: 8000, avg_speed_mps: 3, climb_m: 100, minutes: 60 }),
    L("2026-12-09", { id: "b", distance_m: 5000, avg_speed_mps: 90, run_time_ms: 16_500, minutes: 90 }),
    L("2026-12-10", { id: "c", distance_m: 8000, run_time_ms: 17_000, minutes: 20 }),
    L("2026-12-11", { id: "d", kind: "fitness", minutes: 500 }),
  ];
  const r = Object.fromEntries(records(logs, "us", 45).map((x) => [x.key, x]));
  assert.equal(r.longest.logId, "a", "the first to reach it keeps it");
  assert.equal(r.fastest.logId, "a");
  assert.equal(r.climb.words, "328 ft");
  assert.equal(r.run.logId, "b");
  assert.equal(r.week.logId, "b");
  assert.equal(r.week.weekOf, "2026-12-07");
  assert.equal(records([L("2026-12-01", { id: "m" })], "us", 45)[0].words, "30 min", "no distance: longest by time");
  assert.deepEqual(records([], "us", 45), []);
  assert.equal(climbWords(10, "metric"), "10 m");
});

test("this week, last week and a year", () => {
  const logs = [
    L("2025-06-01", { id: "old", distance_m: 9000 }),
    L("2026-03-02", { id: "a", animal_id: "h1", minutes: 90, distance_m: 4000 }),
    L("2026-12-15", { id: "b", animal_id: "h2", minutes: 30 }),
    L("2026-12-22", { id: "c", animal_id: "h1", minutes: 30, distance_m: 12000 }),
    L("2026-12-23", { id: "f", kind: "fitness", minutes: 60 }),
  ];
  const w = weekCompare(logs, "2026-12-26");
  assert.equal(w.now.rides, 1);
  assert.equal(w.now.distanceM, 12000);
  assert.equal(w.before.rides, 1);
  assert.deepEqual(yearsOf(logs, "2026-12-26"), [2026, 2025]);
  const y = yearReview(logs, 2026, "us", 45);
  assert.equal(y.rides, 3);
  assert.equal(y.minutes, 150);
  assert.deepEqual(y.horses.map((h) => [h.animalId, h.pct]), [["h1", 80], ["h2", 20]]);
  assert.equal(y.bestMonth.month, "2026-03");
  assert.equal(y.longest.logId, "c");
  assert.ok(y.recordsSet.some((r) => r.key === "longest" && r.logId === "c"));
  assert.equal(yearReview(logs, 2024, "us", 45).rides, 0);
});

test("pinned charts come first", () => {
  const charts = [{ pin: "chart_sessions" }, { pin: "chart_minutes" }, { pin: "chart_distance" }];
  assert.deepEqual(togglePin(["other"], "chart_distance"), ["other", "chart_distance"]);
  assert.deepEqual(togglePin(["chart_distance"], "chart_distance"), []);
  assert.deepEqual(pinnedFirst(charts, ["chart_distance"]).map((c) => c.pin), ["chart_distance", "chart_sessions", "chart_minutes"]);
  assert.equal(isChartPin("x"), false);
});

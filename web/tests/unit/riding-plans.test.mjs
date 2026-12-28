// Training plans, check-ins, timed sessions and workload: the pure parts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanItems, itemDay, itemTitle } from "../../src/features/riding-training/domain/plan-items.ts";
import { itemDate, itemState, logWhat, tally, weekStates } from "../../src/features/riding-training/domain/plan-progress.ts";
import { exerciseGroups, groupExercises, videoHref } from "../../src/features/riding-training/domain/exercises.ts";
import { cleanSteps, moveStep, totalMinutes } from "../../src/features/riding-training/domain/sessions.ts";
import { horseLoads, loadWords } from "../../src/features/riding-training/domain/workload.ts";

const EX = [
  { key: "lope_sets", label: "Lope sets", detail: { code: "lope-sets", group: "conditioning" } },
  { key: "my_bending", label: "My bending", detail: { group: "flatwork" } },
];
const SESSIONS = [{ key: "lope_sets", label: "Lope sets session" }, { key: "walk_trot", label: "Walk and trot intervals" }];

test("the chat's days 1 to 7 become 0 to 6, once", () => {
  const out = cleanItems([{ day: 1, exercise: "Walk the fence line", minutes: 20 }, { day: 7, exercise: "lope-sets", minutes: 10, note: " easy " }], "ai");
  assert.deepEqual(out, [{ day: 0, exercise: "Walk the fence line", minutes: 20 }, { day: 6, exercise: "lope-sets", minutes: 10, note: "easy" }]);
  assert.deepEqual(cleanItems(out, "app"), out);
});

test("items with no day or nothing to do are dropped, bad minutes become 0", () => {
  assert.deepEqual(cleanItems([{ day: 7, exercise: "x" }, { day: 2, exercise: "  " }, { exercise: "x" }, null, { day: 3, exercise: "Hand walk", minutes: -4 }], "app"),
    [{ day: 3, exercise: "Hand walk", minutes: 0 }]);
  assert.deepEqual(cleanItems("nope", "app"), []);
});

test("an old plan's day 7 shows on Sunday and odd days never break", () => {
  assert.equal(itemDay(7), 6);
  assert.equal(itemDay(-2), 0);
  assert.equal(itemDay("x"), 0);
});

test("titles: code, session, own exercise, free text as typed, a removed session", () => {
  const t = (exercise) => itemTitle({ exercise }, EX, SESSIONS);
  assert.equal(t("lope-sets"), "Lope sets");
  assert.equal(t("lope_sets"), "Lope sets session");
  assert.equal(t("My bending"), "My bending");
  assert.equal(t("walk the fence line"), "walk the fence line");
  assert.equal(t("gone_session_name"), "Gone session name");
  assert.equal(t(undefined), "Training");
});

test("item dates run from the Monday of the starting week", () => {
  assert.equal(itemDate("2026-12-23", 1, 0), "2026-12-21");
  assert.equal(itemDate("2026-12-23", 2, 7), "2027-01-03");
});

test("a check-in decides; an older log saved by name still counts, a plan's own log doesn't", () => {
  const what = logWhat("Transitions", "Tune-up");
  const old = [{ on_date: "2026-12-21", what, plan_id: null }];
  assert.deepEqual(itemState([], old, 1, 0, "2026-12-21", what), { status: "done", checked: false });
  assert.equal(itemState([], [{ ...old[0], plan_id: "p" }], 1, 0, "2026-12-21", what).status, null);
  assert.equal(itemState([{ week: 1, item: 0, status: "skipped", log_id: null }], old, 1, 0, "2026-12-21", what).status, "skipped");
});

test("planned against done, week by week", () => {
  const plan = { title: "T", starts_on: "2026-12-21", weeks: 2, items: [{ day: 0, exercise: "a", minutes: 5 }, { day: 1, exercise: "b", minutes: 5 }] };
  const states = weekStates(plan, ["A", "B"], [{ week: 2, item: 1, status: "done", log_id: null }], []);
  assert.deepEqual(tally(states[1].map((s) => s.status)), { done: 1, skipped: 0, planned: 2, pct: 50 });
  assert.equal(tally(states.flat().map((s) => s.status)).pct, 25);
});

test("exercises by group with search; Admin's group names win; only safe links", () => {
  const groups = exerciseGroups([{ key: "flatwork", label: "Flat work" }], EX);
  const rows = groupExercises(EX.map((e) => ({ ...e, id: e.key })), groups, "bend");
  assert.deepEqual(rows.map((g) => [g.label, g.rows.length]), [["Flat work", 1]]);
  assert.equal(videoHref("https://example.test/a"), "https://example.test/a");
  assert.equal(videoHref("/learn/x"), "/learn/x");
  for (const bad of ["javascript:alert(1)", "//evil.test", "http://x.test", 4]) assert.equal(videoHref(bad), null);
});

test("session steps: cleaned, added up, moved", () => {
  const steps = cleanSteps([{ gait: "walk", minutes: "5" }, { gait: "fly", minutes: 3 }, { gait: "trot", minutes: 0 }, { gait: "canter", minutes: 2 }]);
  assert.deepEqual(steps, [{ gait: "walk", minutes: 5 }, { gait: "canter", minutes: 2 }]);
  assert.equal(totalMinutes(steps), 7);
  assert.deepEqual(moveStep([1, 2, 3], 1, -1), [2, 1, 3]);
  assert.deepEqual(moveStep([1, 2, 3], 2, 1), [1, 2, 3]);
});

test("workload: last 7 days against the usual week of the 4 before", () => {
  const log = (on_date, minutes, kind = "ride") => ({ animal_id: "h", on_date, minutes, kind, distance_m: 1000 });
  const [h] = horseLoads([log("2026-12-26", 60), log("2026-12-20", 30), log("2026-12-19", 40), log("2026-11-22", 40), log("2026-11-21", 500), log("2026-12-25", 90, "rest")], "2026-12-26");
  assert.equal(h.recent.minutes, 90);
  assert.equal(h.before.minutes, 20);
  assert.match(loadWords("Dash", h), /^Dash: 90 minutes and .* The last 7 days were more than that\.$/);
  const [fresh] = horseLoads([log("2026-12-26", 60)], "2026-12-26");
  assert.match(loadWords("Dash", fresh), /nothing to compare with yet/);
});

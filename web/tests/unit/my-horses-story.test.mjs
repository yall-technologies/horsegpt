import { test } from "node:test";
import assert from "node:assert/strict";
import { birthdaysSoon } from "../../src/features/my-horses/domain/birthday.ts";
import { lifeWords, NO_LIFE } from "../../src/features/my-horses/domain/life-words.ts";
import { kindList, milestoneProblem, readMilestone } from "../../src/features/my-horses/domain/milestone.ts";
import { readLife } from "../../src/features/my-horses/domain/read-life.ts";
import { moreRows, photoDays, seasons, showOf, storyOrder } from "../../src/features/my-horses/domain/story.ts";

const TODAY = "2026-06-01";
const form = (o) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.append(k, v); return f; };

test("a milestone needs words and a real day that has happened", () => {
  assert.equal(readMilestone(form({ title: " ", day: TODAY }), TODAY).ok, false);
  assert.equal(readMilestone(form({ title: "Win", day: "2026-06-02" }), TODAY).ok, false);
  assert.equal(readMilestone(form({ title: "Win", day: "junk" }), TODAY).ok, false);
  const r = readMilestone(form({ title: " First win ", day: TODAY, kind: "Win", pinned: "on" }), TODAY);
  assert.deepEqual(r.values, { happened_on: TODAY, kind: "Win", title: "First win", note: null, pinned: true });
});

test("Admin's list of kinds is tidied, and refusals say the number", () => {
  assert.deepEqual(kindList(" Win, First  show,, Win ,Foal"), ["Win", "First show", "Foal"]);
  assert.match(milestoneProblem("HG_PINS_FULL: 5 pinned milestones a horse"), /Only 5 can be pinned/);
  assert.match(milestoneProblem("HG_MILESTONES_FULL: 300 milestones a horse"), /300 milestones/);
  assert.match(milestoneProblem("timeout"), /didn't save/);
});

test("retired and died read in plain words", () => {
  assert.equal(lifeWords(NO_LIFE, 2001), null);
  assert.equal(lifeWords({ ...NO_LIFE, status: "retired", since: "2021-01-01" }, 2001), "Retired since 2021");
  assert.equal(lifeWords({ ...NO_LIFE, status: "died", since: "2024-03-02" }, "2001-04-05"), "Remembered, 2001 to 2024");
  assert.equal(lifeWords({ ...NO_LIFE, status: "died" }, null), "Remembered");
});

test("a date is kept only for a horse that retired or died", () => {
  assert.equal(readLife(form({ status: "active", since: "2020-01-01" }), TODAY).values.since, null);
  assert.equal(readLife(form({ status: "died", since: "2026-07-01" }), TODAY).ok, false);
  assert.equal(readLife(form({ status: "unicorn" }), TODAY).values.status, "active");
});

test("birthdays: soonest first, over new year, leap days, and off at 0", () => {
  const h = (id, foaledOn) => ({ id, name: id, foaledOn });
  const soon = birthdaysSoon([h("b", "2015-06-20"), h("a", "2019-06-01"), h("late", "2019-09-01"), h("none", null), h("new", "2026-05-20")], TODAY, 30);
  assert.deepEqual(soon.map((b) => [b.id, b.day, b.turns]), [["a", "2026-06-01", 7], ["b", "2026-06-20", 11]]);
  assert.equal(birthdaysSoon([h("j", "2020-01-05")], "2026-12-20", 30)[0].turns, 7);
  assert.equal(birthdaysSoon([h("leap", "2020-02-29")], "2026-02-10", 30)[0].day, "2026-02-28");
  assert.equal(birthdaysSoon([h("leap", "2020-02-29")], "2028-02-10", 30)[0].day, "2028-02-29");
  assert.deepEqual(birthdaysSoon([h("a", "2019-06-01")], TODAY, 0), []);
});

test("the story is newest first, filters, and folds a day's photos into one line", () => {
  const item = (id, day, kind) => ({ id, day, kind, label: "", title: id, note: null });
  const items = [item("old", "2020-01-01", "milestone"), item("new", "2025-01-01", "result")];
  assert.deepEqual(storyOrder(items, "all").map((i) => i.id), ["new", "old"]);
  assert.deepEqual(storyOrder(items, showOf("milestone")).map((i) => i.id), ["old"]);
  assert.equal(showOf("drop table"), "all");
  assert.deepEqual(photoDays([{ id: "1", day: "2025-01-01" }, { id: "2", day: "2025-01-01" }]).map((p) => p.title), ["2 photos"]);
  assert.equal(moreRows("120", 60), 120);
  assert.equal(moreRows("-5", 60), 60);
  assert.equal(moreRows("x", 60), 60);
});

test("season totals count each year once and leave out undated results", () => {
  const got = seasons([{ day: "2025-04-01", place: 1, cents: 15000 }, { day: "2025-05-01", place: 3, cents: null }, { day: "2024-05-01", place: null, cents: 0 }, { day: null, place: 1, cents: 9 }]);
  assert.deepEqual(got, [{ year: "2025", runs: 2, wins: 1, placed: 2, cents: 15000 }, { year: "2024", runs: 1, wins: 0, placed: 0, cents: 0 }]);
});

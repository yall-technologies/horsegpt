import test from "node:test";
import assert from "node:assert/strict";
import { groupWeek } from "../../src/features/my-horses/domain/week.ts";

const horse = (id, past) => ({ id, name: `Sample ${id}`, past });
const item = (id, horseId, at, urgent) => ({ id, horseId, at, urgent, parts: [id], href: "/" });

test("each horse gets its own lines, news newest first and what is due soonest first", () => {
  const { horses } = groupWeek([horse("a")], [item("old", "a", "2026-03-01"), item("new", "a", "2026-03-05T10:00:00+00:00")],
    [item("later", "a", "2026-03-20"), item("soon", "a", "2026-03-11")]);
  assert.deepEqual(horses[0].happened.map((i) => i.id), ["new", "old"]);
  assert.deepEqual(horses[0].coming.map((i) => i.id), ["soon", "later"]);
});

test("a missing horse leads, then the soonest due, then the latest news", () => {
  const { horses } = groupWeek([horse("news"), horse("due"), horse("gone")],
    [item("m", "news", "2026-03-05"), item("alert", "gone", "2026-01-01", true)], [item("d", "due", "2026-03-11")]);
  assert.deepEqual(horses.map((h) => h.id), ["gone", "due", "news"]);
});

test("horses with nothing are counted, not listed, and a sold one isn't counted", () => {
  const week = groupWeek([horse("a"), horse("b"), horse("c"), horse("sold", true)], [item("m", "a", "2026-03-05")], []);
  assert.deepEqual(week.horses.map((h) => h.id), ["a"]);
  assert.equal(week.quiet, 2);
});

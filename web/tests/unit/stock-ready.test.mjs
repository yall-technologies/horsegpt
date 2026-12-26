// Unit tests for what an animal can do today, its gain and who is carrying.   node --test tests/unit/stock-ready.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { carrying, gain, holdUntil, reaches, readyFor } from "../../src/features/cattle-stock/domain/ready.ts";

const RULES = { restAfter: 3, nearShare: 0.75 };
const steer = { id: "a", status: "active", max_runs_per_day: 8 };
const use = (used_on, runs) => ({ used_on, runs });
const weight = (weighed_on, weight_lb) => ({ weighed_on, weight_lb });
const step = (stock_id, on_date, what, more = {}) => ({ stock_id, on_date, step: what, due_on: null, carrying: null, ...more });

test("ready today: runs left, the limit, and a rest after days in a row", () => {
  const some = readyFor(steer, [use("2026-12-10", 6), use("2026-12-05", 2), use("2026-11-20", 9)], [], "2026-12-10", RULES);
  assert.deepEqual([some.can, some.left, some.today, some.week], [true, 2, 6, 8]);
  assert.equal(readyFor(steer, [use("2026-12-10", 8)], [], "2026-12-10", RULES).can, false);
  assert.equal(readyFor(steer, [use("2026-12-10", 11)], [], "2026-12-10", RULES).left, 0);
  assert.equal(readyFor(steer, [use("2026-12-09", 1), use("2026-12-08", 1), use("2026-12-07", 1)], [], "2026-12-10", RULES).can, false);
  assert.equal(readyFor({ ...steer, status: "resting" }, [], [], "2026-12-10", RULES).can, false);
});

test("a medicine hold counts through its last day, and the longest one wins", () => {
  const care = [{ hold_until: "2026-12-10" }, { hold_until: null }, { hold_until: "2026-12-20" }, { hold_until: "2026-12-01" }];
  assert.equal(holdUntil(care, "2026-12-10"), "2026-12-20");
  assert.equal(holdUntil([care[0]], "2026-12-10"), "2026-12-10");
  assert.equal(holdUntil([care[0]], "2026-12-11"), null);
});

test("gain a day needs two different days, and uses them in order", () => {
  assert.equal(gain([weight("2026-12-01", 500), weight("2026-12-01", 510)]), null);
  assert.deepEqual(gain([weight("2026-12-21", 560), weight("2026-12-01", 500), weight("2026-12-11", 520)]), { perDay: 3, lately: 4, days: 20 });
});

test("the day a target weight is reached goes by the latest pace, and there is none while losing", () => {
  const rows = [weight("2026-12-01", 500), weight("2026-12-11", 520), weight("2026-12-21", 560)];
  assert.equal(reaches(rows, 600), "2026-12-31");
  assert.equal(reaches(rows, 550), "2026-12-21");
  assert.equal(reaches([weight("2026-12-01", 500), weight("2026-12-11", 490)], 600), null);
});

test("carrying ends with a birth, a loss or an empty check, and starts again with the next breeding", () => {
  const rows = [
    step("one", "2026-03-01", "bred", { due_on: "2026-12-09" }), step("one", "2026-04-01", "check", { carrying: true }),
    step("two", "2026-03-01", "bred", { due_on: "2026-12-09" }), step("two", "2026-04-01", "check", { carrying: false }),
    step("three", "2025-03-01", "bred"), step("three", "2025-12-01", "birth"), step("three", "2026-03-05", "bred", { due_on: "2026-12-01" }),
    step("four", "2026-03-01", "bred"), step("four", "2026-05-01", "loss"),
  ];
  assert.deepEqual(carrying(rows).map((c) => [c.stockId, c.due, c.checked]), [["three", "2026-12-01", false], ["one", "2026-12-09", true]]);
});

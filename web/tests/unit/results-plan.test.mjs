// StatBook W22: where to enter, ranked from my own results; stats only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planEvents } from "../../src/features/results-standings/domain/plan.ts";

test("events where I cashed come first, then ones that run what I run, soonest first", () => {
  const ev = (id, name, starts_on, disciplines) => ({ id, slug: id, name, starts_on, city: null, disciplines, entries_close_at: null });
  const rows = planEvents(
    [ev("a", "SAMPLE NEW SHOW", "2027-01-02", ["poles"]), ev("b", "SAMPLE FIT SHOW", "2027-01-05", ["Barrels"]), ev("c", "Sample  Old Show", "2027-02-01", []),
     ev("d", "SAMPLE FIT EARLY", "2027-01-01", ["barrels"])],
    [{ event_name: "SAMPLE OLD SHOW", discipline: "barrels", money_cents: 5000, place: 2 }, { event_name: "sample old show", discipline: "barrels", money_cents: 0, place: null }]);
  assert.deepEqual(rows.map((r) => r.id), ["c", "d", "b", "a"]);
  assert.equal(rows[0].why, "You ran here 2 times before and cashed.");
  assert.equal(rows[0].bestPlace, 2);
  assert.equal(rows[3].why, "New to you.");
  assert.ok(!rows.some((r) => /odds|bet|wager/i.test(r.why)));
});

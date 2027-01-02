// Where a new medicine plan starts.   node --test tests/unit/horse-health-first-dose.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { hmIn } from "../../lib/care-dates.ts";
import { clearance } from "../../lib/withdrawal.ts";
import { firstDose } from "../../src/features/horse-health/domain/first-dose.ts";

test("a plan starts at 7 while that is ahead, else the next full hour, never in the past", () => {
  const D = "2026-12-31";
  for (const [now, want] of [["00:00", [D, "07:00"]], ["06:59", [D, "07:00"]], ["07:00", [D, "07:00"]], ["07:01", [D, "08:00"]], ["20:42", [D, "21:00"]], ["23:00", [D, "23:00"]], ["23:01", ["2027-01-01", "00:00"]]]) {
    const at = firstDose(D, now);
    assert.deepEqual([at.date, at.time], want, now);
  }
});
test("the clock is read in the member's own zone, and midnight is 00", () => {
  assert.equal(hmIn("2027-01-02T03:41:00Z", "America/Denver"), "20:41");
  assert.equal(hmIn("2027-01-02T07:00:00Z", "America/Denver"), "00:00");
});
test("the day a horse is clear reads as a date, not as numbers", () => {
  const c = clearance("Phenylbutazone", "2026-12-28", "2026-12-29");
  assert.match(c.message, /\(clear on [A-Z][a-z]{2} \d{1,2}, \d{4}\)\.$/);
});

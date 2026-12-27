// BarnPets: how old a pet is, when care is next due, and where a sit stands.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ageWords, isLost, nextDue, sitState } from "../../src/features/barnpets/domain/pet-days.ts";

test("a pet's age reads in days, then months, then years, in both languages", () => {
  assert.equal(ageWords("2026-12-26", "2026-12-27"), "1 day old");
  assert.equal(ageWords("2026-12-26", "2026-12-27", "es"), "1 día");
  assert.equal(ageWords("2026-10-01", "2026-12-27"), "2 months old");
  assert.equal(ageWords("2026-10-01", "2026-12-27", "es"), "2 meses");
  assert.equal(ageWords("2020-12-01", "2026-12-27"), "6 years old");
  assert.equal(ageWords("2020-12-01", "2026-12-27", "es"), "6 años");
  assert.equal(ageWords(null, "2026-12-27"), null);
  assert.equal(ageWords("2027-01-01", "2026-12-27"), null);
});
test("the next due day is the one typed, or counted from the day it was done", () => {
  assert.equal(nextDue("2027-02-01", "2026-12-27", 365), "2027-02-01");
  assert.equal(nextDue(null, "2026-12-27", 30), "2027-01-26");
  assert.equal(nextDue(null, null, 30), null);
  assert.equal(nextDue(null, "2026-12-27", null), null);
});
test("a sit is later, on, over or stopped, and a pet is lost until it's found", () => {
  const s = { starts_on: "2026-12-20", ends_on: "2026-12-27", stopped_at: null };
  assert.equal(sitState(s, "2026-12-19"), "later");
  assert.equal(sitState(s, "2026-12-27"), "now");
  assert.equal(sitState(s, "2026-12-28"), "over");
  assert.equal(sitState({ ...s, stopped_at: "2026-12-21T00:00:00Z" }, "2026-12-22"), "stopped");
  assert.equal(isLost({ lost_at: "2026-12-20T00:00:00Z", found_at: null }), true);
  assert.equal(isLost({ lost_at: "2026-12-20T00:00:00Z", found_at: "2026-12-21T00:00:00Z" }), false);
});

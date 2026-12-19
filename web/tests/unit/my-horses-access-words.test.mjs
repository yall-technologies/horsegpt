// My Horses W7: level words, what a lent card may show, end-date words and day counts (S12, S22).
import { test } from "node:test";
import assert from "node:assert/strict";
import { dayCount, endsWords, isGiveLevel, lentShows, levelLabel } from "../../src/features/my-horses/domain/access-words.ts";

test("level words, and only view, add records and edit can be given", () => {
  assert.equal(levelLabel("add_records"), "Can add records");
  assert.equal(levelLabel("owner"), "Owner");
  assert.ok(isGiveLevel("edit") && !isGiveLevel("owner") && !isGiveLevel(null));
});

test("a lent card shows only known parts, once each", () => {
  assert.deepEqual(lentShows(["notes", "place", "notes", "bank", 3]), ["notes", "place"]);
});

test("end words and day counts", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  assert.equal(endsWords("2026-12-22T12:00:00Z", null, now), "Ends in 3 days");
  assert.equal(endsWords("2026-12-19T18:00:00Z", null, now), "Ends today");
  assert.equal(endsWords("2026-12-22T12:00:00Z", "2026-12-20T09:00:00Z", now), "Ended Dec 20");
  assert.equal(dayCount("5", 30), 5);
  assert.equal(dayCount("31", 30), null);
  assert.equal(dayCount("", 30), null);
  assert.equal(dayCount("2.5", 30), null);
});

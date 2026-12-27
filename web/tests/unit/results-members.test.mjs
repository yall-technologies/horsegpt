// What members add around published results: which run is meant, what members say about it, and a season (made-up names).
import { test } from "node:test";
import assert from "node:assert/strict";
const D = "../../src/features/results-standings/domain";
const { readRunName, runHref, runKey, runName } = await import(`${D}/run-key.ts`);
const { NO_VOTES, trustOf } = await import(`${D}/trust.ts`);
const { seasonOf, seasonRecap } = await import(`${D}/season.ts`);

const line = (more = {}) => ({ event_date: "2024-05-04", event_src: "barrel", event_ref: "1", rider: "Sample Rider", rider_ref: "sample rider", horse: "SAMPLE MOUNT", horse_ref: "sample mount",
  class_name: "Open", go_round: null, time_sec: 15.1, place: "1", money: 100, ...more });

test("a run keeps one name on the rider's page and on the show's page, and its address reads back", () => {
  const own = runName(line());
  const atShow = runName({ ...line(), event_src: undefined, event_ref: undefined }, { src: "barrel", ref: "1" });
  assert.equal(runKey(own), runKey(atShow));
  assert.deepEqual(readRunName(runHref(own).split("/").at(-1)), own);
  assert.notEqual(runKey(own), runKey(runName(line({ class_name: "Youth" }))));
  assert.equal(runName(line({ event_ref: null })), null);
  assert.equal(runName(line({ rider: null, rider_ref: null, horse: null, horse_ref: null })), null);
});

test("an address somebody made up is refused", () => {
  for (const bad of ["", "abc", Buffer.from("[1,2]").toString("base64url"), Buffer.from(JSON.stringify(["other", "1", "a", "", "", "", ""])).toString("base64url")]) assert.equal(readRunName(bad), null);
});

test("one member saying it's wrong always shows, and confirmed waits for the Admin number", () => {
  assert.deepEqual([trustOf(NO_VOTES, 2), trustOf({ ...NO_VOTES, right: 2 }, 2), trustOf({ ...NO_VOTES, right: 9, wrong: 1 }, 2), trustOf({ ...NO_VOTES, right: 9 }, null)],
    ["published", "confirmed", "questioned", "published"]);
});

test("a rodeo season is named for the year it ends in", () => {
  assert.deepEqual([seasonOf("2024-09-30", "rodeo", 10), seasonOf("2024-10-01", "rodeo", 10), seasonOf("2024-10-01", "calendar", 10), seasonOf("2024-10-01", "rodeo", 1), seasonOf(null, "rodeo", 10)],
    [2024, 2025, 2024, 2024, null]);
});

test("a season counts a run once and adds up every class", () => {
  const s = seasonRecap([line(), line({ class_name: "Youth", place: "3", money: 40 }), line({ event_ref: "2", horse: "SAMPLE OTHER", place: "Out", money: null, time_sec: null })]);
  assert.deepEqual({ ...s, horses: s.horses.length }, { runs: 1, won: 1, paid: 1, money: 140, shows: 2, horses: 1 });
});

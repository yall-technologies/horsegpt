// Results a member asked not to see: when a race page covers them, and which "past results" could be this very race.
import { test } from "node:test";
import assert from "node:assert/strict";
import { coversResults, mayBeThisRace } from "../../src/features/racing-fan/domain/race.ts";

const LONG = "Open Reining for horses that never won more than five hundred dollars anywhere";
const show = (over) => ({ status: "closed", race_date: "2026-06-03", source: "show", race_type: "Open Reining", ...over });
const past = (event_date, class_name = "Another Class") => ({ event_date, class_name });

test("covered as soon as there is a place to cover, official or not; never for somebody who doesn't ask", () => {
  const placed = [{ finish_pos: 1 }, { finish_pos: null }], blank = [{ finish_pos: null }];
  assert.equal(coversResults(true, show(), placed, []), true, "places in, class not final");
  assert.equal(coversResults(true, show({ status: "official" }), blank, []), true, "official");
  assert.equal(coversResults(true, show(), blank, [past("2026-06-03")]), true, "the run itself among past results");
  assert.equal(coversResults(true, show(), blank, [past("2026-05-01")]), false, "nothing in yet");
  assert.equal(coversResults(true, show({ status: "open" }), blank, []), false, "before the race");
  assert.equal(coversResults(false, show({ status: "official" }), placed, [past("2026-06-03")]), false, "doesn't hide results");
});

test("a past result counts as this race when its day or its class could be this one", () => {
  assert.equal(mayBeThisRace(show(), past("2026-06-02")), false, "an older show's other class");
  assert.equal(mayBeThisRace(show(), past("2026-06-03")), true, "same day");
  assert.equal(mayBeThisRace(show(), past(null)), true, "no day known");
  assert.equal(mayBeThisRace(show(), past("2026-06-01", "Open Reining")), true, "a show of several days carries its first day");
  assert.equal(mayBeThisRace(show({ race_type: LONG.slice(0, 60) }), past("2026-06-01", LONG)), true, "a race keeps 60 letters of a long class name");
  assert.equal(mayBeThisRace(show({ source: "typed" }), past("2026-06-01", "Open Reining")), false, "a typed race has no class");
});

import test from "node:test";
import assert from "node:assert/strict";
import { eventPhase, eventLabel, fixedStatusTag } from "../../lib/event-status.ts";
import { eventStatus } from "../../src/features/results-standings/domain/results-core.ts";

const now = new Date("2026-12-16T15:00:00Z");

test("the Wave 3 test event (Jan 16 2027) is upcoming on a December day", () => {
  const e = { startsOn: "2027-01-16", endsOn: "2027-01-16" };
  assert.equal(eventPhase(e, now), "upcoming");
  assert.equal(eventLabel(e, now).label, "Coming up");
  assert.equal(eventLabel({ ...e, resultsCount: 3 }, now).label, "Coming up", "results never show before an event is over");
  assert.equal(fixedStatusTag("live_now", e, now), "upcoming");
  assert.equal(fixedStatusTag("results_in", e, now), "upcoming");
  assert.equal(fixedStatusTag("closes_in_3d", e, now), "closes_in_3d");
});

test("live during its dates, finished after", () => {
  assert.equal(eventPhase({ startsOn: "2026-12-15", endsOn: "2026-12-17" }, now), "live");
  assert.equal(eventPhase({ startsOn: "2026-12-16", endsOn: null }, now), "live");
  assert.equal(eventPhase({ startsOn: "2026-12-10", endsOn: "2026-12-15" }, now), "finished");
  assert.equal(fixedStatusTag("upcoming", { startsOn: "2026-12-15", endsOn: "2026-12-17" }, now), "live_now");
});

test("Results in only when a finished event has results", () => {
  const done = { startsOn: "2026-12-01", endsOn: "2026-12-02" };
  assert.equal(eventLabel(done, now).label, "Finished");
  assert.equal(eventLabel({ ...done, resultsCount: 0 }, now).label, "Finished");
  assert.equal(eventLabel({ ...done, resultsCount: 4 }, now).label, "Results in");
  assert.equal(eventLabel({ ...done, resultsFinal: true }, now).label, "Final results");
  assert.equal(fixedStatusTag("live_now", done, now), "past");
});

test("the events card status agrees with the shared function", () => {
  const card = { id: "1", name: "x", startsOn: "2027-01-16", endsOn: "2027-01-16", city: null, producer: null, entriesCloseAt: null, resultsStatus: "in", entered: false, source: null };
  assert.equal(eventStatus(card, now).label, "Coming up");
  assert.equal(eventStatus({ ...card, startsOn: "2026-12-01", endsOn: "2026-12-02" }, now).label, "Results in");
  assert.equal(eventStatus({ ...card, startsOn: "2026-12-01", endsOn: "2026-12-02", resultsStatus: "none" }, now).label, "Finished");
});

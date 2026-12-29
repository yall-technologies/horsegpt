import test from "node:test";
import assert from "node:assert/strict";
import { eventPhase, eventLabel, eventLabelIn, fixedStatusTag } from "../../lib/event-status.ts";
import { eventStatus } from "../../lib/results-core.ts";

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

test("a show's day is the day where it is held, on its own evening and the evening before", () => {
  const show = { startsOn: "2026-12-27", endsOn: null };
  const at = (utc, tz = "America/Denver") => eventLabelIn(show, tz, new Date(utc)).label;
  assert.equal(at("2026-12-27T02:00:00Z"), "Coming up", "7 PM the evening before");
  assert.equal(at("2026-12-27T06:59:00Z"), "Coming up", "one minute before its day");
  assert.equal(at("2026-12-27T07:00:00Z"), "Live now");
  assert.equal(at("2026-12-28T02:00:00Z"), "Live now", "7 PM on show night");
  assert.equal(at("2026-12-28T07:00:00Z"), "Finished");
  assert.equal(at("2026-12-26T15:00:00Z", "Asia/Tokyo"), "Live now", "east of UTC its day starts early");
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

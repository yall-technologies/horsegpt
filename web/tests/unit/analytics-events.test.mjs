import { test } from "node:test";
import assert from "node:assert/strict";
import { DIRECTORY_EVENTS, cleanEventProps, isTrackedEvent, parseTrackProps, trackAttrs } from "../../src/features/admin-support/domain/analytics-events.ts";

test("directory events cover the spec 3.8 measures", () => {
  for (const e of ["directory_search", "directory_listing_view", "directory_contact_tap", "directory_claim_started", "directory_claim_finished", "directory_rider_link", "directory_removal_request"]) {
    assert.ok(DIRECTORY_EVENTS.includes(e), e);
  }
  assert.equal(isTrackedEvent("directory_search"), true);
  assert.equal(isTrackedEvent("$pageview"), false);
  assert.equal(isTrackedEvent(undefined), false);
});

test("only known keys with plain values are sent; typed words never are", () => {
  const out = cleanEventProps({ q: "jane roe 555-1234", phone: "5551234567", email: "a@b.c", has_query: true, results: 12, state: "TX", listing_id: "x".repeat(200), page: NaN, view: { a: 1 } });
  assert.deepEqual(Object.keys(out).sort(), ["has_query", "listing_id", "results", "state"]);
  assert.equal(out.listing_id.length, 80);
  assert.deepEqual(cleanEventProps(null), {});
});

test("data-track attributes round-trip and bad JSON is ignored", () => {
  const a = trackAttrs("directory_contact_tap", { listing_id: "mock-1", action: "call", name: "Double M" });
  assert.equal(a["data-track"], "directory_contact_tap");
  assert.deepEqual(parseTrackProps(a["data-track-props"]), { listing_id: "mock-1", action: "call" });
  assert.deepEqual(trackAttrs("directory_rider_link"), { "data-track": "directory_rider_link" });
  assert.deepEqual(parseTrackProps("{nope"), {});
  assert.deepEqual(parseTrackProps("[1,2]"), {});
});

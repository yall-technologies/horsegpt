import test from "node:test";
import assert from "node:assert/strict";
import { failedJobName, failedJobReason, inOrder, watchState } from "../../src/features/admin-studio/domain/job-words.ts";

const now = Date.parse("2026-12-25T02:00:00Z");
const row = (more = {}) => ({ id: "1", job_name: "emails", label: "Emails", state: "ok", waiting_since: null, checked_at: "2026-12-25T01:58:00Z", ...more });

test("a watch that went quiet is a problem even when every line says fine", () => {
  assert.equal(watchState([], now), "none");
  assert.equal(watchState([row()], now), "fine");
  assert.equal(watchState([row(), row({ state: "late" })], now), "stopped");
  assert.equal(watchState([row({ checked_at: "2026-12-25T00:44:00Z" })], now), "silent");
});

test("late jobs come first, then by name", () => {
  const names = inOrder([row({ label: "B" }), row({ label: "A" }), row({ label: "C", state: "late" })]).map((r) => r.label);
  assert.deepEqual(names, ["C", "A", "B"]);
});

test("a failed job is named by what it was about, and its reason is in plain words", () => {
  assert.equal(failedJobName("node-horsepages_listings-64aef138-1c2d-4e5f-8a9b-0c1d2e3f4a5b-10674"), "Record update: horsepages listings");
  assert.equal(failedJobName("evening_report"), "evening report");
  assert.equal(failedJobReason(null), "No reason was saved");
  assert.match(failedJobReason('duplicate key value violates unique constraint "things_home_uidx"'), /already there/);
  assert.doesNotMatch(failedJobReason('relation "x" does not exist'), /relation/);
});

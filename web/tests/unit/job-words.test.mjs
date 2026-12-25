import test from "node:test";
import assert from "node:assert/strict";
import { jobName, jobProblem, watchState } from "../../src/features/admin-studio/domain/job-words.ts";

const now = Date.parse("2026-12-25T01:00:00Z");
const row = (more = {}) => ({ id: "1", job_name: "horsegpt-care-tick", schedule: "* * * * *", state: "ok", last_ok: null, last_failed: null, due_by: null, checked_at: "2026-12-25T00:58:00Z", ...more });

test("job names read as words", () => {
  assert.equal(jobName("horsegpt-care-tick"), "Care tick");
  assert.equal(jobName("horsegpt_chat_housekeeping"), "Chat housekeeping");
  assert.equal(jobName("mail-sweep"), "Mail sweep");
});

test("a watch that went quiet is a problem even when every line says fine", () => {
  assert.equal(watchState([], now), "none");
  assert.equal(watchState([row()], now), "fine");
  assert.equal(watchState([row(), row({ state: "late" })], now), "stopped");
  assert.equal(watchState([row({ checked_at: "2026-12-25T00:44:00Z" })], now), "silent");
});

test("each way a job can stop has its own words", () => {
  const said = [row({ state: "off" }), row({ state: "gone" }), row({ state: "late" }),
    row({ state: "late", last_ok: "2026-12-24T00:00:00Z", last_failed: "2026-12-25T00:00:00Z" })].map(jobProblem);
  assert.equal(new Set(said).size, said.length);
  assert.match(said[3], /fails/);
});

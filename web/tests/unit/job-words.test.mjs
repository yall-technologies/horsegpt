import test from "node:test";
import assert from "node:assert/strict";
import { inOrder, watchState } from "../../src/features/admin-studio/domain/job-words.ts";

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

import test from "node:test";
import assert from "node:assert/strict";
import { ciFromRuns } from "../../src/core/observability/check-runs.ts";

const run = (name, conclusion, started_at = "1") => ({ name, status: conclusion ? "completed" : "in_progress", conclusion, started_at });

test("a change's checks read as failing, running, passing or not known", () => {
  assert.equal(ciFromRuns(null), "unknown");
  assert.equal(ciFromRuns([]), "unknown");
  assert.equal(ciFromRuns([run("a", "success"), run("b", "skipped")]), "passing");
  assert.equal(ciFromRuns([run("a", "success"), run("b", null)]), "pending");
  assert.equal(ciFromRuns([run("a", "failure"), run("b", null)]), "failing");
});

test("a re-run replaces the run before it, whatever order they come in", () => {
  const old = run("gate", "failure", "2026-12-25T00:01:00Z"), fresh = run("gate", "success", "2026-12-25T00:09:00Z");
  assert.equal(ciFromRuns([old, fresh]), "passing");
  assert.equal(ciFromRuns([fresh, old]), "passing");
});

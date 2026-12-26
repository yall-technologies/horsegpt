// Live numbers: the Mac Studio's jobs and the launch checks, read from what GitHub really holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countChecks } from "../../src/core/observability/count-checks.ts";
import { macJobs } from "../../src/core/observability/runner-jobs.ts";

test("only jobs that ran on the Mac Studio count, newest first", () => {
  const job = (name, conclusion, runner_name, completed_at, status = "completed") => ({ name, conclusion, runner_name, completed_at, status });
  assert.deepEqual(macJobs([
    job("backup", "success", "mac-studio-2", "2026-12-24T13:41:57Z"),
    job("drive / Drive sync and separate-copy restore", "failure", "mac-studio-4", "2026-12-24T13:42:05Z"),
    job("drive / backup drive unit tests", "skipped", "", "2026-12-24T13:41:57Z"),
    job("pull", "success", "mac-studio-1", "2026-12-24T13:40:00Z"),
    job("somebody else's", "success", "GitHub Actions 7", "2026-12-25T00:00:00Z"),
  ]), [
    { name: "Second copy of the backup, to Drive", result: "failing", atIso: "2026-12-24T13:42:05Z" },
    { name: "Database backup", result: "passing", atIso: "2026-12-24T13:41:57Z" },
    { name: "Results sites that refuse cloud computers", result: "passing", atIso: "2026-12-24T13:40:00Z" },
  ]);
  assert.deepEqual(macJobs([{ name: "backup", status: "in_progress", conclusion: null, started_at: "2026-12-25T06:00:00Z", completed_at: null, runner_name: "mac-studio-1" }]),
    [{ name: "Database backup", result: "pending", atIso: "2026-12-25T06:00:00Z" }]);
});

test("launch checks are counted from the gate's own list, and a page that isn't the list counts as nothing", () => {
  const list = readFileSync(new URL("../../../scripts/playbook/saas_departments.yaml", import.meta.url), "utf8");
  const real = countChecks(list);
  assert.equal(real?.total, 216);
  assert.equal(countChecks(list.replace("state: unfinished", "state: proven"))?.proven, (real?.proven ?? 0) + 1);
  assert.equal(countChecks("<html>Not found</html>"), null);
});

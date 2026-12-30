// Live numbers: the Mac Studio's jobs and the launch checks, read from what GitHub really holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countChecks } from "../../src/core/observability/count-checks.ts";
import { backupWords } from "../../src/core/observability/plain-words.ts";
import { stripValues } from "../../src/features/admin-studio/domain/strip-values.ts";
import { backupJob, macJobs } from "../../src/core/observability/runner-jobs.ts";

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

test("the last backup shows whatever computer ran it, and one failed part is a failed backup", () => {
  const part = (name, conclusion, completed_at, status = "completed") => ({ name, conclusion, status, completed_at, started_at: "2026-12-26T06:00:00Z", runner_name: "GitHub Actions 7" });
  const saved = part("backup", "success", "2026-12-26T06:09:00Z");
  const say = (...jobs) => backupWords(backupJob(jobs), (iso) => iso);
  assert.equal(say(saved, part("open the saved copy on another computer", "success", "2026-12-26T06:14:00Z")), "Last backup worked, 2026-12-26T06:14:00Z");
  assert.match(say(saved, part("open the saved copy on another computer", "failure", "2026-12-26T06:14:00Z")), /^Last backup failed/);
  assert.match(say(part("backup", "failure", "2026-12-26T06:09:00Z"), part("open", "skipped", "2026-12-26T06:09:00Z")), /^Last backup failed/);
  assert.match(say(saved, part("open", null, null, "in_progress")), /^Last backup running now/);
  assert.equal(say(), "Last backup not known");
  const home = { github: { ok: false }, website: { build: "unknown", onNewest: null }, runner: { lastJob: null, known: true }, database: { ok: true, openDlq: 0 },
    backup: backupJob([part("backup", "failure", "2026-12-26T06:09:00Z")]), finance: {}, ai: { monthSpentUsd: null, monthCapUsd: null, failedPct: null } };
  assert.match(Object.fromEntries(stripValues(home)).Database, /Last backup failed, Dec 26/);
});

test("launch checks are counted from the gate's own list, and a page that isn't the list counts as nothing", () => {
  const list = readFileSync(new URL("../../../scripts/playbook/saas_departments.yaml", import.meta.url), "utf8");
  const real = countChecks(list);
  const rows = list.split("\n").filter((line) => /^\s*- \{ id: SAAS-\d{3},/.test(line)).length;
  assert.equal(real?.total, rows);
  assert.ok(rows >= 216, "checks may be added, never removed");
  assert.equal(countChecks(list.replace("state: unfinished", "state: proven"))?.proven, (real?.proven ?? 0) + 1);
  assert.equal(countChecks("<html>Not found</html>"), null);
});

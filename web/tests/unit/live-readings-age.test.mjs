import test from "node:test";
import assert from "node:assert/strict";
import { stripValues } from "../../src/features/admin-studio/domain/strip-values.ts";
import { githubTime, waitingWords } from "../../src/core/observability/plain-words.ts";
import { KEEP_WITHOUT_KEY_S, turnAt } from "../../src/core/observability/reading-age.ts";
import { COMPARED_WORDS, countedChanges } from "../../src/core/observability/database-changes.ts";
import { runnerNote } from "../../src/core/observability/runner-jobs.ts";

const NOW = Date.parse("2026-12-25T02:00:00Z");
const minutesAgo = (m) => new Date(NOW - m * 60_000).toISOString();
const silent = {
  github: { ok: false, readAtIso: null, openPrCount: 0, checks: [] },
  website: { build: "unknown", onNewest: null },
  runner: { lastJob: null, known: false },
  database: { ok: true, openDlq: null },
  backup: null,
  finance: { stripeConfigured: true, ledgerEntries: null },
  ai: { monthSpentUsd: null, monthCapUsd: null, failedPct: null },
};

test("an old GitHub answer is not shown as a fresh one", () => {
  const turn = (minutes) => turnAt(KEEP_WITHOUT_KEY_S, NOW - minutes * 60_000);
  assert.equal(turn(0), turn(-19));
  assert.notEqual(turn(0), turn(20));
  assert.notEqual(turn(0), turn(1));
  assert.match(githubTime(minutesAgo(5)), /numbers are from \d/);
  assert.match(githubTime(null), /No fresh answer/);
});

test("a source that didn't answer reads as not known, never as zero or none", () => {
  const boxes = Object.fromEntries(stripValues(silent));
  for (const [name, words] of Object.entries(boxes)) {
    assert.match(words, /not known/i, name);
    assert.doesNotMatch(words, /\b0\b|No job on record|None waiting/, name);
  }
});

test("a real zero still reads as zero", () => {
  const boxes = Object.fromEntries(stripValues({
    ...silent,
    github: { ok: true, readAtIso: minutesAgo(1), openPrCount: 0, checks: [] },
    runner: { lastJob: null, known: true },
    database: { ok: true, openDlq: 0 },
    finance: { stripeConfigured: true, ledgerEntries: 0 },
    ai: { monthSpentUsd: 0, monthCapUsd: 500, failedPct: 0 },
  }));
  assert.equal(boxes["Code changes"], "None waiting");
  assert.equal(boxes["Mac Studio"], "No job on record");
  assert.equal(boxes.Database, "Working, failed jobs: 0. Last backup not known");
  assert.equal(boxes.Payments, "Connected, records: 0");
  assert.equal(boxes["AI cost this month"], "$0.00 of $500.00. AI calls that failed in the last day: 0%");
});

test("checks are only claimed for the changes that were looked at", () => {
  assert.equal(waitingWords(12, ["passing", "passing"]), "12 waiting, newest 2: checks passed");
  assert.equal(waitingWords(2, ["passing", "failing"]), "2 waiting, checks failed");
  assert.equal(waitingWords(3, []), "3 waiting, newest 0: checks not known");
});

test("a missing job list is said out loud", () => {
  assert.match(runnerNote(0, 2), /didn't answer/);
  assert.match(runnerNote(1, 2), /newer job may be missing/);
  assert.match(runnerNote(2, 2), /Between jobs/);
});

test("only change files are counted, and a list that didn't load is not zero", () => {
  assert.equal(countedChanges(null), null);
  assert.equal(countedChanges([]), 0);
  assert.equal(countedChanges([{ name: "20261223086500_horsegpt_a.sql", type: "file" }, { name: "README", type: "file" }, { name: "old", type: "dir" }]), 1);
  assert.match(COMPARED_WORDS.failing, /code, site and database/);
});

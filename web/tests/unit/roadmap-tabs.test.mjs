// Phase tabs come from live roadmap rows: unique pillars, sequence order, and summary counts.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OVERVIEW_TAB,
  laneOf,
  overviewSummaries,
  parseTab,
  phasesFromRows,
  rowsInPhase,
  summarizePhase,
} from "../../src/features/admin-studio/domain/roadmap-view.ts";

const rows = [
  { id: "1", item_id: "E-A", kind: "epic", parent_id: null, sequence_order: 20, pillar: "PX", title: "Later epic", spec: "lane=rebuild", source_citation: "drive:x", status: "APPROVED_FOR_BUILD", schema_migrated: false, ui_wired: false, e2e_tested: false, gate_sh_passed: false, prod_sha_verified: false, live_commit_sha: null, updated_at: "" },
  { id: "2", item_id: "S-A-01", kind: "story", parent_id: "E-A", sequence_order: 21, pillar: "PX", title: "Later story", spec: "lane=rebuild | owner=Claude", source_citation: "drive:x", status: "DONE_LIVE", schema_migrated: true, ui_wired: true, e2e_tested: true, gate_sh_passed: true, prod_sha_verified: true, live_commit_sha: "abcdef1", updated_at: "" },
  { id: "3", item_id: "E-B", kind: "epic", parent_id: null, sequence_order: 10, pillar: "PZ", title: "First epic", spec: "lane=process", source_citation: "drive:y", status: "APPROVED_FOR_BUILD", schema_migrated: false, ui_wired: false, e2e_tested: false, gate_sh_passed: false, prod_sha_verified: false, live_commit_sha: null, updated_at: "" },
  { id: "4", item_id: "S-B-01", kind: "story", parent_id: "E-B", sequence_order: 11, pillar: "PZ", title: "First story", spec: "lane=process", source_citation: "drive:y", status: "APPROVED_FOR_BUILD", schema_migrated: false, ui_wired: false, e2e_tested: false, gate_sh_passed: false, prod_sha_verified: false, live_commit_sha: null, updated_at: "" },
];

test("phases follow the earliest sequence_order, never a hardcoded P0-P9 list", () => {
  assert.deepEqual(phasesFromRows(rows), ["PZ", "PX"]);
});

test("unknown tab falls back to overview; known phase stays selected", () => {
  const phases = phasesFromRows(rows);
  assert.equal(parseTab(undefined, phases), OVERVIEW_TAB);
  assert.equal(parseTab("PX", phases), "PX");
  assert.equal(parseTab("P0", phases), OVERVIEW_TAB);
});

test("phase summary counts live, approved, epics, stories and progress from the rows", () => {
  const summary = summarizePhase("PX", rows);
  assert.equal(summary.total, 2);
  assert.equal(summary.epics, 1);
  assert.equal(summary.stories, 1);
  assert.equal(summary.doneLive, 1);
  assert.equal(summary.approved, 1);
  assert.equal(summary.progress, 50);
  assert.deepEqual(rowsInPhase(rows, "PZ").map((r) => r.item_id), ["E-B", "S-B-01"]);
  assert.equal(overviewSummaries(rows).length, phasesFromRows(rows).length);
});

test("lane is read from the spec, not a static table", () => {
  assert.equal(laneOf("lane=process | owner=Claude"), "process");
  assert.equal(laneOf("app=admin-studio | lane=road | owner=Andy"), "road");
  assert.equal(laneOf("no lane here"), "");
});

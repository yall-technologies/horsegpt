// Admin edits what the AI is told: every {{place}} stays, and each instruction shows its use and the version to go back to.
import { test } from "node:test";
import assert from "node:assert/strict";
import { placesIn, promptProblem } from "../../src/features/admin-support/domain/check-prompt.ts";
import { promptRows } from "../../src/features/admin-support/domain/prompt-row.ts";

test("wording is saved only when the places the app fills in are all there, and no new ones", () => {
  const now = "Today is {{today}}. {{shortcuts}} Again: {{today}}.";
  assert.deepEqual(placesIn(now), ["shortcuts", "today"]);
  assert.equal(promptProblem("On {{today}}: {{shortcuts}}", now), null);
  assert.match(promptProblem("On {{today}}.", now), /Keep \{\{shortcuts\}\}/);
  assert.match(promptProblem(`${now} {{name}}`, now), /Take out \{\{name\}\}/);
  assert.match(promptProblem("  ", now), /can't be empty/);
});

test("each instruction shows once, with its use, its wording now and the version before", () => {
  const v = (key, version, active, notes) => ({ key, version, active, notes, body: `${key} ${version}`, created_at: "2026-12-25" });
  const rows = promptRows([v("b", 1, true, "For b"), v("a", 2, true, "shorter"), v("a", 1, false, "For a"), v("c", 1, false, "off")]);
  assert.deepEqual(rows.map((r) => [r.key, r.about, r.body, r.last, r.before]), [["a", "For a", "a 2", "shorter", 1], ["b", "For b", "b 1", null, null]]);
});

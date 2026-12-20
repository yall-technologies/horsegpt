import { test } from "node:test";
import assert from "node:assert/strict";
import { rcSteps } from "../../src/features/admin-studio/domain/change-request-view.ts";

const base = {
  id: "11111111-1111-4111-8111-111111111111",
  change_type: "rescope",
  item_id: "S-0-04-05",
  rationale: "Log the governance path before YAML edits.",
  pr_link: null,
  requested_by: null,
  approval_status: "proposed",
  approved_by: null,
  approved_at: null,
  inspector_verdict: null,
  merge_commit: null,
  lesson_ref: null,
  created_at: "",
  updated_at: "",
};

test("RC-1 is done when a request is logged; later steps stay open until their fields exist", () => {
  const steps = rcSteps(base);
  assert.deepEqual(steps.map((s) => s.id), ["RC-1", "RC-2", "RC-3", "RC-4", "RC-5", "RC-6"]);
  assert.equal(steps[0].done, true);
  assert.equal(steps[1].done, false);
  assert.equal(steps[3].done, false);
});

test("RC-2 and RC-4 flip when a PR link and Kinnon's decision are recorded", () => {
  const steps = rcSteps({
    ...base,
    pr_link: "https://github.com/yall-technologies/horsegpt/pull/50",
    approval_status: "accepted",
    approved_by: "22222222-2222-4222-8222-222222222222",
    approved_at: "2026-12-20T00:00:00Z",
  });
  assert.equal(steps.find((s) => s.id === "RC-2")?.done, true);
  assert.equal(steps.find((s) => s.id === "RC-4")?.done, true);
  assert.equal(steps.find((s) => s.id === "RC-5")?.done, false);
});

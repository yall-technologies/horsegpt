import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePlanLimits } from "../../src/features/admin-support/domain/parse-plan-limits.ts";

const row = { slug: "plus", name: "Plus", per_seat: false, active: true, daily_cap: 100, photo_pdf_per_day: 25, deep_per_day: null,
  paper_reads_per_day: 100, research_per_month: 10, model_choice: true, priority: "none", storage_gb: 100 };
const form = (over = {}) => {
  const v = { daily_cap: "100", photo_pdf_per_day: "25", deep_per_day: "", paper_reads_per_day: "100", research_per_month: "10",
    model_choice: "true", priority: "none", storage_gb: "100", ...over };
  return (k) => (k in v ? v[k] : null);
};

test("nothing typed differently means an empty change", () => {
  assert.deepEqual(parsePlanLimits(row, form()), { patch: {} });
});
test("only changed limits are sent, with the right types", () => {
  assert.deepEqual(parsePlanLimits(row, form({ daily_cap: "150", deep_per_day: "20", model_choice: "false", priority: "first" })),
    { patch: { daily_cap: 150, deep_per_day: 20, model_choice: false, priority: "first" } });
});
test("empty Deep box means every question may use Deep (null)", () => {
  assert.deepEqual(parsePlanLimits({ ...row, deep_per_day: 5 }, form()), { patch: { deep_per_day: null } });
});
test("bad numbers, empty counts and unknown choices are refused in plain words", () => {
  for (const bad of [{ daily_cap: "-1" }, { daily_cap: "1.5" }, { daily_cap: "" }, { storage_gb: "abc" }, { storage_gb: "9999999" },
    { priority: "vip" }, { model_choice: "yes" }]) {
    assert.ok("error" in parsePlanLimits(row, form(bad)), JSON.stringify(bad));
  }
});

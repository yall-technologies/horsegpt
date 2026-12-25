import { test } from "node:test";
import assert from "node:assert/strict";
import { inPullOrder, pullState, pullSummary } from "../../src/features/ingestion/domain/pull-words.ts";
import { lastRunWords } from "../../src/features/ingestion/domain/worker-gate.ts";
import { sloLine } from "../../src/features/admin-studio/domain/slo-words.ts";
import { foundByLook, lookWords } from "../../src/features/admin-studio/domain/watch-words.ts";
import { webFinds } from "../../src/features/open-ag/domain/web-finds.ts";
import { lineState } from "../../src/features/proactive-ai/domain/trigger-feeds.ts";

const NOW = Date.parse("2026-12-25T12:00:00Z");
const pull = (o) => ({ slug: "a", name: "A", enabled: true, has_loader: true, last_status: "ok", last_finished_at: "2026-12-19T00:00:00Z", next_pull_at: "2026-12-26T00:00:00Z", open_alerts: "", ...o });

test("a source says never loaded, overdue or needs a look, never just On", () => {
  assert.equal(pullState(pull({}), NOW), "fine");
  assert.equal(pullState(pull({ last_finished_at: null, last_status: null }), NOW), "never");
  assert.equal(pullState(pull({ next_pull_at: "2026-12-20T00:00:00Z" }), NOW), "late");
  assert.equal(pullState(pull({ open_alerts: "quality_failed" }), NOW), "alert");
  assert.equal(pullState(pull({ enabled: false }), NOW), "off");
  const rows = [pull({ slug: "b", name: "B", last_finished_at: null }), pull({ next_pull_at: "2026-12-20T00:00:00Z" })];
  assert.deepEqual(inPullOrder(rows, NOW).map((r) => r.row.slug), ["a", "b"]);
  assert.deepEqual(pullSummary(rows, NOW), { loaded: 1, total: 2, overdue: 1, newest: "2026-12-19T00:00:00Z" });
});

test("a job with no run on record never ran, whatever its last exit says", () => {
  assert.equal(lastRunWords(true, "no-work", null), "Never run");
  assert.equal(lastRunWords(true, "worked", "2026-12-25T00:00:00Z"), "Last run did its work");
});

test("a limit nobody measured is never called fine", () => {
  const r = { databaseOk: true, openFailedJobs: 0, linksToFix: null, aiSpentUsd: 12, aiCapUsd: 500, apiKeys: 0 };
  const rule = (rule_key, threshold_int = 1) => ({ rule_key, label: "", threshold_int, enabled: true });
  assert.equal(sloLine(rule("dlq_open"), r).over, false);
  assert.equal(sloLine(rule("dlq_open"), { ...r, openFailedJobs: 1 }).over, true);
  assert.equal(sloLine(rule("health_ai"), { ...r, aiSpentUsd: 500 }).over, true);
  assert.equal(sloLine(rule("health_db"), { ...r, databaseOk: false }).over, true);
  for (const key of ["graph_drift", "api_error", "signal_speed_ms"]) assert.equal(sloLine(rule(key), r).over, null);
});

test("a rule change on a page where no look saw one was typed in, not found", () => {
  const url = "https://example.com/rules";
  const page = (last_checked, last_status = 200, last_changed = null) => ({ id: "1", url, last_status, last_checked, last_changed });
  assert.equal(foundByLook(url, [page(null, null)]), false);
  assert.equal(foundByLook(url, [page("2026-12-25T00:00:00Z")]), false);
  assert.equal(foundByLook(url, [page("2026-12-25T00:00:00Z", 200, "2026-12-25T00:00:00Z")]), true);
  assert.equal(foundByLook(url, [page("2026-12-25T00:00:00Z", 404)]), true);
  assert.equal(lookWords(page(null, null)), "Never looked at");
  assert.equal(lookWords(page("2026-12-25T00:00:00Z", 404)), "The page is gone");
  assert.equal(lookWords(page("2026-12-25T00:00:00Z", 500)), "Couldn't be read");
});

test("a web find needs its page, over a safe link", () => {
  const row = (web_sources) => ({ id: "1", subject_ref: "Coggins", field: "good_for", value: "12 months", web_sources });
  assert.equal(webFinds([row(null), row({ url_canonical: "http://example.com", domain: "example.com" })]).length, 0);
  assert.equal(webFinds([row({ url_canonical: "https://example.com/a", domain: "example.com" })])[0].says, "good for: 12 months");
});

test("a card nothing sends says so", () => {
  const line = { key: "a", label: "A", built: true, lastAt: null, failed: false };
  assert.deepEqual([line, { ...line, built: false }, { ...line, failed: true }, { ...line, lastAt: "2026-12-16T00:00:00Z" }].map(lineState), ["waiting", "off", "unknown", "sent"]);
});

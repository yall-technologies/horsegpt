// Unit tests for the speed and accuracy numbers on Admin, AI & Cost.   node --test tests/unit/ai-monitor.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { differences, mark, newestReal, pair, seconds, share, sorted } from "../../src/features/admin-support/domain/ai-monitor.ts";
import { parseTestRun } from "../../src/features/admin-support/domain/parse-test-run.ts";

const run = (id, more = {}) => ({ id, kind: "chat", real_ai: true, model: "big", code_version: "abc1234", test_set: "Sample 100", started_at: "2026-12-01T10:00:00Z",
  passed: 7, total: 10, right_count: 7, handed_on: 2, unproven: 1, wrong: 0, ...more });
const ids = ({ before, after }) => [before?.id ?? null, after?.id ?? null];

test("a number nobody measured is unknown, never met", () => {
  assert.equal(mark(null, 8), "unknown");
  assert.equal(mark(null, 30, "more"), "unknown");
  assert.equal(seconds(null), null);
  assert.equal(seconds(undefined), null);
});
test("a target is met at the number itself, and missed just past it", () => {
  assert.deepEqual([mark(8, 8), mark(8.01, 8), mark(0, 0), mark(1, 0)], ["met", "missed", "met", "missed"]);
  assert.deepEqual([mark(30, 30, "more"), mark(29.9, 30, "more")], ["met", "missed"]);
  assert.equal(seconds(13120), 13.12);
});
test("the target reads the newest run a real AI answered, never a pretend one or an unsorted one", () => {
  const runs = [run("pretend", { real_ai: false }), run("old kind", { wrong: null }), run("paper", { kind: "paper" }), run("real", { wrong: 3 }), run("older")];
  assert.equal(newestReal(runs, "chat").id, "real");
  assert.equal(newestReal(runs, "paper").id, "paper");
  assert.equal(newestReal([runs[0]], "chat"), null);
  assert.equal(sorted(runs[1]), false);
});
test("side by side is the newest run and the earlier one most like it", () => {
  const runs = [run("new"), run("other questions", { test_set: "Sample 20" }), run("pretend", { real_ai: false }), run("other model", { model: "small" }), run("alike")];
  assert.deepEqual(ids(pair(runs, "chat")), ["alike", "new"]);
  assert.deepEqual(ids(pair(runs.slice(0, 4), "chat")), ["other model", "new"]);
  assert.deepEqual(ids(pair(runs.slice(0, 2), "chat")), ["other questions", "new"]);
  assert.deepEqual(ids(pair(runs.slice(0, 1), "chat")), [null, "new"]);
  assert.deepEqual(ids(pair(runs, "paper")), [null, null]);
});
test("a pick wins, a run is never beside itself, and an unknown pick is ignored", () => {
  const runs = [run("a"), run("b"), run("c")];
  assert.deepEqual(ids(pair(runs, "chat", { before: "c", after: "b" })), ["c", "b"]);
  assert.deepEqual(ids(pair(runs, "chat", { before: "a", after: "a" })), ["b", "a"]);
  assert.deepEqual(ids(pair(runs, "chat", { before: "nope", after: "nope" })), ["b", "a"]);
});
test("runs that can't be compared say why", () => {
  assert.deepEqual(differences(run("a"), run("b")), []);
  assert.deepEqual(differences(run("a", { total: 20 }), run("b")), ["questions"]);
  assert.deepEqual(differences(run("a", { test_set: "x", real_ai: false, model: "small" }), run("b")), ["questions", "pretend", "model"]);
});
test("a share needs a count and a total", () => {
  assert.deepEqual([share(8, 48), share(0, 5), share(null, 5), share(1, 0), share(1, null)], [17, 0, null, null, null]);
});

const NOW = Date.parse("2026-12-29T00:00:00Z");
const typed = { kind: "chat", real_ai: "true", model: " big ", test_set: "Sample 100", code_version: "ABC1234", ran_at: "2026-12-28T10:30", right: "71", handed_on: "20", unproven: "8", wrong: "1" };
const parse = (more = {}) => parseTestRun((k) => ({ ...typed, ...more })[k] ?? "", NOW);
test("a typed run is read as UTC, trimmed, with its counts", () => {
  assert.deepEqual(parse(), { run: { kind: "chat", real_ai: true, model: "big", test_set: "Sample 100", code_version: "abc1234", ran_at: "2026-12-28T10:30:00.000Z", right: 71, handed_on: 20, unproven: 8, wrong: 1 } });
  assert.equal(parse({ real_ai: "false" }).run.real_ai, false);
});
test("each wrong field gives its own plain reason", () => {
  for (const [bad, why] of [[{ kind: "video" }, /what was tested/], [{ real_ai: "" }, /who answered/], [{ model: " " }, /model's name/], [{ test_set: "x" }, /test questions/], [{ code_version: "main" }, /code version/],
    [{ ran_at: "yesterday" }, /day and time/], [{ ran_at: "2026-12-30T00:00" }, /hasn't come yet/], [{ wrong: "" }, /whole number/], [{ right: "1.5" }, /whole number/], [{ right: "-1" }, /whole number/], [{ right: "100001" }, /whole number/],
    [{ right: "0", handed_on: "0", unproven: "0", wrong: "0" }, /nothing to save/]]) assert.match(parse(bad).error ?? "saved", why);
});

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
test("every reason, setting name and setting note has Spanish", () => {
  const es = JSON.parse(read("src/core/i18n/es-ui.json"));
  const reasons = [...read("src/features/admin-support/domain/parse-test-run.ts").matchAll(/error: "([^"]+)"/g)].map((m) => m[1]);
  assert.equal(reasons.length, 9);
  const settings = [...read("supabase/migrations/20261226169960_horsegpt_ai_monitor.sql").matchAll(/^ {2}\('ai_target_\w+', '\d+'::jsonb, false, false, '([^']+)', .*null, false, '([^']+)', 'AI targets'/gm)].flatMap((m) => [m[1], m[2]]);
  assert.equal(settings.length, 14);
  for (const said of [...reasons, ...settings, "AI targets"]) assert.ok(es[said], `no Spanish for: ${said}`);
});

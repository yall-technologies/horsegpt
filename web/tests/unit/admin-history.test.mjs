// The history, alerts and evening report read in plain words.
//   node --test tests/unit
import test from "node:test";
import assert from "node:assert/strict";
import { actionWords, changeLines, dayAfter, dayStart, exportCells, isDay, targetWords } from "../../src/features/admin-support/domain/history-words.ts";
import { alertWords, changeWords, limitWords, reportLines, watchAmount } from "../../src/features/admin-support/domain/evening-report.ts";
import { csvLine } from "../../lib/expense-csv.ts";

const ID = "11111111-2222-3333-4444-555555555555";
const names = new Map([[ID, "Sample Rider"]]);
const nobody = new Map();

test("actions read as words, including ones nobody listed", () => {
  assert.equal(actionWords("source.set"), "Changed a data source");
  assert.equal(actionWords("rule.asked"), "Asked for a rule change");
  assert.equal(actionWords("some_new.thing_done"), "Some new thing done");
});

test("what it was done to never shows a record number", () => {
  assert.equal(targetWords("member", ID, names), "Member: Sample Rider");
  assert.equal(targetWords("member", ID, nobody), "Member");
  assert.equal(targetWords("rule_plan", "health/tickets_late.limit", nobody), "Rule: Tickets late limit");
  assert.equal(targetWords("word_list", "sample words", nobody), "Words: sample words");
  assert.equal(targetWords(null, null, nobody), null);
});

test("was and became show as one line a changed field", () => {
  assert.deepEqual(changeLines({ value: 3 }, { value: 5 }, "setting.update", nobody), ["Value: was 3, now 5"]);
  assert.deepEqual(changeLines({ role: "helper", refund_limit_cents: 500 }, { role: "helper", refund_limit_cents: 2500 }, "staff.save", nobody),
    ["Refund limit: was $5.00, now $25.00"]);
  assert.deepEqual(changeLines(null, { assigned_to: ID, urgency: "high", labels: ["billing"] }, "ticket.sort", names),
    ["Given to: Sample Rider", "Urgency: high", "Labels: billing"]);
  assert.deepEqual(changeLines(null, { session: ID }, "impersonation.look", nobody), []);
  assert.deepEqual(changeLines({ role: "owner" }, null, "staff.remove", nobody), ["Role: was owner"]);
});

test("a data source change is compared under the same names", () => {
  const was = { id: ID, enabled: true, cadence_minutes: 60, rate_per_minute: 10, updated_at: "2026-01-01T00:00:00Z" };
  assert.deepEqual(changeLines(was, { running: false }, "source.set", nobody), ["Running: was yes, now no"]);
  assert.deepEqual(changeLines({ killed: true, ai_allowed: false }, { running: true, ai_reads: false }, "source.set", nobody), ["Running: was no, now yes"]);
});

test("days are real and start at midnight Central, summer and winter", () => {
  assert.equal(isDay("2026-02-30"), false);
  assert.equal(isDay("2026-12-26"), true);
  assert.equal(isDay(null), false);
  assert.equal(dayStart("2026-12-26"), "2026-12-26T06:00:00.000Z");
  assert.equal(dayStart("2026-07-01"), "2026-07-01T05:00:00.000Z");
  assert.equal(dayAfter("2026-12-31"), "2027-01-01");
});

test("a saved file cannot run a formula", () => {
  const cells = exportCells({ at: "2026-12-26T12:00:00Z", actor_name: "=HYPERLINK(1)", action: "words.stop", target_kind: "word_list", target_id: "@sample",
    was: null, became: { does: "stop" }, reason: 'said "no", twice' }, nobody);
  const line = csvLine(cells);
  assert.match(line, /,'=HYPERLINK\(1\),/);
  assert.match(line, /"said ""no"", twice"/);
  assert.equal(cells[5], "What happens: stop");
});

test("alerts read in plain words, and other alerts keep their message", () => {
  assert.deepEqual(alertWords("dlq_open:2026-12-26", "Open dead letters: 2"), { text: "Record updates that failed to go through: 2", href: "/admin/dlq" });
  assert.deepEqual(alertWords("health_ai:2026-12-26", "AI monthly cap: 1"), { text: "AI spending at or over the monthly limit", href: "/admin/ai" });
  assert.deepEqual(alertWords("2026-12", "A payment failed"), { text: "A payment failed", href: null });
  assert.equal(watchAmount("health_ai", 0), "No");
});

test("the report compares with the one before", () => {
  assert.equal(changeWords("new_members", 5, 3, "Dec 25"), "Up 2 from Dec 25");
  assert.equal(changeWords("new_members", 1, 3, "Dec 25"), "Down 2 from Dec 25");
  assert.equal(changeWords("new_members", 3, 3, "Dec 25"), "Same as Dec 25");
  assert.equal(changeWords("new_members", 3, null, "Dec 25"), null);
  const parts = reportLines({ new_members: 2, ai_month_usd: 12.5, waiting: { reports_waiting: 4, unknown_key: 9 } }, { new_members: 2, ai_month_usd: 10 }, "Dec 25");
  assert.deepEqual(parts.day.map((l) => [l.label, l.value, l.change]), [["New members", "2", "Same as Dec 25"], ["AI cost so far this month", "$12.50", "Up $2.50 from Dec 25"]]);
  assert.deepEqual(parts.waiting.map((l) => [l.label, l.value, l.change]), [["Reports waiting for a look", "4", null]]);
  assert.deepEqual(reportLines(null, null, ""), { day: [], waiting: [] });
});

test("a count says where it stands against its alert limit, and a yes or no line has no number", () => {
  const w = (amount, more = {}) => limitWords({ rule_key: "dlq_open", amount, threshold: 1, enabled: true, ...more });
  assert.equal(w(0), "Alerts when it reaches 1.");
  assert.equal(w(1), "At the alert limit of 1.");
  assert.equal(w(2), "Over the alert limit of 1.");
  assert.equal(w(2, { enabled: false }), "Alert is off.");
  assert.doesNotMatch(w(0, { rule_key: "health_ai" }), /\d/);
});

// The evening report's rows: money as money, counts as counts, and an old empty report is empty, not zeros.
import { test } from "node:test";
import assert from "node:assert/strict";
import { eveningRows } from "../../src/features/admin-studio/domain/evening-rows.ts";

const counts = { joined: 2, opened_app: 1204, first_horses: 0, page_claims: 0, invites_sent: 1, invites_used: 0, questions: 9, ai_failed: 1, ai_cost_cents: 412, plan_money_cents: 2000 };

test("today sits next to the last 7 days, with money in dollars", () => {
  const rows = eveningRows({ report_day: "2026-12-24", status: "sent", body: { today: counts, week: { ...counts, joined: 11 } } });
  assert.deepEqual(rows[0], { label: "New members", today: "2", week: "11" });
  assert.equal(rows.find((r) => r.label === "AI cost").today, "$4.12");
  assert.equal(rows.find((r) => r.label === "Members who opened the app").today, "1,204");
});

test("a report without numbers shows none", () => {
  assert.deepEqual(eveningRows({ report_day: "2026-12-01", status: "ready", body: {} }), []);
});

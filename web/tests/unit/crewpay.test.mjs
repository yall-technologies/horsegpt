// CrewPay: the AI's lookup starts off, and the sums and words the screens show.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { twoStepLoad } from "../../src/features/chat-ai/domain/tool-loader.ts";
import { scopedToolNames } from "../../src/features/chat-ai/domain/tool-scope.ts";
import { toPay } from "../../src/features/crew-payroll/domain/to-pay.ts";
import { lessonsLeft } from "../../src/features/crew-payroll/domain/lessons.ts";
import { papersFor, paperState } from "../../src/features/crew-payroll/domain/papers.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const list = (s) => s.split(",");

test("the AI's lookup is off at the start, comes up for crew questions once it's on, and names what the code has", () => {
  const m = /\('(\w+)', '([\w-]+)', 'read', (true|false), (true|false), '\{(.*?)\}', '\{(.*?)\}', '\{(.*?)\}'/.exec(read("supabase/migrations/20261227030500_horsegpt_crewpay_ai_lookup.sql"));
  const row = { tool_key: m[1], app_id: m[2], risk_tier: "read", enabled: m[3] === "true", always_on: m[4] === "true", ai_tools: list(m[5]), words: list(m[6]), pages: list(m[7]) };
  const names = (r, q) => [...scopedToolNames(twoStepLoad(q, [r]).tools)];
  assert.equal(row.enabled, false);
  assert.deepEqual(names(row, "how many crew hours do I owe"), []);
  assert.deepEqual(names({ ...row, enabled: true }, "how many crew hours do I owe"), ["hours_to_pay"]);
  assert.deepEqual(row.ai_tools, [...read("src/features/crew-payroll/services/ai-tools.ts").matchAll(/^ {4}(\w+): tool\(/gm)].map((x) => x[1]));
});

test("what is owed: ready hours, day work, hours waiting, two people with one name kept apart, and nobody with nothing", () => {
  const crew = [{ id: "a", name: "Sam", pay_by: "hour" }, { id: "b", name: "Sam", pay_by: "hour" }, { id: "c", name: "Al", pay_by: "day" }, { id: "d", name: "Jo", pay_by: "hour" }];
  const work = [{ crew_id: "a", qty: "4.50", amount_cents: 9000 }, { crew_id: "a", qty: 1, amount_cents: 2000 }, { crew_id: "c", qty: 2, amount_cents: 30000 }];
  const clocked = [{ crew_id: "b", name: "Sam", hours: 3, ok_hours: null }, { crew_id: "a", name: "Sam", hours: 4.5, ok_hours: 4.5 }, { crew_id: "b", name: "Sam", hours: null, ok_hours: null }, { crew_id: null, name: "Pat", hours: 2, ok_hours: null }];
  assert.deepEqual(toPay(crew, work, clocked), [
    { name: "Sam", paid_by: "hour", hours_ready: 5.5, other_work_ready: 0, pay_before_overtime_dollars: 110, clocked_hours_waiting_for_yes: 0 },
    { name: "Sam", paid_by: "hour", hours_ready: 0, other_work_ready: 0, pay_before_overtime_dollars: 0, clocked_hours_waiting_for_yes: 3 },
    { name: "Al", paid_by: "day", hours_ready: 0, other_work_ready: 2, pay_before_overtime_dollars: 300, clocked_hours_waiting_for_yes: 0 },
  ]);
});

test("papers go by who the person is, and a paper runs out the day after its last day", () => {
  const kinds = ["everyone", "employee", "contractor", "h2a", "under_18", "student"].map((who) => ({ who }));
  const who = (w, t, young) => papersFor(kinds, { worker_type: w }, t, young).map((k) => k.who);
  assert.deepEqual(who("employee", { h2a: true, student: false }, false), ["everyone", "employee", "h2a"]);
  assert.deepEqual(who("trade", undefined, true), ["everyone", "contractor", "under_18"]);
  const at = (runs_out_on) => paperState({ runs_out_on }, "2026-12-27", "2027-01-26");
  assert.deepEqual([paperState(undefined, "2026-12-27", "2027-01-26"), at(null), at("2026-12-26"), at("2026-12-27"), at("2027-01-26"), at("2027-01-27")], ["missing", "ok", "over", "soon", "soon", "ok"]);
  assert.equal(lessonsLeft([{ kind: "earned", lessons: "3" }, { kind: "used", lessons: 0.5 }]), 2.5);
});

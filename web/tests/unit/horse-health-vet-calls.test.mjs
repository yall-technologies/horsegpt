// Which saved checks put "call your vet" on the health home page.   node --test tests/unit/horse-health-vet-calls.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { needsYou } from "../../src/features/horse-health/domain/needs-you.ts";
import { checkPapers } from "../../src/features/horse-health/domain/papers.ts";
import { vetCalls } from "../../src/features/horse-health/domain/vet-calls.ts";
import { VITALS } from "../../lib/vitals.ts";

const T = "2027-01-10", HORSES = [{ id: "h", foalYear: 2015 }];
let n = 0;
const row = (kind, on, details) => ({ id: String(++n), animal_id: "h", kind, occurred_on: on, details, created_at: `${on}T12:00:00Z` });
const lam = (on, level, signs = ["heat"]) => row("lameness_check", on, { tool: "laminitis_check", level, signs, risks: [], score: 9 });
const feet = (on, pulse) => row("digital_pulse", on, { tool: "foot_log", feet: { lf: { pulse, heat: pulse === "bounding" ? "hot" : "normal" } } });
const temp = (on, temp_f) => row("measurement", on, { vitals: true, temp_f });
const found = (...rows) => vetCalls(HORSES, rows.sort((a, b) => b.occurred_on.localeCompare(a.occurred_on)), T, VITALS).map((c) => `${c.what} ${c.on}`);

test("a dangerous temperature, laminitis check or foot check each count", () => {
  assert.deepEqual(found(temp(T, 105)), [`vitals ${T}`]);
  assert.deepEqual(found(lam(T, "now")), [`laminitis ${T}`]);
  assert.deepEqual(found(lam(T, "high")), [`laminitis ${T}`]);
  assert.deepEqual(found(feet(T, "bounding")), [`feet ${T}`]);
});
test("good checks, other kinds of lameness records and other horses don't", () => {
  assert.deepEqual(found(temp(T, 100), lam(T, "watch"), feet(T, "normal"), row("lameness_check", T, { grade: 4 })), []);
  assert.deepEqual(found({ ...lam(T, "now"), animal_id: "other" }), []);
});
test("the worst check of a day counts, a better one on a later day clears it, and a week ends it", () => {
  assert.deepEqual(found(lam(T, "low"), lam(T, "now")), [`laminitis ${T}`]);
  assert.deepEqual(found(lam(T, "low"), lam("2027-01-09", "now")), []);
  assert.deepEqual(found(lam("2027-01-03", "now")), ["laminitis 2027-01-03"]);
  assert.deepEqual(found(lam("2027-01-02", "now")), []);
});
test("needs you puts them first, with the positive Coggins in the papers' own words", () => {
  const papers = new Map([["h", checkPapers({ coggins: { kind: "coggins", date: T, result: "Positive" } }, { on: T, from: null, to: [] }, [], {})], ["ok", checkPapers({}, { on: T, from: null, to: [] }, [], {})]]);
  const got = needsYou({ papers, calls: vetCalls(HORSES, [lam(T, "now")], T, VITALS), plans: [], asks: [], notes: [], alerts: [], names: new Map([["h", "Sample"], ["ok", "Other"]]) });
  assert.deepEqual(got.map((x) => [x.key, x.urgent, x.href]), [["laminitis-h", true, "/health/laminitis?horse=h#lam-hist"], ["coggins-h", true, "/health/papers/h"]]);
  assert.match(got[1].words, /was positive\. This horse can't travel or show\. Call your vet now/);
});

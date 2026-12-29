// The horse passport goes by the same end date as the papers and trip pages.   node --test tests/unit/passport-end-date.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPapers, withEndDate } from "../../src/features/horse-health/domain/papers.ts";
import { paperState } from "../../src/features/my-horses/domain/paper-state.ts";

const N = { daysheet_coggins_months: 12, health_certificate_days: 30, health_passport_months: 6, health_paper_last_days: 14, health_rule_stale_days: 180 };
const paper = (kind, o = {}) => ({ id: kind, animalId: "h", kind, date: "2026-12-01", expiresOn: null, result: "Negative", answer: "negative", lab: null, number: null, filePaths: [], ...o });
const words = (p, today = "2026-12-10") => paperState(withEndDate(p, N), today, 7).words;

test("a paper with no end date written gets the one the papers page says", () => {
  assert.equal(withEndDate(paper("coggins"), N).expiresOn, "2027-12-01");
  assert.equal(withEndDate(paper("health_certificate"), N).expiresOn, "2026-12-31");
  assert.equal(words(paper("coggins")), "Current");
  assert.equal(words(paper("health_certificate")), "Current");
  const lines = checkPapers({ coggins: paper("coggins"), health_certificate: paper("health_certificate") }, { on: "2026-12-10", from: "TX", to: ["OK"] }, [], N);
  assert.match(lines[0].words, /good until Dec 1, 2027/);
  assert.match(lines[1].words, /Good until Dec 31, 2026/);
});

test("a missing, waiting or positive result is still never shown as good", () => {
  assert.equal(words(undefined), "Missing");
  assert.equal(words(paper("coggins", { result: null, answer: "none" })), "No negative result saved");
  assert.equal(words(paper("coggins", { result: "Waiting on the lab", answer: "none" })), "No negative result saved");
  assert.equal(words(paper("coggins", { result: "Positive", answer: "positive" })), "Positive, call your vet");
  assert.equal(words(paper("coggins"), "2027-12-02"), "Expired");
});

// Unit tests for the papers check.   node --test tests/unit/horse-health-papers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { cogginsStatus, isNegative, isPositive, isWaiting } from "../../lib/vaccines.ts";
import { checkPapers, newestPapers, overall, ruleIsStale } from "../../src/features/horse-health/domain/papers.ts";

const N = { daysheet_coggins_months: 12, health_certificate_days: 30, health_passport_months: 6, health_paper_last_days: 14, health_rule_stale_days: 180 };
const paper = (kind, date, o = {}) => ({ id: `${kind}${date}`, animalId: "h", kind, date, expiresOn: null, result: "Negative", lab: null, number: null, filePaths: [], ...o });
const rule = (state, o = {}) => ({ state, name: state, cogginsMonths: null, certificateDays: null, permit: false, note: null, source: null, ...o });
const states = (lines) => Object.fromEntries(lines.map((l) => [l.key, l.state]));
const trip = (o) => ({ on: "2026-12-26", from: "TX", to: ["TX"], ...o });

test("the newest paper of each kind is the one that counts", () =>
  assert.equal(newestPapers([paper("coggins", "2026-06-01"), paper("coggins", "2025-06-01")]).get("h").coggins.date, "2026-06-01"));
test("staying in the state needs no health certificate; crossing a line does", () => {
  const mine = { coggins: paper("coggins", "2026-06-01") };
  assert.deepEqual(states(checkPapers(mine, trip(), [], N)), { coggins: "ok" });
  assert.deepEqual(states(checkPapers(mine, trip({ to: ["OK"] }), [], N)), { coggins: "ok", certificate: "missing" });
});
test("the day of the trip decides, not today", () => {
  const mine = { coggins: paper("coggins", "2026-01-10") };
  assert.equal(checkPapers(mine, trip(), [], N)[0].state, "ok");
  assert.equal(checkPapers(mine, trip({ on: "2027-01-05" }), [], N)[0].state, "soon");
  assert.equal(checkPapers(mine, trip({ on: "2027-01-10" }), [], N)[0].state, "soon");
  assert.equal(checkPapers(mine, trip({ on: "2027-01-11" }), [], N)[0].state, "expired");
});
test("the strictest state on the way wins, and never makes a paper last longer", () => {
  const mine = { coggins: paper("coggins", "2026-05-01"), health_certificate: paper("health_certificate", "2026-12-20") };
  assert.deepEqual(states(checkPapers(mine, trip({ to: ["OK", "FL"] }), [rule("FL", { cogginsMonths: 6 }), rule("OK", { cogginsMonths: 24, certificateDays: 5 })], N)), { coggins: "expired", certificate: "expired" });
  assert.equal(checkPapers({ coggins: paper("coggins", "2025-06-01") }, trip({ to: ["OK"] }), [rule("OK", { cogginsMonths: 24 })], N)[0].state, "expired");
});
test("a positive test is said first, whatever else is in order", () => {
  const lines = checkPapers({ coggins: paper("coggins", "2026-12-20", { result: "Positive" }) }, trip({ to: ["OK"] }), [rule("OK", { permit: true })], N);
  assert.equal(overall(lines), "positive");
  assert.match(lines[0].words, /can't travel/);
});
test("a Coggins with no end date counts for a year, as at check-in, and Admin's months can only make that shorter", () => {
  const mine = { coggins: paper("coggins", "2025-12-01") }, by = (months, o = {}) => checkPapers({ coggins: { ...mine.coggins, ...o } }, trip(), [], { ...N, daysheet_coggins_months: months })[0].state;
  assert.deepEqual([by(12), by(24), by(24, { expiresOn: "2027-06-01" }), by(6, { expiresOn: "2027-06-01" })], ["expired", "expired", "ok", "expired"]);
  const shot = (months, expiresOn) => cogginsStatus("2025-12-01", "2026-12-26", 45, { result: "Negative", months, expiresOn }).state;
  assert.deepEqual([shot(12), shot(24), shot(24, "2027-06-01"), shot(6, "2027-06-01")], ["expired", "expired", "ok", "expired"]);
});
test("a permit is something to ask about, not something missing", () => {
  const mine = { coggins: paper("coggins", "2026-12-01"), health_certificate: paper("health_certificate", "2026-12-20") };
  assert.equal(overall(checkPapers(mine, trip({ on: "2026-12-22", to: ["OK"] }), [rule("OK", { permit: true })], N)), "check");
});
test("a rule nobody looked at lately says so", () => {
  assert.equal(ruleIsStale("2026-12-01", "2026-12-26", 180), false);
  assert.equal(ruleIsStale("2026-01-01", "2026-12-26", 180), true);
  assert.equal(ruleIsStale(null, "2026-12-26", 180), true);
});
test("a test still at the lab is not a good paper: an older negative never stands in for it, and an older positive still warns", () => {
  const waiting = paper("coggins", "2026-12-20", { result: "Waiting on the lab" }), good = paper("coggins", "2026-02-01", { result: "Negative" });
  assert.equal(overall(checkPapers(newestPapers([waiting]).get("h"), trip(), [], N)), "waiting");
  assert.equal(overall(checkPapers(newestPapers([waiting, good]).get("h"), trip(), [], N)), "waiting");
  assert.equal(overall(checkPapers(newestPapers([waiting, paper("coggins", "2026-02-01", { result: "Positive" })]).get("h"), trip(), [], N)), "positive");
  assert.equal(overall(checkPapers(newestPapers([waiting, good, paper("coggins", "2025-12-30", { result: "Positive" })]).get("h"), trip(), [], N)), "waiting");
});
test("only a result that says negative makes a good Coggins, and a newer unclear one is never skipped", () => {
  const good = paper("coggins", "2026-02-01"), on = (result) => checkPapers(newestPapers([paper("coggins", "2026-12-20", { result }), good]).get("h"), trip(), [], N)[0];
  for (const result of [null, "", "Rejected", "Suspect", "Inconclusive", "Not negative", "Not reactive", "Negative, retest", "Possibly negative", "Presumed negative"]) assert.equal(on(result).state, "unclear", String(result));
  assert.match(on(null).words, /No result written down, so it doesn't count yet\./);
  assert.match(on("Suspect").words, /isn't a clear negative/);
  for (const result of ["Negative", "negative", "NEG", "EIA negative", "Non-reactive", "Non reactive", "Unreactive"]) assert.equal(on(result).state, "ok", result);
  for (const result of ["Reactive", "Negative, reactive"]) assert.equal(on(result).state, "positive", result);
  assert.equal(checkPapers({ coggins: paper("coggins", "2025-06-01", { result: null }) }, trip(), [], N)[0].state, "expired");
  assert.equal(cogginsStatus("2026-12-20", "2026-12-26", 45, {}).state, "unclear");
});
test("Coggins words are read the same way as on a scan: positive in Spanish too, and good only when they say negative", () => {
  for (const r of ["Positivo", "Positiva", "Posative", "Seropositive", "Reactive", "Positive, confirmation pending"]) assert.equal(isPositive(r), true, r);
  for (const r of ["Negative", "Non-reactive", "NEGATIVE (AGID)", "neg"]) assert.deepEqual([isPositive(r), isNegative(r)], [false, true], r);
  for (const r of ["", "Should be neg", "Awaiting negative", "Isn't negative", "Negative, positivo", "Suspect", "Not negative", "Negative?"]) assert.equal(isNegative(r), false, r);
  assert.equal(cogginsStatus("2026-06-01", "2026-12-27", 45, { result: "Positivo" }).state, "positive");
});
// The newest test, then what each says about it with an older Negative beneath.
const POSITIVE_AND_WAITING = ["Positive, confirmation pending", "Positivo, pending", "Positiva, pendiente", "Positivo, pendiente de confirmar", "Reactive, waiting on the state lab", "Pos, pending", "Posative, waiting", "PENDING: first test positive", "Posítivo, pending"];
const UNSURE_AND_WAITING = ["Negativo, positivo, pending", "Not positive, pending", "No reactivo, pending", "+, pending", "(+) pending", "Reactor, pending", "EIA detected, pending", "Suspect, pending", "Inconclusive, waiting on the lab", "Negative, pending", "Non-reactive, pending", "Confirmation pending"];
test("a positive still waiting to be confirmed is never passed over for an older negative", () => {
  const good = paper("coggins", "2026-06-01"), line = (result) => checkPapers(newestPapers([paper("coggins", "2026-12-20", { result }), good]).get("h"), trip(), [], N)[0];
  for (const result of POSITIVE_AND_WAITING) {
    assert.equal(isWaiting(result), false, result);
    assert.equal(line(result).state, "positive", result);
    assert.match(line(result).words, /was positive\. This horse can't travel or show/, result);
  }
  // Says something, but not a clear answer: the older negative doesn't stand in for it.
  for (const result of UNSURE_AND_WAITING) assert.deepEqual([isWaiting(result), line(result).state], [false, "unclear"], result);
  for (const result of ["Waiting on the lab", "Pending", "PENDING.", "Still waiting on the state lab", "Results pending (sent to lab)", "Coggins pending"]) assert.deepEqual([isWaiting(result), line(result).state], [true, "waiting"], result);
  for (const result of ["Pendiente", "En espera del laboratorio"]) assert.equal(line(result).state, "unclear", result);
});

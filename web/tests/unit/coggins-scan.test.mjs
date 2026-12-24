// Unit tests for the Coggins scan and gate check (lib/coggins-scan.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCoggins, cleanDate, cleanResult, CogginsReading, formFromReading, gateCoggins } from "../../src/features/uploads-documents/domain/coggins-scan.ts";
import { newestCoggins } from "../../lib/vaccines.ts";

test("dates: ISO and US style become YYYY-MM-DD; junk and impossible days are refused", () => {
  assert.equal(cleanDate("2026-03-14"), "2026-03-14");
  assert.equal(cleanDate("3/14/2026"), "2026-03-14");
  assert.equal(cleanDate("03-14-26"), "2026-03-14");
  assert.equal(cleanDate("2026-02-30"), null);
  assert.equal(cleanDate("March"), null);
  assert.equal(cleanDate(""), null);
});

test("result words", () => {
  assert.equal(cleanResult("NEGATIVE"), "negative");
  assert.equal(cleanResult("Non-reactive"), "negative");
  assert.equal(cleanResult("Positive"), "positive");
  assert.equal(cleanResult("pending"), "");
});

test("reading -> form: no printed expiry means 12 months after the test", () => {
  const r = CogginsReading.parse({ is_coggins: true, horse_name: "Dash", test_date: "11/2/2026", expires_on: "", result: "Negative", lab: "Lab", accession_no: "A1", vet_name: "Dr. V", notes: "" });
  const f = formFromReading(r);
  assert.equal(f.testDate, "2026-11-02");
  assert.equal(f.expiresOn, "2027-11-02");
  assert.equal(f.result, "negative");
  assert.equal(formFromReading({ test_date: "2026-06-01", expires_on: "2026-12-01" }).expiresOn, "2026-12-01");
  assert.equal(formFromReading(null).testDate, "");
});

test("a bad model answer still parses to safe empty fields", () => {
  const r = CogginsReading.parse({ test_date: 12, result: null });
  assert.equal(r.test_date, "");
  assert.equal(r.is_coggins, true);
});

test("save check: future test, expiry before test and missing date are refused", () => {
  assert.equal(checkCoggins({ testDate: "", expiresOn: "", result: "" }, "2026-12-16").ok, false);
  assert.equal(checkCoggins({ testDate: "2026-12-20", expiresOn: "", result: "" }, "2026-12-16").ok, false);
  assert.equal(checkCoggins({ testDate: "2026-12-01", expiresOn: "2026-11-01", result: "" }, "2026-12-16").ok, false);
  assert.deepEqual(checkCoggins({ testDate: "2026-12-01", expiresOn: "", result: "neg" }, "2026-12-16"), { ok: true, testDate: "2026-12-01", expiresOn: "2027-12-01", result: "negative" });
});

test("gate check: none, expired, soon, ok", () => {
  assert.equal(gateCoggins(null, "2026-12-16").state, "none");
  assert.equal(gateCoggins({ testedOn: "2025-12-01", expiresOn: "2026-12-01" }, "2026-12-16").state, "expired");
  assert.equal(gateCoggins({ testedOn: "2026-01-01", expiresOn: "2027-01-01", result: "negative" }, "2026-12-16").state, "soon");
  assert.equal(gateCoggins({ testedOn: "2026-11-01", expiresOn: null, result: "negative" }, "2026-12-16").words, "Coggins good until 2027-11-01");
});

test("a positive or pending test never reads as good, whatever its dates say", () => {
  const day = "2026-12-16", dates = { testedOn: "2026-11-01", expiresOn: "2027-11-01" };
  assert.equal(gateCoggins({ ...dates, result: "Positive" }, day).state, "positive");
  assert.match(gateCoggins({ ...dates, result: "positive" }, day).words, /POSITIVE/);
  assert.equal(gateCoggins({ ...dates, result: "Pending" }, day).state, "pending");
  assert.equal(gateCoggins({ ...dates, result: "Negative" }, day).state, "ok");
  assert.equal(gateCoggins({ ...dates, result: null }, day).state, "unknown");
  assert.equal(gateCoggins({ testedOn: "2025-11-01", expiresOn: null, result: null }, day).state, "expired");
});

test("a pending retest doesn't hide the last answer", () => {
  const pending = { id: 1, result: "Pending" }, negative = { id: 2, result: "negative" }, positive = { id: 3, result: "Positive" };
  assert.equal(newestCoggins([pending, negative]), negative);
  assert.equal(newestCoggins([pending, positive, negative]), positive);
  assert.equal(newestCoggins([pending]), pending);
  assert.equal(newestCoggins([]), undefined);
});

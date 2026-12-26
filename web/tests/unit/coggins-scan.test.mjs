// Unit tests for the Coggins scan and gate check (lib/coggins-scan.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCoggins, cleanDate, cleanResult, CogginsReading, formFromReading, gateCoggins } from "../../src/features/uploads-documents/domain/coggins-scan.ts";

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

test("result words: every way to write non-reactive is negative, and unsure or two-sided words are no result", () => {
  for (const v of ["Non reactive", "Not reactive", "NONREACTIVE", "non-reactive", "Non - Reactive", "neg.", "-", "Negative (non-reactive)", "AGID: NEG"]) assert.equal(cleanResult(v), "negative", v);
  for (const v of ["Reactive", "POSITIVE (reactive)", "pos.", "+", "weakly reactive", "Seropositive", "Suspect positive, retest", "Positive, not negative"]) assert.equal(cleanResult(v), "positive", v);
  for (const v of ["Inconclusive, not negative", "Not negative", "non-negative", "not positive", "Positive / Negative", "Equivocal", "Inconclusive, negative", "Negative, pending", "No result", "not tested", "possible", "", null]) assert.equal(cleanResult(v), "", String(v));
});

test("result words in Spanish, and a slip in positive, keep the warning", () => {
  for (const v of ["Positivo", "Positiva", "POSITIVO", "Positve", "Postive", "Seropositivo", "Reactivo", "Resultado: positiva", "Sospechoso, positivo"]) assert.equal(cleanResult(v), "positive", v);
  for (const v of ["Negativo", "Negativa", "No reactivo", "no reactiva", "No es reactivo", "Resultado: NEGATIVO"]) assert.equal(cleanResult(v), "negative", v);
  for (const v of ["No negativo", "no negativa", "No es negativo", "No positivo", "Positivo / Negativo", "possible", "posible", "Posible, pendiente", "posted Monday", "Negativo, pendiente", "No concluyente, negativo", "Indeterminado"]) assert.equal(cleanResult(v), "", v);
});

test("result words: a possible or probable negative is no result, and a possible positive keeps the warning", () => {
  for (const v of ["Possibly negative", "POSSIBLE NEGATIVE", "Probably negative", "Posiblemente negativo", "posible negativa", "Probablemente negativo"]) assert.equal(cleanResult(v), "", v);
  for (const v of ["Possibly positive", "Posiblemente positivo", "Probable positive"]) assert.equal(cleanResult(v), "positive", v);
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
  assert.equal(gateCoggins({ testedOn: "2026-01-01", expiresOn: "2027-01-01" }, "2026-12-16").state, "soon");
  assert.equal(gateCoggins({ testedOn: "2026-11-01", expiresOn: null }, "2026-12-16").words, "Coggins good until 2027-11-01");
});

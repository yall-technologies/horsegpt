// A waiting Coggins gets the lines only a Coggins has, and nothing that isn't on one (domain/coggins-lines.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cogginsLines } from "../../src/features/uploads-documents/domain/coggins-lines.ts";
import { fieldsFromRead, readResult } from "../../src/features/uploads-documents/domain/fields-from-read.ts";
import { answersFor, needsLook } from "../../src/features/uploads-documents/domain/paper-lines.ts";

const fact = (value) => ({ value, confidence: value ? 1 : null, region: "top", quote: value ?? "" });
const paper = (over = {}) => ({
  document_kind: "health_paper", document_title: "SAMPLE Coggins test (EIA)", report_date: "2026-11-04", readable: true, retake_tip: null,
  horse: { name: fact("SAMPLE DUSTY ECHO"), reg_no: fact(null), breed: fact(null), color: fact("Bay"), sex: fact("Mare"), foal_date: fact(null), foaled_in: fact("2017"), conception: fact(null) },
  ancestors: [], people: [{ name: "Sample Owner", role: "owner", years: null, confidence: 1, region: "" }, { name: "Dr. Sample Vet", role: "rider", years: null, confidence: 1, region: "" }],
  earnings_by_year: [], earnings_total: null, placings: [], ...over,
});
const reading = { is_coggins: true, horse_name: "SAMPLE DUSTY ECHO", test_date: "11/2/2026", expires_on: "", result: "Negative", lab: "SAMPLE Lab", accession_no: "SAMPLE-20431", vet_name: "Dr. Sample Vet", notes: "" };
const byField = (lines) => Object.fromEntries(lines.map((l) => [l.field, l.value]));

test("the result, lab, number, dates and vet each get their line", () => {
  assert.deepEqual(byField(cogginsLines(reading)), {
    "care.test_date": "2026-11-02", "care.result": "negative", "care.expires_on": "2027-11-02", "care.lab": "SAMPLE Lab", "care.accession_no": "SAMPLE-20431", "care.vet_name": "Dr. Sample Vet",
  });
  assert.match(cogginsLines(reading).find((l) => l.field === "care.expires_on").quote, /Not printed/);
  assert.equal(cogginsLines({ ...reading, expires_on: "2027-10-30" }).find((l) => l.field === "care.expires_on").quote, undefined);
});

test("a failed second read leaves blank lines for the member, not a lost result", () => {
  const lines = cogginsLines(null);
  assert.equal(lines.length, 6);
  assert.ok(lines.every((l) => l.unknown && l.value === null && needsLook({ value: l.value, unsure: false })));
  assert.deepEqual(answersFor([{ id: "1", value: null, unsure: false }], { 1: "Negative" }, {}), [{ id: "1", value: "Negative" }]);
});

test("a vet is not a rider on a health paper, and a year is not a state", () => {
  const got = byField(fieldsFromRead(paper()));
  assert.equal(got.riders, undefined);
  assert.equal(got["horse.state_foaled"], undefined);
  assert.equal(got.owners, "Sample Owner");
  assert.equal(byField(fieldsFromRead(paper({ document_kind: "earnings_report" }))).riders, "Dr. Sample Vet");
  assert.equal(byField(fieldsFromRead(paper({ horse: { ...paper().horse, foaled_in: fact("TX") } })))["horse.state_foaled"], "TX");
});

test("the paper's own lines come after the general ones, and none on a page that can't be read", () => {
  assert.equal(readResult(paper(), "m", 1, cogginsLines(reading)).fields.at(-1).field, "care.vet_name");
  assert.equal(readResult(paper({ readable: false }), "m", 1, cogginsLines(reading)).fields.length, 0);
});

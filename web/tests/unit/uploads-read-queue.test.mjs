// What the background reader files from one read: record type, field names, retake tip (domain/fields-from-read.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readResult, recordKind } from "../../src/features/uploads-documents/domain/fields-from-read.ts";

const fact = (value) => ({ value, confidence: value ? 0.9 : null, region: "top", quote: value ?? "" });
const read = (over = {}) => ({
  document_kind: "registration_paper", document_title: "Certificate of Registration", report_date: "12/07/15", readable: true, retake_tip: null,
  horse: { name: fact("SAMPLE NOBLE GROVE"), reg_no: fact("6013271"), breed: fact(null), color: fact("Bay"), sex: fact(" "), foal_date: fact(null), foaled_in: fact(null), conception: fact(null) },
  ancestors: [{ path: "SD", name: "SAMPLE DAM", reg_no: null, year: "1991", confidence: 0.8, region: "chart" }],
  people: [{ name: "Sample Ranch", role: "owner", years: null, confidence: 0.7, region: "footer" }],
  earnings_by_year: [{ year: "2015", amount: 120 }], earnings_total: 0,
  placings: [{ date: "12/07/15", show: "Sample Futurity", round: null, place: 2, tie: false, money: 120, code: null, restricts: null, owner: null, rider: null, time: "17.123" }],
  ...over,
});

test("every fact read becomes a line, and blank facts are left out", () => {
  const r = readResult(read(), "m", 5);
  assert.deepEqual(r.fields.map((f) => f.field), ["document_type", "horse.registered_name", "horse.reg_no", "horse.color", "sire.dam", "owners", "earnings_by_year", "money.total", "results[]"]);
  assert.equal(r.kind, "registration_certificate");
  assert.equal(r.report_date, "2015-12-07");
  assert.equal(r.fields.find((f) => f.field === "money.total").value, "0");
  assert.equal(r.fields.at(-1).value_json.time, "17.123");
});

test("a page that can't be read asks for a retake and files nothing", () => {
  const r = readResult(read({ readable: false }), null, 0);
  assert.equal(r.fields.length, 0);
  assert.match(r.retake_tip, /clearer photo/);
  assert.equal(readResult(read({ readable: false, retake_tip: "Hold it flat." }), null, 0).retake_tip, "Hold it flat.");
});

test("health papers are told apart by their title", () => {
  const kind = (document_title) => recordKind(read({ document_kind: "health_paper", document_title }));
  assert.deepEqual(["Coggins Test", "Vaccination Record", "Certificate of Veterinary Inspection", "Exam notes"].map(kind), ["coggins", "vaccine_record", "health_certificate", "vet_record"]);
  assert.equal(recordKind(read({ document_kind: "horse_photo" })), "horse_photo");
});

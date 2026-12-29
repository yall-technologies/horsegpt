// What the background reader files from one read: record type, field names, retake tip (domain/fields-from-read.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { readResult, recordKind } from "../../src/features/uploads-documents/domain/fields-from-read.ts";

const MIGRATIONS = new URL("../../supabase/migrations/", import.meta.url);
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

test("a paper the backup key read is saved under a model name the queue accepts", () => {
  const rule = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).map((f) => readFileSync(new URL(f, MIGRATIONS), "utf8"))
    .map((s) => /extraction_jobs_model_check"? CHECK \(.*?~ '([^']+)'/.exec(s)?.[1]).find(Boolean);
  assert.ok(rule, "the queue's own rule was found");
  assert.doesNotMatch("ollama/gemma4:31b (backup key)", new RegExp(rule));
  for (const label of ["ollama/gemma4:31b (backup key)", "ollama/gemma4:31b"]) {
    const { model } = readResult(read(), label, 5);
    assert.equal(model, "ollama/gemma4:31b");
    assert.match(model, new RegExp(rule));
  }
  assert.equal(readResult(read(), null, 0).model, null);
});

test("health papers are told apart by their title", () => {
  const kind = (document_title) => recordKind(read({ document_kind: "health_paper", document_title }));
  assert.deepEqual(["Coggins Test", "Vaccination Record", "Certificate of Veterinary Inspection", "Exam notes"].map(kind), ["coggins", "vaccine_record", "health_certificate", "vet_record"]);
  assert.equal(recordKind(read({ document_kind: "horse_photo" })), "horse_photo");
});

const filedAs = (document_title) => recordKind(read({ document_kind: "health_paper", document_title }));

test("a Coggins is filed as a Coggins however its title names the test", () => {
  for (const title of [
    "Coggins Test", "COGGIN'S TEST REPORT", "EIA Test", "E.I.A. Test Result", "EIA_Test",
    "EQUINE INFECTIOUS ANEMIA LABORATORY TEST", "Equine Infectious Anaemia Test", "Equine Infectious-Anemia\nLaboratory Test",
    "Infectious Equine Anemia Test", "Equine Inf. Anemia Report", "Equine Infectious Anemia Test Certificate", "Swamp Fever Test",
    "VS Form 10-11", "USDA VS 10-11A", "VS Form No. 10-11",
    "Prueba de Anemia Infecciosa Equina", "ANEMIA INFCCIOSA EQUINA", "Prueba de AIE", "Anémie infectieuse des équidés",
    "Coggins Test and Health Certificate", "Equine Infectious Anemia Test and Health Certificate",
    "Certificate of Infectious Anemia Test", "Certificado de Anemia Infecciosa Equina", "Equine Infectious Anemia Test, October 11, 2026",
    "VS Form 10-11 Equine Infectious Anemia Laboratory Test", "EQUINE INFECTIOUS ANEMIA LABORATORY TEST (VS FORM 10-11)", "USDA APHIS VS Form 10-11, Equine Infectious Anemia Laboratory Test",
    "United States Department of Agriculture, Equine Infectious Anemia Laboratory Test", "Equine Infectious Anemia (EIA) Laboratory Test",
    "Prueba de Anemia Infecciosa Equina (AIE)", "Prueba de AIE (Anemia Infecciosa Equina)", "Anémie infectieuse des équidés (AIE)",
    "Swamp Fever (Equine Infectious Anemia) Test", "Equine Infectious Anemia (Swamp Fever) Test", "Equine Infectious Anemia Virus (EIAV) Test", // two names
    "Equine Infectious Anemia Test Record", "Equine Infectious Anemia Laboratory Test, Accession 123", "Equine Infectious Anemia Electronic Test Report", "Cogins Test",
    "Interstate Coggins Certificate", "Import EIA test certificate", "Interstate EIA Certificate", "Vet Bill - Coggins test", // as before this rule
  ]) assert.equal(filedAs(title), "coggins", title);
});

test("a health paper that only mentions the disease is not a Coggins", () => {
  const want = {
    health_certificate: ["Certificate of Veterinary Inspection, Equine Infectious Anemia test date", "Equine Health Certificate with EIA test date",
      "Extended Equine CVI, Coggins on file", "Certificado zoosanitario, anemia infecciosa equina", "Health Certificate", "Certificate of Veterinary Inspection",
      "Export Certificate, Equine Infectious Anemia negative", "Interstate Certificate of Inspection, equine infectious anemia tested", "Certificate of Vet Inspection, Equine Infectious Anemia",
      "Equine Interstate Movement Certificate, Equine Infectious Anemia", "Export Certificate, EIA negative", "Equine Certificate, Equine Infectious Anemia negative",
      "State University Laboratory, Equine Infectious Anemia, Export Certificate"],
    vaccine_record: ["Vaccination Record", "Vaccination Record, Equine Infectious Anemia test on file"],
    vet_record: ["Equine Infectious Anemia Fact Sheet", "Notice of Equine Infectious Anemia Exposure", "Invoice: equine infectious anemia test",
      "Feline Infectious Anemia Test", "Anemia Workup", "Infectious Disease Panel", "Complete Blood Count: anemia, no infection seen", "VS Form 17-140", "Lab report 10-11-2026", "Exam notes",
      "Pre-Purchase Exam Form 10/11/2026", "Lameness Exam Form 10/11/26", "Health form 10/11", "Vet Visit VS 10/11/2026", // a date is not the form number
      "Vet bill, equine infectious anemia test", "Statement: equine infectious anemia test fee", "Estimate, equine infectious anemia test", "Equine infectious anemia test order form",
      "Submission form equine infectious anemia", "Equine infectious anemia information sheet", "Consent form, equine infectious anemia test", "Anemia Infecciosa Equina, recibo",
      "University Diagnostic Laboratory, bill for equine infectious anemia test", "Smith Laboratory charges, equine infectious anemia test", "Smith Laboratories invoices equine infectious anemia",
      "Laboratory price list equine infectious anemia", "Laboratory services agreement, equine infectious anemia", // paperwork for the test
      "University Hospital discharge summary: equine infectious anemia", "University clinic exam: suspected equine infectious anemia", "University Extension: Equine Infectious Anemia",
      "Department of Agriculture, Equine Infectious Anemia control program", "USDA APHIS: Equine Infectious Anemia", "Report on Equine Infectious Anemia in Horses",
      "Cornell University Animal Health Diagnostic Center: Equine Infectious Anemia Test", "Smith Laboratories, Swamp Fever Report", // a lab's own name brings words no list can hold, so these stay as before
      "Anemia/Inflammation Panel", "Anemia Inflammatory Profile", "Inflammatory anemia workup", "Anemia, infection ruled out", "Anemia Info Sheet", "Vet exam notes: anemia informed owner", "Anemia, infectious disease panel", "Smith Laboratory: anemia, infectious disease panel"],
  };
  for (const [kind, titles] of Object.entries(want)) for (const title of titles) assert.equal(filedAs(title), kind, title);
});

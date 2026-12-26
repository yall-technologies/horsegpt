// DNA tests and how sure a registry record is this horse.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dnaState, readTest } from "../../src/features/my-horses/domain/dna-test.ts";
import { recordMatch } from "../../src/features/my-horses/domain/record-match.ts";

const form = (fields) => { const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.append(k, v); return f; };

test("a test needs a name and days that make sense", () => {
  assert.deepEqual(readTest(form({ test: " HERDA ", sent: "2026-01-01", back: "2026-01-20", result: "N/N", shown: "on" }), "2026-05-01").values,
    { test: "HERDA", lab: null, sent_on: "2026-01-01", back_on: "2026-01-20", result: "N/N", is_shown: true });
  assert.match(readTest(form({}), "2026-05-01").message, /which test/);
  assert.match(readTest(form({ test: "HYPP", sent: "2026-06-01" }), "2026-05-01").message, /future/);
  assert.match(readTest(form({ test: "HYPP", sent: "2026-02-01", back: "2026-01-01" }), "2026-05-01").message, /before/);
  assert.equal(dnaState({ sent_on: "2026-01-01", back_on: null, result: null }), "Waiting on the lab");
  assert.equal(dnaState({ sent_on: null, back_on: null, result: null }), "Not sent yet");
});

test("a record is suggested, never certain, and a different year or sex rules it out", () => {
  const horse = { name: "Sample Dusty Echo", foaled: "2016-04-02", sex: "gelding", color: "Sorrel" };
  const record = { name: "SAMPLE DUSTY ECHO", foaled: "2016", sex: "STALLION", color: "SORREL" };
  assert.deepEqual(recordMatch(horse, record), { percent: 92, same: ["same registered name", "same foaling year", "same color", "both male"] });
  assert.equal(recordMatch(horse, { ...record, foaled: null, sex: null, color: null }).percent, 60);
  assert.equal(recordMatch(horse, { ...record, foaled: "2015" }), null);
  assert.equal(recordMatch(horse, { ...record, sex: "MARE" }), null);
  assert.equal(recordMatch(horse, { ...record, name: "SAMPLE DUSTY ECHO II" }), null);
  assert.equal(recordMatch({ ...horse, name: "" }, { ...record, name: "" }), null);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPaperForm, parseLines } from "../../src/features/papertrail/domain/form-lines.ts";
import { runWords } from "../../src/features/ingestion/domain/run-words.ts";

test("a kind of paper needs good codes, each used once", () => {
  const line = { grp: "horse", field: "horse.reg_no" };
  assert.equal(checkPaperForm("Test paper", [line, { grp: "dates", field: "care.test_date[0]" }]), null);
  assert.match(checkPaperForm("Test paper", [{ grp: "horse", field: "Has Space" }]), /no spaces/);
  assert.match(checkPaperForm("Test paper", [line, line]), /twice/);
  assert.match(checkPaperForm("Test paper", []), /at least one/);
  assert.equal(parseLines("not a list"), null);
  assert.deepEqual(parseLines('[{"grp":"horse","field":" a ","label":""}]'), [{ grp: "horse", field: "a" }]);
});

test("import results are said in plain words", () => {
  assert.equal(runWords("timeout", "failed"), "Timed out");
  assert.equal(runWords("worked", "failed"), "Did not work");
  assert.equal(runWords("killed", "done"), "Stopped");
});

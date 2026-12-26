// Lab lines on a horse stay with their own paper (domain/lab-papers.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { labPapers } from "../../src/features/uploads-documents/domain/lab-papers.ts";

const paper = (id, lines) => Object.entries(lines).map(([field, value]) => ({ upload_id: id, file_name: `${id}.pdf`, field: `care.${field}`, value }));
const last = paper("last", { test_date: "2025-11-02", result: "negative", lab: "SAMPLE Lab" });
const brief = (facts) => labPapers(facts).map((p) => [p.testDate, p.result]);

test("this year's date never stands beside last year's result", () => {
  const got = labPapers([...paper("this", { test_date: "2026-11-02", lab: "SAMPLE Lab" }), ...last]);
  assert.deepEqual(got.map((p) => [p.testDate, p.result]), [["2026-11-02", null], ["2025-11-02", "negative"]]);
  assert.ok(got[0].coggins, "it is known as a Coggins, so the screen says the result is missing");
});

test("an older paper added later doesn't take over", () => {
  const now = paper("this", { test_date: "2026-11-02", result: "negative" });
  assert.deepEqual(brief([...last, ...now]), brief([...now, ...last]));
  assert.equal(brief([...last, ...now])[0][0], "2026-11-02");
});

test("a typed US date is put in the right place, and a paper with no date comes last", () => {
  const got = brief([...paper("none", { result: "negative" }), ...last, ...paper("typed", { test_date: "3/14/2026", result: "Negative" })]);
  assert.deepEqual(got.map(([date]) => date), ["2026-03-14", "2025-11-02", null]);
});

test("two papers with one test date and different results are flagged; the same result, or another year, is not", () => {
  const other = (result, date = "2025-11-02") => paper("other", { test_date: date, result });
  assert.deepEqual(labPapers([...last, ...other("Positive")]).map((p) => p.disagrees), [true, true]);
  assert.ok(labPapers([...last, ...other("NEGATIVE")]).every((p) => !p.disagrees));
  assert.ok(labPapers([...last, ...other("positive", "2026-11-02")]).every((p) => !p.disagrees));
});

test("a positive result is known however it is written, and other care papers are not called a Coggins", () => {
  assert.equal(labPapers(paper("a", { test_date: "2026-11-02", result: "POSITIVE (reactive)" }))[0].positive, true);
  assert.equal(labPapers(last)[0].positive, false);
  assert.equal(labPapers(paper("shots", { next_due: "2027-03-01", vet_name: "Dr. Sample Vet" }))[0].coggins, false);
});

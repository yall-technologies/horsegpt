// Unit tests for the latest shots, a record's papers and how long a Coggins counts.   node --test tests/unit/latest-shots.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { cogginsStatus } from "../../lib/vaccines.ts";
import { latestShots } from "../../src/features/horse-health/domain/latest-shots.ts";
import { recordPaths } from "../../src/features/horse-health/domain/record-paths.ts";

const rec = (kind, result, o = {}) => ({ kind, title: kind, details: { result, ...o } });
const results = (...all) => latestShots(all.map((r) => rec("coggins", r))).map((r) => r.details.result);

test("a Coggins at the lab never hides the last answer", () => {
  assert.deepEqual(results("Waiting on the lab", "Positive", "Negative"), ["Waiting on the lab", "Positive"]);
  assert.deepEqual(results("Pending", "Pending", "Negative"), ["Pending", "Negative"]);
});
test("once an answer is in, an older wait is gone", () => assert.deepEqual(results("Negative", "Waiting on the lab", "Positive"), ["Negative"]));
test("each vaccine keeps its own newest line", () =>
  assert.equal(latestShots([rec("vaccine", null, { product: "Rabies" }), rec("vaccine", null, { product: "rabies" }), rec("vaccine", null, { product: "Tetanus" })]).length, 2));
test("a scanned Coggins's paper is found under either name, once", () => {
  assert.deepEqual(recordPaths(null, { file_path: "a/scan.jpg" }), ["a/scan.jpg"]);
  assert.deepEqual(recordPaths(["a/scan.jpg"], { filePath: "b.jpg", file_path: "a/scan.jpg" }), ["a/scan.jpg", "b.jpg"]);
  assert.deepEqual(recordPaths(undefined, null), []);
});
test("a good-until date typed too far out never makes a Coggins last longer; an earlier one still counts", () => {
  const on = (expiresOn) => cogginsStatus("2026-01-01", "2026-12-28", 0, { result: "Negative", expiresOn });
  assert.equal(on("2031-01-01").expiresOn, "2027-01-01");
  assert.equal(cogginsStatus("2026-01-01", "2027-02-01", 0, { result: "Negative", expiresOn: "2031-01-01" }).state, "expired");
  assert.equal(on("2026-07-01").state, "expired");
});

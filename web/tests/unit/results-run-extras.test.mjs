import { test } from "node:test";
import assert from "node:assert/strict";
import { feeList, indexRuns, runFacts, runKey, safeSite } from "../../src/features/results-standings/domain/run-extras.ts";

test("run extras match back to the same run, whatever form the time comes in", () => {
  const rows = [{ event_ref: "sb-1", class_name: "Open 4D", place: "1", horse_ref: "sample horse", rider_ref: "sample rider", time_sec: "15.230", registered: true, division: "1D", go_round: null }];
  const idx = indexRuns(rows, (r) => r.event_ref);
  const line = { class_name: "Open 4D", place: "1", horse_ref: "sample horse", rider_ref: "sample rider", time_sec: 15.23 };
  assert.equal(idx.get(runKey("sb-1", line))?.division, "1D");
  assert.equal(idx.get(runKey("sb-2", line)), undefined);
});

test("run facts read plainly and skip what the source didn't say", () => {
  assert.equal(runFacts({ registered: true, division: "1D", go_round: "2" }, false), "Registered · Division 1D · Go-round 2");
  assert.equal(runFacts({ registered: false, division: null, go_round: "2" }, true), "Not registered");
  assert.equal(runFacts({ registered: null, division: null, go_round: null }, false), "");
  assert.equal(runFacts(undefined, false), "");
});

test("producer websites only link to real web addresses", () => {
  assert.equal(safeSite("http://www.example.org/"), "http://www.example.org/");
  assert.equal(safeSite("javascript:alert(1)"), null);
  assert.equal(safeSite("not a site"), null);
  assert.equal(safeSite(null), null);
});

test("entry fees become numbers when the source lists numbers", () => {
  assert.deepEqual(feeList("30.00; 40.00; 60.00"), [30, 40, 60]);
  assert.equal(feeList("Call the office"), "Call the office");
  assert.equal(feeList(null), null);
});

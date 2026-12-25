// A run that counts in several classes is one run with several class results (lib/same-run.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { sameRuns } from "../../lib/same-run.ts";

const line = (class_name, more = {}) => ({ class_name, division: null, rider: "Sample Rider", horse: "SAMPLE MOUNT", time_sec: 15.123, event_ref: "1", ...more });

test("Open and Youth on one time are one run, and each line names the other class", () => {
  const open = line("Open", { division: "2D" });
  const youth = line("Youth", { rider: "sample rider " });
  const { runs, also } = sameRuns([open, youth, line("Open", { time_sec: 15.9 })]);
  assert.equal(runs, 2);
  assert.deepEqual([also.get(open), also.get(youth), also.size], [["Youth"], ["Open · 2D"], 2]);
});

test("what isn't proven to be one run stays apart", () => {
  const apart = [
    line("Open"), line("Youth", { horse: "OTHER MOUNT" }), line("Youth", { event_ref: "2" }), line("Youth", { time_sec: 15.124 }),
    line("Open", { time_sec: null }), line("Youth", { time_sec: null }), line("Open", { event_ref: null }), line("Youth", { event_ref: null }), line("Open", { horse: null }),
  ];
  const { runs, also } = sameRuns(apart);
  assert.deepEqual([runs, also.size], [apart.length, 0]);
});

test("a line printed twice is one run, and a horse nobody named is still one horse", () => {
  assert.deepEqual([sameRuns([line("Open"), line("Open")]).runs, sameRuns([line("Open"), line("Open")]).also.size], [1, 0]);
  assert.equal(sameRuns([line("Open", { horse: null }), line("Youth", { horse: null })]).runs, 1);
  assert.equal(sameRuns([line("Open", { event_ref: undefined }), line("Youth", { event_ref: undefined })]).runs, 1); // one event's own page
});

// The words for what sheets write in the division column (lib/division-words.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_DIVISION, divisionLabel, divisionOrder, fastestTime, saysNoTime } from "../../lib/division-words.ts";
import { sameRuns } from "../../lib/same-run.ts";

test("codes read as words and real divisions stay as they are", () => {
  assert.deepEqual(["NT", "n/t", "SCR", "DQ", "NS", "N/S", "BP"].map(divisionLabel),
    ["No time", "No time", "Scratched", "Disqualified", "No show", "No show", "Broken pattern"]);
  assert.deepEqual(["-", "-0", "0", "N/A", "na", "--"].map(divisionLabel), Array(6).fill(NO_DIVISION));
  assert.deepEqual(["1D", " 2D ", "Novice", "constructor", "", " ", null, undefined].map(divisionLabel), ["1D", "2D", "Novice", "constructor", null, null, null, null]);
});

test("only the runs that didn't count are set aside, and they list last", () => {
  assert.deepEqual(["NT", "SCR", "-", "1D", null, "constructor"].map(divisionOrder), [2, 2, 1, 0, 0, 0]);
  assert.deepEqual([saysNoTime("N/T"), saysNoTime("SCR"), saysNoTime(null)], [true, false, false]);
});

test("a run's other classes are named in the same words", () => {
  const line = (class_name, division) => ({ class_name, division, rider: "Sample Rider", horse: "SAMPLE MOUNT", time_sec: 18.716, event_ref: "1" });
  const open = line("Open", "NT");
  assert.deepEqual(sameRuns([open, line("Youth", "-")]).also.get(open), ["Youth · No division listed"]);
});

test("the fastest time comes from a real division, and from an unmarked line only when nothing else has a time", () => {
  const at = (division, time_sec) => ({ division, time_sec });
  assert.equal(fastestTime([at("NT", 14.9), at("-", 15), at("2D", 15.6), at("1D", 15.1), at("1D", 0), at("1D", null)]), 15.1);
  assert.equal(fastestTime([at(null, 15.3), at("0", 15.2)]), 15.3);
  assert.equal(fastestTime([at("NT", 14.9), at("-", 15.4), at("0", 15.2)]), 15.2);
  assert.equal(fastestTime([at("NT", 14.9)]), null);
});

// StatBook W39 and W48: scorecard grid with missing judges as gaps, parts as numbers or labelled objects, judge vs panel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cardWords, ordinal } from "../../src/features/results-standings/domain/share-card.ts";
import { cardOf, judgeSpread, partsOf } from "../../src/features/results-standings/domain/scorecard.ts";

const row = (no, total, parts = [], ref = "r1", judge = `j${no}`) => ({ run_kind: "result", run_ref: ref, judge_no: no, judge_ref: judge, judge_name: null,
  total, parts, penalties: null, phase: null, source_url: null });

test("judges in panel order, a missing judge is a gap", () => {
  const c = cardOf([row(3, 72, [{ label: "Spins", score: 1 }]), row(1, 71, [0.5, "x"])]);
  assert.deepEqual(c.judges.map((j) => j?.judge_no ?? null), [1, null, 3]);
  assert.equal(c.missing, 1);
  assert.deepEqual(c.labels, ["1", "2", "Spins"]);
  assert.deepEqual(partsOf(row(1, 0, [0.5, "x"])), [{ label: "1", score: 0.5 }, { label: "2", score: null }]);
});

test("judge spread against the panel average needs at least two judges on the card", () => {
  const panel = [row(1, 70), row(2, 72), row(3, 74), row(1, 60, [], "r2")];
  assert.deepEqual(judgeSpread([row(3, 74)], panel), [{ run_ref: "r1", diff: 2 }]);
  assert.deepEqual(judgeSpread([row(1, 60, [], "r2")], panel), []);
});
test("share card words: ordinal places and the Draft or Official label", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "101st", "111th"]);
  const w = cardWords({ horse: "SAMPLE STAR", rider: "SAMPLE RIDER", event: "SAMPLE SHOW", className: null, date: null, place: 1, timeText: "15.1", score: null, status: "unofficial" });
  assert.deepEqual(w, { title: "SAMPLE STAR · SAMPLE RIDER", sub: "SAMPLE SHOW", figure: "15.1", place: "1st", label: "Draft" });
});

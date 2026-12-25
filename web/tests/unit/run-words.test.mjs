// The words for runs and class results (lib/run-words.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { countParts, eventFigures, fullest } from "../../lib/run-words.ts";

test("both numbers when we have them, plain results when we don't", () => {
  assert.deepEqual(countParts(9, { runs: 1, class_results: 3 }), ["1 run", "3 class results"]);
  assert.deepEqual(countParts(1240, { runs: 1100, class_results: 1 }), ["1,100 runs", "1 class result"]);
  assert.deepEqual([countParts(1), countParts(1240, null), countParts(0), countParts(null)], [["1 result"], ["1,240 results"], ["0 results"], []]);
});

test("the headline is the fullest list, never lists added up", () => {
  assert.deepEqual(fullest([{ runs: 5, class_results: 6 }, { runs: 4, class_results: 9 }]), { runs: 4, class_results: 9 });
  assert.deepEqual(fullest([]), { runs: 0, class_results: 0 });
});

test("an event's runs leave out other sports, practice and draw lists", () => {
  const row = (sport, counts_as, runs, class_results) => ({ sport, counts_as, runs, class_results });
  assert.deepEqual(eventFigures([row("Poles", null, 4, 5), row("Barrel racing", null, 9, 12), row("Barrel racing", "Exhibition", 3, 3),
    row("Poles", "Practice", 2, 2), row("Barrel racing", "Running order", 9, 9)]), [["Runs", 9], ["Class results", 12], ["Poles runs", 4], ["Practice runs", 5]]);
  assert.deepEqual(eventFigures([row("Barrel racing", "Running order", 9, 9)]), [["In the running order", 9]]);
  assert.deepEqual(eventFigures([]), []);
});

// StatBook W51: the automatic-check numbers an admin edits as plain lines, and the form that saves them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkExtra, floorsText, parseFloors } from "../../src/features/results-standings/domain/check-settings.ts";

test("floors read and write as 'word = seconds' lines; bad lines are dropped", () => {
  const floors = parseFloors("barrel = 12.5\nPole=17.5\nnonsense\nflags = abc");
  assert.deepEqual(floors, [{ match: "barrel", seconds: 12.5 }, { match: "pole", seconds: 17.5 }]);
  assert.equal(floorsText(floors), "barrel = 12.5\npole = 17.5");
  assert.equal(floorsText(null), "");
});

test("the saved settings carry only the fields the form sent", () => {
  const f = new FormData();
  f.set("floors", "barrel = 12.5");
  f.set("record_min_runs", "20");
  f.set("split_seconds", "");
  f.set("record_margin_seconds", "-1");
  assert.deepEqual(checkExtra(f), { floors: [{ match: "barrel", seconds: 12.5 }], record_min_runs: 20 });
  const g = new FormData();
  g.set("split_seconds", "0.5");
  assert.deepEqual(checkExtra(g), { split_seconds: 0.5 });
});

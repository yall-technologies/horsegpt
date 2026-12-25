// Which classes an event's fastest time comes from (lib/run-words.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { eventFigures, timedClasses } from "../../lib/run-words.ts";

const row = (sport, runs, classes, counts_as = null) => ({ sport, counts_as, runs, class_results: runs, classes });

test("the fastest time comes from the barrel classes, and never from practice", () => {
  assert.deepEqual(timedClasses([row("Breakaway", 90, ["Roping"]), row("Barrel racing", 9, ["Open", ""]), row("Barrel racing", 5, ["Exhibition"], "Exhibition")]), ["Open", ""]);
});

test("a show without barrels goes by its biggest sport", () => {
  assert.deepEqual(timedClasses([row("Poles", 4, ["Poles"]), row("Breakaway", 90, ["Roping"])]), ["Roping"]);
});

test("no answer when we don't know the sport of each class", () => {
  assert.deepEqual([timedClasses([row("Barrel racing", 9, undefined)]), timedClasses([]), timedClasses([row("Barrel racing", 5, ["Exhibition"], "Exhibition")])], [null, null, null]);
});

test("scratched horses are named and are nobody's runs", () => {
  assert.deepEqual(eventFigures([row("Barrel racing", 9, ["Open"]), row("Barrel racing", 3, ["Open"], "Scratched")]), [["Runs", 9], ["Class results", 9], ["Scratched", 3]]);
});

// StatBook W13: a spoken run becomes form fields and a read-back sentence; nothing beyond what was said.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSpokenRun, readBack } from "../../src/features/results-standings/domain/spoken-run.ts";

test("the spec's example fills horse, time, event, place and division", () => {
  assert.deepEqual(parseSpokenRun("Sample Dash, 15.2 at the Friday jackpot, 3rd in the 2D"),
    { horse: "Sample Dash", time: "15.2", event: "Friday jackpot", place: "3", division: "2D", money: "" });
});

test("place words, money in dollars or with a sign, and no time", () => {
  const a = parseSpokenRun("Sample Sugar second at the county fair, $1,200");
  assert.equal(a.horse, "Sample Sugar");
  assert.equal(a.place, "2");
  assert.equal(a.money, "1200");
  const b = parseSpokenRun("Sample Pepper NT at the Sample Arena Classic, won 450 dollars");
  assert.equal(b.horse, "Sample Pepper");
  assert.equal(b.time, "NT");
  assert.equal(b.money, "450");
  assert.equal(b.event, "Sample Arena Classic");
});

test("read back says only what was heard, and says so when nothing was", () => {
  assert.equal(readBack(parseSpokenRun("Sample Dash 16.01")), "I heard: Horse Sample Dash, time 16.01. Check it, then save.");
  assert.equal(readBack(parseSpokenRun("")), "I didn't catch a run. Try again or type it.");
});

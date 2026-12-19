// My Horses W11: health card words, the days-at-zero count for the switch-over, and the small line drawing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { daysAtZero, linePoints, numberWords, stateWord, TILES } from "../../src/features/my-horses/domain/health-words.ts";

test("numbers and states read in plain words", () => {
  assert.equal(numberWords(null, "ms"), "None yet");
  assert.equal(numberWords(212.46, "ms"), "212.5 ms");
  assert.equal(numberWords(1200, "saves"), "1,200 saves");
  assert.equal(numberWords(4, "percent"), "4%");
  assert.equal(stateWord("alert"), "Alert");
  assert.equal(stateWord("odd"), "No number yet");
  assert.equal(TILES.length, 6);
});

test("switch-over days at zero count back from today", () => {
  assert.equal(daysAtZero([0, 2, 0, 0, 0]), 3);
  assert.equal(daysAtZero([0, 0, 1]), 0);
  assert.equal(daysAtZero([null, 0]), 1);
});

test("the line spans the width and the highest day touches the top", () => {
  assert.equal(linePoints([], 100, 20), "");
  assert.equal(linePoints([0, 5, null], 100, 20), "0.0,20.0 50.0,0.0 100.0,20.0");
});

// My Horses W12: horse picker matching and read-back (S02), DNA registry words (S18).
import { test } from "node:test";
import assert from "node:assert/strict";
import { matches, readBack, letterOf } from "../../src/features/my-horses/domain/pick-words.ts";
import { excludedWords, priceWords, stepIndex, stepWord } from "../../src/features/my-horses/domain/dna-words.ts";

const a = { id: "1", name: "Test Dash For Gold", barnName: "Goldie", details: "" };
const b = { id: "2", name: "Test Blue Mare", barnName: null, details: "" };

test("picker search matches registered or barn name, ignoring case and marks", () => {
  assert.equal(matches(a, "goldíe"), true);
  assert.equal(matches(a, "dash for"), true);
  assert.equal(matches(b, "gold"), false);
  assert.equal(letterOf("  7 Bars"), "#");
});

test("picker reads back what was picked", () => {
  assert.equal(readBack([a, b]), "Picked 2 horses: Goldie and Test Blue Mare.");
  assert.equal(readBack([b]), "Picked 1 horse: Test Blue Mare.");
});

test("DNA steps, price and the excluded parent read plainly", () => {
  assert.equal(stepWord("kit_sent"), "Kit in the mail to you");
  assert.equal(stepWord("not_matched"), "Parentage didn't match");
  assert.equal(stepIndex("result"), 3);
  assert.equal(priceWords(4500), "$45.00");
  assert.equal(excludedWords(true, false), "The lab excluded the dam on file.");
  assert.equal(excludedWords(null, null), null);
});

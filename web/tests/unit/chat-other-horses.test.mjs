// "ECHO's half brother by KITE" gives ECHO no sire, and "a son of KITE and the mare LADY" gives it both parents.
import { test } from "node:test";
import assert from "node:assert/strict";
import { unprovenParents } from "../../src/core/ai/review-reply.ts";
import { RULES } from "./chat-check-rules.mjs";

const QUESTIONS = ["Who is the sire of Sample Echo?", "How is Sample Echo bred?"];
/** Is the statement in doubt? Asked with the page copied out as proof, with no proof, and after each question. */
const all = (said, page, inDoubt, quotes = [page, null]) => {
  for (const words of quotes) for (const asked of QUESTIONS)
    assert.equal(unprovenParents([{ said, words }], JSON.stringify({ text: page }), asked, RULES).length > 0, inDoubt, `${said} | ${words ? "copied" : "no words"} | ${asked} | ${page}`);
};
const BY_KITE = "Sample Echo is by Sample Kite", LADY = ["Dam: Sample Lady", "Sample Echo is out of Sample Lady", "Sample Lady is the dam of Sample Echo", "The dam is Sample Lady"];

test("the sire of a brother, a sister or a foal is not the horse's own", () => {
  for (const page of [
    "SAMPLE ECHO's half brother by SAMPLE KITE won.", "SAMPLE ECHO’s half-brother by SAMPLE KITE won.", "SAMPLE KITE is the sire of SAMPLE ECHO's half brother.", "SAMPLE ECHO won, and SAMPLE KITE is the sire of SAMPLE ECHO's half brother.",
    "SAMPLE ECHO's 2015 full sister SAMPLE FOX is by SAMPLE KITE.", "SAMPLE ECHO's half brother is by SAMPLE KITE.", "By SAMPLE KITE, SAMPLE ECHO's half brother won.", "SAMPLE ECHO won. His half brother by SAMPLE KITE did too.",
    "SAMPLE ECHO and his half brother by SAMPLE KITE won.", "SAMPLE ECHO beat her three-quarter brother by SAMPLE KITE.", "SAMPLE ECHO has a half brother by SAMPLE KITE.", "SAMPLE ECHO has two half brothers by SAMPLE KITE.", "SAMPLE ECHO's colt by SAMPLE KITE won.",
  ]) for (const said of [BY_KITE, "Sire: Sample Kite", "Sample Kite is the sire of Sample Echo"]) all(said, page, true);
  all("Dam: Sample Lady", "SAMPLE ECHO's half brother out of SAMPLE LADY won.", true);
});

test("a horse with a brother or an owner still has its own sire", () => {
  for (const page of [
    "SAMPLE ECHO, a half brother to SAMPLE FOX, is by SAMPLE KITE.", "SAMPLE ECHO is SAMPLE LADY's best colt by SAMPLE KITE.", "SAMPLE LADY raced. SAMPLE ECHO is her first foal by SAMPLE KITE.", "SAMPLE ECHO's half brother won. SAMPLE ECHO is by SAMPLE KITE.",
    "SAMPLE ECHO is by SAMPLE KITE, and SAMPLE ECHO's half brother won.", "SAMPLE ECHO, by SAMPLE KITE, beat his half brother.", "SAMPLE ECHO's sire is SAMPLE KITE.",
  ]) all(BY_KITE, page, false);
  for (const said of ["Sample Echo's half brother is by Sample Kite", "Sample Kite is the sire of Sample Echo's half brother"]) all(said, "SAMPLE ECHO's half brother is by SAMPLE KITE.", false);
});

test("a son of the stallion and the mare has both for parents", () => {
  for (const bred of ["a son of SAMPLE KITE and the mare SAMPLE LADY", "a son of the stallion SAMPLE KITE and the mare SAMPLE LADY", "a bay son of SAMPLE KITE and the great mare SAMPLE LADY", "a daughter of the mare SAMPLE LADY and the stallion SAMPLE KITE", "a son of champion SAMPLE KITE and his mate, the mare SAMPLE LADY"]) {
    for (const said of LADY) all(said, `SAMPLE ECHO is ${bred}.`, false);
    all("Sire: Sample Lady", `SAMPLE ECHO is ${bred}.`, true);
  }
  for (const said of ["Sire: Sample Kite", BY_KITE, "Sample Echo is by Sample Kite, out of Sample Lady"]) all(said, "SAMPLE ECHO is a son of SAMPLE KITE and the mare SAMPLE LADY.", false);
  all("Dam: Sample Kite", "SAMPLE ECHO is a son of SAMPLE KITE and the mare SAMPLE LADY.", true);
});

test("a mare named later in the sentence is not the dam by that alone", () => {
  for (const page of ["SAMPLE ECHO, a son of SAMPLE KITE, won, and the mare SAMPLE LADY ran second.", "SAMPLE ECHO beat a son of SAMPLE KITE and the mare SAMPLE LADY."]) for (const said of LADY) all(said, page, true, [null]);
});

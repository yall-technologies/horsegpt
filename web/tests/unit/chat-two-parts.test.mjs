// The AI's instructions start the same way for every question, and a member's own horse is a source only when it is named.
import test from "node:test";
import assert from "node:assert/strict";
import { instructions, QUESTION_PART } from "../../src/core/ai/question-part.ts";
import { withoutUnnamedOwn } from "../../src/features/chat-ai/domain/own-sources.ts";

test("two questions share everything before the question part", () => {
  const [a, b] = [["about A", null], ["", "about B"]].map((now) => instructions(["rules", " and more"], now));
  assert.equal(a, `rules and more${QUESTION_PART}about A`);
  assert.equal(a.split(QUESTION_PART)[0], b.split(QUESTION_PART)[0]);
});
test("nothing for this question leaves the rules alone", () => assert.equal(instructions(["rules"], [null, ""]), "rules"));

const LIST = "\nTheir own horses:\n- Biscuit (registered name SAMPLE SWEET BISCUIT), mare [101]\n- trainer page Sample Barn, TX [102]: 1 horse";
const CITES = [{ id: 101, label: "SAMPLE SWEET BISCUIT, HorseGPT horse page", href: "/horses/a" }, { id: 102, label: "Sample Barn (HorseGPT page)", href: "/profiles/b" },
  { id: 103, label: "Vet school", href: "https://example.test/pulse" }];
const left = (text) => withoutUnnamedOwn(CITES, LIST, text).map((c) => c.id);
test("general advice keeps only the outside page", () => assert.deepEqual(left("A resting pulse is 28 to 44 [101][103]."), [103]));
test("an answer about their own horse keeps it, by barn name or registered name", () => {
  assert.deepEqual(left("Biscuit is a mare [101]."), [101, 103]);
  assert.deepEqual(left("Sample Sweet Biscuit is at Sample Barn [101][102]."), [101, 102, 103]);
});

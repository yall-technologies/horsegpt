// Saved foot checks that didn't load may hold a hot hoof, so the grazing box stays quiet until they do.
import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_GRAZE_FORM, grazeAnswer } from "../../lib/grazing-answer.ts";

const JULY = 7, filled = { ...EMPTY_GRAZE_FORM, low: "60", hour: "7" };

test("no grazing result while the saved foot checks didn't load, filled in or not", () => {
  for (const form of [EMPTY_GRAZE_FORM, filled]) assert.deepEqual(grazeAnswer(form, JULY, false, false), { say: "unread" });
  assert.equal(grazeAnswer(filled, JULY, false, true).risk.level, "lower");
});
test("a reason to call the vet still comes first", () => assert.deepEqual(grazeAnswer(filled, JULY, true, false), { say: "vet" }));

// A thumb on an answer that just arrived must land on that answer, never on the question or an older one.
import assert from "node:assert/strict";
import test from "node:test";
import { isWrongReason, matchAnswer } from "../../src/features/chat-ai/domain/answer-rating.ts";

const saved = [
  { id: "1", role: "assistant", content: "Yes." }, { id: "2", role: "user", content: "Sure?" },
  { id: "3", role: "assistant", content: "Yes.\n" }, { id: "4", role: "user", content: "Yes." }];

test("the newest answer with the same words is picked", () => {
  assert.equal(matchAnswer(saved, "Yes."), "3");
  assert.equal(matchAnswer(saved, "Sure?"), null);
  assert.equal(matchAnswer([], "Yes."), null);
});

test("only the listed reasons count", () => {
  assert.ok(isWrongReason("unsafe"));
  assert.ok(!isWrongReason("drop table"));
});

import test from "node:test";
import assert from "node:assert/strict";
import { notesText } from "../../src/features/chat-ai/domain/ai-notes.ts";

test("the newest notes that fit go to the AI, one line each", () => {
  const text = notesText(["Newest\nnote", "Second", "Too long to fit in the room that is left"], 24);
  assert.ok(text.endsWith("- Newest note\n- Second"), text);
});
test("no notes, or none allowed, adds nothing to the question", () => {
  assert.equal(notesText([], 4000), "");
  assert.equal(notesText(["Anything"], 0), "");
});

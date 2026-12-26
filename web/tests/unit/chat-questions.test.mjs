// A plain question gets an answer from the AI, never the screen shortcut or its "Confirm this action" note.
import { QUESTION_WORDS } from "./chat-check-rules.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchHotPath } from "../../src/features/chat-ai/domain/hot-paths.ts";

for (const question of [
  "How do I split $900 board three ways?",
  "What expense of 300 can I write off?",
  "Should I split a 50 lb bag over 3 feedings?",
  "When did I remind you about shots?",
]) test(`goes to the AI: ${question}`, () => assert.equal(matchHotPath(question, undefined, undefined, QUESTION_WORDS), null));

for (const [asked, key] of [
  ["Split $900 board three ways", "add_expense_or_split"],
  ["Add expense $45 for hay", "add_expense_or_split"],
  ["Can you remind me to order hay?", "add_reminder"],
  ["Open /horses", "open_screen"],
]) test(`still a shortcut: ${asked}`, () => assert.equal(matchHotPath(asked, undefined, undefined, QUESTION_WORDS)?.key, key));

test("the words come from Admin: an added opening word counts, a cleared list does not break", () => {
  assert.equal(matchHotPath("Reckon we split $900?", undefined, undefined, QUESTION_WORDS), null);
  assert.equal(matchHotPath("Whence comes a split of $900", undefined, undefined, QUESTION_WORDS)?.key, "add_expense_or_split");
  const added = { ...QUESTION_WORDS, questionStarts: `${QUESTION_WORDS.questionStarts}, whence` };
  assert.equal(matchHotPath("Whence comes a split of $900", undefined, undefined, added), null);
  const cleared = { questionStarts: "", orderStarts: "", orderWords: "", hellos: "" };
  assert.equal(matchHotPath("Split $900 three ways", undefined, undefined, cleared)?.key, "add_expense_or_split");
});

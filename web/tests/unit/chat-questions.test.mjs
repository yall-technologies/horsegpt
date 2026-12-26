// A plain question gets an answer from the AI, never the screen shortcut or its "Confirm this action" note.
import { test } from "node:test";
import assert from "node:assert/strict";
import { matchHotPath } from "../../src/features/chat-ai/domain/hot-paths.ts";

for (const question of [
  "How do I split $900 board three ways?",
  "What expense of 300 can I write off?",
  "Should I split a 50 lb bag over 3 feedings?",
  "When did I remind you about shots?",
]) test(`goes to the AI: ${question}`, () => assert.equal(matchHotPath(question), null));

for (const [asked, key] of [
  ["Split $900 board three ways", "add_expense_or_split"],
  ["Add expense $45 for hay", "add_expense_or_split"],
  ["Can you remind me to order hay?", "add_reminder"],
  ["Open /horses", "open_screen"],
]) test(`still a shortcut: ${asked}`, () => assert.equal(matchHotPath(asked)?.key, key));

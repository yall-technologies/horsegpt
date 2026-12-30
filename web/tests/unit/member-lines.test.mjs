// The lines members see when the AI can't answer are Admin settings; the spare copies in code are the same words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SPARE_LINES } from "../../src/core/policy/spare-lines.ts";
import { settings } from "./chat-check-rules.mjs";

const route = readFileSync(new URL("../../src/features/chat-ai/services/chat-route.ts", import.meta.url), "utf8");

test("every spare line starts out as the line Admin has", () => {
  for (const [key, words] of Object.entries(SPARE_LINES)) assert.equal(settings[key], words, key);
});

test("the chat takes each of its lines from Admin", () => {
  for (const key of Object.keys(SPARE_LINES).filter((k) => k.startsWith("chat_"))) assert.ok(route.includes(`"${key}"`), key);
  for (const words of Object.values(SPARE_LINES)) assert.ok(!route.includes(words), words);
});

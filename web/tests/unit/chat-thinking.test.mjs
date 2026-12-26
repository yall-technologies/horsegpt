// A judgement call gets the thinking instruction; a lookup or an app question never does, so it stays as quick as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { needsThinking } from "../../src/features/chat-ai/domain/needs-thinking.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20261224231000_horsegpt_ai_thinking.sql", import.meta.url), "utf8");
const saved = (key) => JSON.parse(sql.match(new RegExp(`'${key}', '(".*?")'::jsonb`))[1].replaceAll("''", "'"));
const words = saved("chat_thinking_words"), lookups = saved("chat_thinking_lookup_words");

const JUDGEMENT = ["Should I sell my mare or breed her?", "Why does my gelding keep hitting the second barrel?", "What if I had skipped the futurity?",
  "Is it worth hauling 9 hours for a $500 added race?", "I can’t decide between two trailers", "¿Debería vender mi yegua?", "Help me think through a boarding price increase"];
const LOOKUP = ["Who is the sire of Easy Jet?", "How often should I deworm my horse?", "What is the penalty for a knocked barrel?", "What happens if my horse refuses to enter the arena?",
  "How do I add a horse to my farm page?", "When should a horse's teeth be floated?", "How should I bring a horse back into work after time off?", "Shouldice Farm phone number", "thanks!"];

for (const q of JUDGEMENT) test(`judgement: ${q}`, () => assert.equal(needsThinking(q, words, lookups), true));
for (const q of LOOKUP) test(`lookup: ${q}`, () => assert.equal(needsThinking(q, words, lookups), false));
test("an emptied word list turns it off", () => { for (const list of ["", " , ,"]) assert.equal(needsThinking("Should I sell?", list, lookups), false); });
test("the instruction holds all seven ways, and no place the app would have to fill", () => {
  for (const way of ["First principles", "Inversion", "Second-order", "Cross-industry", "Counterfactual", "Radical", "Systems"]) assert.match(sql, new RegExp(`^- ${way} \\(`, "m"));
  assert.doesNotMatch(sql, /\{\{/);
});

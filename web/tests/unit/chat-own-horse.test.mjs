// A question that names one of the member's own horses gets the lookups and actions for it. Every name here is made up.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ownHorseNamed } from "../../src/features/chat-ai/domain/own-horse-named.ts";
import { twoStepLoad } from "../../src/features/chat-ai/domain/tool-loader.ts";

const added = [...readFileSync(new URL("../../supabase/migrations/20261225139990_horsegpt_ai_own_horse_words.sql", import.meta.url), "utf8")
  .matchAll(/\('(\w+)', '\{(.*?)\}'::text\[\]\)/g)].map((m) => [m[1], m[2].split(",")]);
const row = (tool_key, app_id, words) => ({ tool_key, app_id, enabled: true, risk_tier: "read", words: [...words, ...(Object.fromEntries(added)[tool_key] ?? [])] });
const ROWS = [row("draft_show_entry", "events-entries", ["show", "entry"]), row("add_expense_or_split", "money", ["bill", "spent"]),
  row("check_horse_status", "my-horses", ["horse", "mare"]), row("log_care_or_feed", "horse-health", ["vet", "farrier"])];
const HORSES = ["SAMPLE DUSTY WREN", "Dusty", null];
const apps = (q) => twoStepLoad(q, ROWS, 2, "", ownHorseNamed(q, HORSES)).apps;

test("a horse is named by its barn name or its full name, as whole words", () => {
  for (const q of ["When was Dusty's first show?", "how old is sample dusty wren", "Dusty"]) assert.equal(ownHorseNamed(q, HORSES), true, q);
  for (const q of ["The arena is dustyish", "When was the first show?", ""]) assert.equal(ownHorseNamed(q, HORSES), false, q);
  assert.equal(ownHorseNamed("anything", ["", "  ", null]), false);
});

test("naming your horse brings its lookups and care log, on top of what the words pick", () => {
  assert.deepEqual(apps("What did the vet bill for Dusty's show entry come to, what was spent?").sort(), ["events-entries", "horse-health", "money", "my-horses"]);
  assert.deepEqual(apps("When was Dusty's first show?").sort(), ["events-entries", "horse-health", "my-horses"]);
});

test("without your horse's name nothing more is loaded", () => {
  assert.deepEqual(apps("When was the first show?"), ["events-entries"]);
  assert.deepEqual(apps("hello"), ["chat-ai"]);
});

test("everyday words for care load the care log", () => assert.deepEqual(apps("He had his spring shots today, log it"), ["horse-health"]));

// Messages W35: question choices parse the same way the database expects; the suggestion limit and directory size
// come from Admin settings, never from code; follower words never leave the team's view.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { questionChoices } from "../../src/features/messages/domain/question-choices.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20261219134000_horsegpt_messages_page_channels_plus.sql", import.meta.url), "utf8");

test("choices: one per line, blanks and repeats dropped, under two means open", () => {
  assert.deepEqual(questionChoices("Saturday\n\n Sunday \nSaturday"), ["Saturday", "Sunday"]);
  assert.equal(questionChoices("Only one"), null);
  assert.equal(questionChoices("  \n "), null);
});

test("limits come from settings", () => {
  assert.match(sql, /setting_int\('messages_suggestions_daily_limit'\)/);
  assert.match(sql, /setting_int\('messages_page_directory_size'\)/);
  assert.doesNotMatch(sql, /limit \d+;/);
});

test("new settings are not public", () => {
  const block = sql.slice(sql.indexOf("insert into horsegpt.system_settings"));
  assert.doesNotMatch(block.slice(0, block.indexOf(";")), /true\)/);
});

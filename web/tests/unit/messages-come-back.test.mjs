// Messages W33: the year recap holds counts only (no text column at all), and streak labels read plainly.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { streakLabel, NOTE_MAX } from "../../src/features/messages/domain/come-back.ts";

test("recap_counts has no text column, so no message text can be kept there", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261219132000_horsegpt_messages_come_back.sql", import.meta.url), "utf8");
  const table = sql.slice(sql.indexOf("create table if not exists horsegpt_lockbox.recap_counts"), sql.indexOf("primary key (link_id, year)"));
  const cols = table.split("\n").slice(1).map((l) => l.trim().split(/\s+/).slice(0, 2)).filter((c) => c[0]);
  assert.ok(cols.length >= 9);
  assert.deepEqual(cols.filter(([, type]) => type === "text"), []);
});

test("streak label and note limit", () => {
  assert.equal(streakLabel(12), "12-day streak");
  assert.equal(NOTE_MAX, 60);
});

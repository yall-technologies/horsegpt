// Messages W34: the location notice never keeps a place (the migration stores a yes/no only), and time ticks are
// capped by an Admin setting, never in code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../../supabase/migrations/20261219133000_horsegpt_messages_safety_signals.sql", import.meta.url), "utf8");

test("member_abroad keeps a yes/no only, no country or place column", () => {
  const table = sql.slice(sql.indexOf("create table if not exists horsegpt_lockbox.member_abroad"), sql.indexOf("create table if not exists horsegpt_lockbox.member_time_daily"));
  assert.match(table, /abroad boolean/);
  assert.doesNotMatch(table, /country|city|lat|lng|place/i);
});

test("time tick cap comes from the admin setting", () => {
  assert.match(sql, /setting_int\('messages_time_heartbeat_max_seconds'\)/);
});

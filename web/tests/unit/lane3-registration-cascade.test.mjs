import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../../supabase/migrations/20261224217000_horsegpt_papers_read_not_invented.sql", import.meta.url), "utf8");

test("registration papers fill in StableBook and PaperTrail", () => {
  assert.match(sql, /v_targets text\[\] := array\['stablebook','papertrail'\]/);
});

test("registration papers never make a stallion page, a herd entry or a brand", () => {
  const fn = sql.slice(sql.indexOf("function horsegpt.lane3_registration_cascade"), sql.indexOf("function horsegpt.stallion_bookings_guard"));
  assert.match(fn, /insert into horsegpt\.stablebook_profiles/);
  assert.match(fn, /insert into horsegpt\.papertrail_upload_fields/);
  assert.doesNotMatch(fn, /stallionrow_public_pages|herdbook_animals|brandbook_marks|lane3_emit_cascade/);
});

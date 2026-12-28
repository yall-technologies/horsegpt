// SECURITY DEFINER migration, businesses pagination, and care_records batching.
//   node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const mig = readFileSync(join(ROOT, "supabase/migrations/20261220090000_horsegpt_security_load_hardening.sql"), "utf8");
const undo = readFileSync(join(ROOT, "supabase/undo/UNDO_20261220090000_horsegpt_security_load_hardening.sql"), "utf8");

test("hardening migration locks search_path, revokes PUBLIC, and is safe to re-run", () => {
  assert.match(mig, /prosecdef/);
  assert.match(mig, /set search_path to/);
  assert.match(mig, /revoke all on function %s from public/);
  assert.match(mig, /create index if not exists care_records_animal_kind_on_idx/);
  assert.match(mig, /auth\.uid\(\)/);
  assert.match(undo, /UNDO_20261220090000|calendar_stamp/);
});

test("directory search stays paginated and asks for one page of lean columns", () => {
  const src = readFileSync(join(ROOT, "lib/directory.ts"), "utf8");
  assert.match(src, /PAGE_SIZE = 25/);
  assert.match(src, /p_offset: page \* PAGE_SIZE/);
  assert.match(src, /Math.min\(PAGE_SIZE/);
  const page = readFileSync(join(ROOT, "app/(app)/businesses/page.tsx"), "utf8");
  assert.match(page, /page \* PAGE_SIZE/);
});

test("care_records reads batch by horse instead of one query per horse", () => {
  const health = readFileSync(join(ROOT, "lib/data/health.ts"), "utf8");
  assert.match(health, /listReadingsForHorses/);
  assert.match(health, /\.in\("animal_id", ids\)/);
  assert.match(health, /p_animals: animals/);
  const card = readFileSync(join(ROOT, "app/(app)/health/first-aid/card/page.tsx"), "utf8");
  assert.match(card, /listReadingsForHorses/);
  assert.doesNotMatch(card, /listReadings\(h\.id\)/);
  const care = readFileSync(join(ROOT, "lib/data/care.ts"), "utf8");
  assert.match(care, /from\("care_records"\)\.select\("id,animal_id,area_code,kind,title,occurred_on,details,created_at,version,created_by,next_due_on,expires_on,file_paths,only_me,expenses\(amount_cents\)"\)/);
});

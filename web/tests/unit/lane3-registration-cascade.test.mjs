import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registrationCascadeTargets } from "../../src/features/papertrail/domain/cascade.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20261221041000_lane3_cascades.sql", import.meta.url), "utf8");

test("registration paper upload cascade updates StableBook PaperTrail StallionRow HerdBook BrandBook", () => {
  assert.deepEqual([...registrationCascadeTargets()], [
    "stablebook", "papertrail", "stallionrow", "herdbook", "brandbook",
  ]);
});

test("registration cascade SQL writes papers, graph edges, and herd records", () => {
  const fn = sql.slice(sql.indexOf("lane3_registration_cascade"), sql.indexOf("lane3_brand_cascade"));
  assert.match(fn, /insert into horsegpt\.stablebook_profiles/);
  assert.match(fn, /insert into horsegpt\.papertrail_upload_fields/);
  assert.match(fn, /insert into core\.graph_edges/);
  assert.match(fn, /insert into horsegpt\.stallionrow_public_pages/);
  assert.match(fn, /insert into horsegpt\.herdbook_animals/);
  assert.match(fn, /lane3_emit_cascade/);
  assert.doesNotMatch(fn, /stallion_id, mare_id/);
});

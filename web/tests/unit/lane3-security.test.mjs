import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const stable = readFileSync(new URL("../../supabase/migrations/20261221040100_lane3_stablebook.sql", import.meta.url), "utf8");
const hydrate = readFileSync(new URL("../../supabase/migrations/20261221040900_lane3_layer8c.sql", import.meta.url), "utf8");
const cascade = readFileSync(new URL("../../supabase/migrations/20261221041000_lane3_cascades.sql", import.meta.url), "utf8");

test("owner history never overwrites current_owner and checks animal ownership", () => {
  const fn = stable.slice(stable.indexOf("stablebook_record_owner"), stable.indexOf("stablebook_owner_claim_token"));
  assert.match(fn, /a\.owner_id = v_uid/);
  assert.doesNotMatch(fn, /update horsegpt\.animals set current_owner/);
  assert.match(stable, /revoke select \(claim_token\) on horsegpt\.animals from anon, authenticated/);
});

test("hydrate and temporal close refuse a caller who does not own the horse", () => {
  assert.match(hydrate, /p_member is distinct from v_uid/);
  assert.match(hydrate, /Profile already claimed/);
  assert.match(hydrate, /matching claim token/);
  assert.match(cascade, /core\.edge_visible/);
  assert.match(cascade, /Only the owner can close this edge/);
});

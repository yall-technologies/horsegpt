// My Horses W7 person-by-person access check: builds made-up people and horses, records what each person can do
// with each horse (view, edit, manage, add records), applies the E3 change file, records again, prints every
// difference and rolls everything back. Run on a database that does NOT have 20261219142000 yet.
// Usage: DATABASE_URL=postgres://... node supabase/test/levels-compare.mjs supabase/migrations/20261219142000_horsegpt_my_horses_levels.sql
import { readFileSync } from "node:fs";
import { db, as, asOwner } from "./harness/rls-harness.mjs";
import { one, member, page, admin } from "./harness/profiles_social-helpers.mjs";

const file = process.argv[2];
await db.query("begin");
const ppl = {};
for (const k of ["owner", "view", "add", "edit", "manage", "ended", "pending", "pageOwner", "share", "stranger", "livesAt"]) { await asOwner(); ppl[k] = await member(); }
const farm = await page(ppl.livesAt, "farm");
const llc = await page(ppl.pageOwner, "business");
const horses = {};
for (const v of ["members", "team", "private", "hidden"]) {
  await as("authenticated", ppl.owner);
  horses[v] = (await one(`insert into horsegpt.animals (name, visibility) values ('Test Level Horse', $1) returning id`, [v === "hidden" ? "members" : v])).id;
}
await asOwner();
const boss = await admin();
await as("authenticated", boss);
await db.query(`update horsegpt.animals set hidden_at = now() where id = $1`, [horses.hidden]);
await asOwner();
for (const h of Object.values(horses)) {
  const tie = (u, perm, add, status = "active", end = null, profile = null) => db.query(
    `insert into horsegpt.animal_ties (animal_id, party_user_id, party_profile_id, role, permission, can_add_records, status, end_date) values ($1, $2, $3, 'trainer', $4, $5, $6, $7)`,
    [h, profile ? null : u, profile, perm, add, status, end]);
  await tie(ppl.view, "view", false); await tie(ppl.add, "view", true); await tie(ppl.edit, "edit", false);
  await tie(ppl.manage, "manage", false); await tie(ppl.ended, "edit", false, "active", "2020-01-01");
  await tie(ppl.pending, "edit", false, "pending"); await tie(null, "edit", false, "active", null, llc);
  await db.query(`insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health) values ($1, $2, 'vet', true)`, [h, ppl.share]);
  await db.query(`update horsegpt.animals set lives_at_profile_id = $2 where id = $1`, [h, farm]);
}
async function snap() {
  const out = {};
  for (const [pk, u] of Object.entries(ppl)) for (const [hk, h] of Object.entries(horses)) {
    await as("authenticated", u);
    const r = await one(`select horsegpt.can_view_animal($1) v, horsegpt.can_edit_animal($1) e, horsegpt.can_manage_animal($1) m,
      horsegpt.can_add_animal_records($1) ag, horsegpt.can_add_animal_records($1, 'health') ah, horsegpt.can_enter_animal($1) en`, [h]);
    out[`${pk}/${hk}`] = r;
  }
  await asOwner();
  return out;
}
const before = await snap();
await db.query(readFileSync(file, "utf8"));
const after = await snap();
let diffs = 0;
for (const k of Object.keys(before)) for (const c of Object.keys(before[k])) {
  if (before[k][c] !== after[k][c]) { diffs += 1; console.log(`DIFF ${k} ${c}: ${before[k][c]} -> ${after[k][c]}`); }
}
console.log(`${Object.keys(before).length} person-horse pairs x 6 checks; ${diffs} differences`);
await db.query("rollback");
await db.end();

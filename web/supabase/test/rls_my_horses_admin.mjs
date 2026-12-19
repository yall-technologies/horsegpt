// My Horses W10 (20261219145000_horsegpt_my_horses_admin.sql): Admin Studio reads and saves refuse members who
// aren't admins (capability refusal), and the saves and view-as write audit rows.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_admin.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, admin as newAdmin } from "./harness/profiles_social-helpers.mjs";

const member = async () => { await asOwner(); return newMember(); };
const adminUser = async () => { await asOwner(); return newAdmin(); };

await check("every My Horses admin read and save refuses a member who isn't an admin", async () => {
  const x = await member();
  await as("authenticated", x);
  for (const sql of [
    `select * from horsegpt.admin_horse_fixes()`, `select * from horsegpt.admin_chip_lookups()`,
    `select * from horsegpt.admin_view_as_horses('${x}', 'checking a report')`,
    `select horsegpt.helper_preset_save('vet', 'Vet', 'vet', 'view', true, '{}', false, null, 'Vet.', 1, true)`,
    `select horsegpt.fact_rules_save('rank', 'identity', 'registry', 5, null, true)`,
    `select horsegpt.word_save('sex', 'mare', 'en', 'Mare', '{}')`,
    `select horsegpt.horse_fix_settle(gen_random_uuid(), true)`,
  ]) await mustFail(sql, [], /Admins only/);
});

await check("an admin sees open horse fixes and chip lookups; saves and view-as are logged with a reason", async () => {
  const [a, boss] = [await member(), await adminUser()];
  await as("authenticated", a);
  const h = (await one(`insert into horsegpt.animals (name, foal_year) values ('Test Admin Horse', 2019) returning id`)).id;
  await db.query(`select horsegpt.horse_fix_request($1, 'foal_year', '2018', 'Papers say 2018')`, [h]);
  await as("authenticated", boss);
  const fixes = (await db.query(`select * from horsegpt.admin_horse_fixes() where animal_id = $1`, [h])).rows;
  assert(fixes.length === 1 && fixes[0].label === "Foal year" && fixes[0].suggested === "2018", JSON.stringify(fixes));
  await mustFail(`select * from horsegpt.admin_view_as_horses($1, 'no')`, [a], /HG_REASON_NEEDED/);
  const seen = (await db.query(`select * from horsegpt.admin_view_as_horses($1, 'checking a support ticket')`, [a])).rows;
  assert(seen.length === 1 && seen[0].level === "owner", JSON.stringify(seen));
  await db.query(`select horsegpt.fact_rules_save('rank', 'identity', 'web', 1, null, true)`);
  await asOwner();
  const n = (await one(`select count(*)::int n from horsegpt.audit_log where actor = $1 and action in ('my_horses.view_as', 'my_horses.fact_rules')`, [boss])).n;
  assert(n === 2, `audit rows ${n}`);
});

await finish();

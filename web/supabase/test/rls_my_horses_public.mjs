// My Horses E5 / W9 (20261219144000_horsegpt_my_horses_public.sql): one read for every horse field. Visitors get
// each group the owner left Public; members get Members too; chip numbers start at Team; minors' names follow the
// minor rule; public search finds Public horses only; chip lookup is limited and logged; offline sends repeat safely.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_my_horses_public.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, birthDate } from "./harness/profiles_social-helpers.mjs";

const TEEN_AGE = 15;
const member = async (extra) => { await asOwner(); return newMember(extra); };
async function horse(owner, name = "Test Public Horse") {
  await as("authenticated", owner);
  const id = (await one(`insert into horsegpt.animals (name, registry_ref) values ($1, 'REG-TEST-1') returning id`, [name])).id;
  await asOwner();
  await db.query(`update horsegpt.animals set audience = 'public' where id = $1`, [id]);
  return id;
}
const card = async (who, h) => { if (who) await as("authenticated", who); else await as("anon", null); return (await one(`select horsegpt.horse_fields($1) j`, [h])).j; };
const setField = async (owner, h, g, a) => { await as("authenticated", owner); await db.query(`select horsegpt.horse_set_field_audience($1, $2, $3)`, [h, g, a]); };

await check("visitors get Public groups; chip numbers start at Team; a narrowed group leaves the visitor card", async () => {
  const [a, b] = [await member(), await member()];
  const h = await horse(a);
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.animal_identifiers (animal_id, kind, value) values ($1, 'microchip', '985 112 000 111 222')`, [h]);
  const v = await card(null, h);
  assert(v && v.name === "Test Public Horse" && v.registry_ref === "REG-TEST-1" && v.ids === undefined, JSON.stringify(v));
  assert((await card(a, h)).ids.length === 1, "owner can't see ids");
  await setField(a, h, "registration", "members");
  assert((await card(null, h)).registry_ref === undefined && (await card(b, h)).registry_ref === "REG-TEST-1", "members field wrong");
  await setField(a, h, "identity", "members");
  assert((await card(null, h)) === null, "visitor still sees a members-only horse");
  await as("anon", null);
  await mustFail(`select * from horsegpt.animals`, [], /permission denied/);
});

await check("a teen on the horse shows as 'Young rider' with initials to visitors", async () => {
  const [a, teen] = [await member(), await member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) })];
  const h = await horse(a);
  await asOwner();
  await db.query(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, visibility) values ($1, $2, 'rider', 'view', 'active', 'members')`, [h, teen]);
  const p = (await card(null, h)).people;
  assert(p.some((x) => x.role === "rider" && /^Young rider /.test(x.name)), JSON.stringify(p));
});

await check("public search finds Public horses by name, not members-only ones, and stops when the switch is off", async () => {
  const a = await member();
  const tag = `Zq${Date.now().toString(36)}`;
  const h1 = await horse(a, `Test ${tag} Open`);
  const h2 = await horse(a, `Test ${tag} Closed`);
  await setField(a, h2, "identity", "members");
  await as("anon", null);
  const ids = (await db.query(`select id from horsegpt.public_horse_search($1)`, [tag])).rows.map((r) => r.id);
  assert(ids.includes(h1) && !ids.includes(h2), JSON.stringify(ids));
  await asOwner();
  await db.query(`update horsegpt.feature_switches set enabled = false where key = 'my_horses_public_card_on'`);
  await as("anon", null);
  assert((await db.query(`select id from horsegpt.public_horse_search($1)`, [tag])).rows.length === 0, "switch off still searches");
  assert((await card(null, h1)) === null, "switch off still shows the card");
});

await check("chip lookup: members only, horse hidden unless ids are Public, tell the owner once, limited per hour", async () => {
  const [a, finder] = [await member(), await member()];
  const h = await horse(a);
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.animal_identifiers (animal_id, kind, value) values ($1, 'microchip', '985-112-000-333-444')`, [h]);
  await as("anon", null);
  await mustFail(`select horsegpt.find_by_chip('985112000333444')`, [], /permission denied|Sign in/);
  await as("authenticated", finder);
  const r = (await one(`select horsegpt.find_by_chip('985 112 000 333 444') j`)).j;
  assert(r.found === true && r.horse === null, JSON.stringify(r));
  await db.query(`select horsegpt.chip_tell_owner($1, 'Found by the road')`, [r.lookup]);
  await mustFail(`select horsegpt.chip_tell_owner($1, 'again')`, [r.lookup], /HG_NOT_FOUND/);
  await setField(a, h, "ids", "public");
  await as("authenticated", finder);
  assert((await one(`select horsegpt.find_by_chip('985112000333444') j`)).j.horse === h, "public ids not opened");
  assert((await one(`select horsegpt.find_by_chip('000000000000') j`)).j.found === false, "found a made-up chip");
  await asOwner();
  assert((await one(`select count(*)::int n from horsegpt.my_horses_events where kind = 'horse.chip_found' and ref_id = $1`, [h])).n === 1, "owner not told");
  await db.query(`update horsegpt.system_settings set value = '3'::jsonb where key = 'chip_lookup_per_hour'`);
  await as("authenticated", finder);
  await mustFail(`select horsegpt.find_by_chip('985112000333444')`, [], /HG_RATE_LIMIT/);
});

await check("offline sends: a repeat gets the first answer; someone else's id is refused", async () => {
  const [a, b] = [await member(), await member()];
  const h = await horse(a);
  const op = "11111111-2222-4333-8444-555555555555";
  await as("authenticated", a);
  assert((await one(`select horsegpt.sync_op_begin($1, $2, 'horse_update', now()) j`, [op, h])).j.repeat === false, "first not new");
  await db.query(`select horsegpt.sync_op_finish($1, '{"ok":true}'::jsonb)`, [op]);
  const again = (await one(`select horsegpt.sync_op_begin($1, $2, 'horse_update', now()) j`, [op, h])).j;
  assert(again.repeat === true && again.result.ok === true, JSON.stringify(again));
  await as("authenticated", b);
  await mustFail(`select horsegpt.sync_op_begin($1, $2, 'horse_update', now())`, [op, h], /HG_NOT_YOURS/);
});

await finish();

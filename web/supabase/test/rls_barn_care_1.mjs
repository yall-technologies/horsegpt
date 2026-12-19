// Barn and horse care: row-level security and function tests, run AS the signed-in role
// ("authenticated" with a JWT subject), never as the service key. Each check runs in a rolled-back transaction.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_care_1.mjs
// Part 1 of 4.
import { randomUUID } from "node:crypto";
import { check, db, as, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, member, rows, one, cnt, eq, ok, world, ALL_TABLES } from "./harness/barn_care-helpers.mjs";

// ---------------------------------------------------------------------------
await check("every new table has row-level security on and forced", async () => {
  await asOwner();
  const r = await rows(`select c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c
    where c.relnamespace = 'horsegpt'::regnamespace and c.relname = any ($1)`, [ALL_TABLES]);
  eq(r.length, ALL_TABLES.length, "tables found");
  for (const t of r) ok(t.relrowsecurity && t.relforcerowsecurity, `${t.relname} not forced`);
  const l = await one(`select relrowsecurity and relforcerowsecurity f from pg_class where oid = 'horsegpt_lockbox.safety_checkins'::regclass`);
  ok(l.f, "safety_checkins not forced");
});
await check("signed-out visitors read no barn-care table and run no barn-care function", async () => {
  await asOwner();
  await as("anon", null);
  for (const t of ALL_TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  await mustFail(`select 1 from horsegpt_lockbox.safety_checkins`, [], /permission denied/);
  for (const f of ["horsegpt.care_today()", "horsegpt.my_barns()", "horsegpt.areas_overview()",
    "horsegpt.area_helper_context('health')", "horsegpt.care_tick()", "horsegpt.calendar_feed_events('x')",
    "horsegpt.calendar_range(now(), now() + interval '1 day')", "horsegpt.care_invite_accept('x')"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
});
await check("reference lists: 21 areas, 21 helpers and their questions; members read, only admins change", async () => {
  const w = await world();
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.management_areas`), 21, "areas");
  eq(await cnt(`select count(*) n from horsegpt.area_helpers`), 21, "helpers");
  ok(await cnt(`select count(*) n from horsegpt.helper_rules`) >= 100, "helper questions");
  eq(await cnt(`select count(distinct area_code) n from horsegpt.helper_rules`), 21, "every area has questions");
  ok(await cnt(`select count(*) n from horsegpt.care_record_kinds`) > 40, "record kinds");
  await mustFail(`insert into horsegpt.management_areas (code, name, sort, icon, color, what_it_covers) values ('fake','Fake',99,'x','#000000','x')`, [], /row-level security/);
  const u = await db.query(`update horsegpt.area_helpers set prompt_text = 'hacked' where area_code = 'health'`);
  eq(u.rowCount, 0, "member changed a helper");
  await as("authenticated", w.AD.id);
  const a = await db.query(`update horsegpt.area_helpers set prompt_text = 'Be brief.' where area_code = 'health'`);
  eq(a.rowCount, 1, "admin could not change a helper");
  await db.query(`insert into horsegpt.helper_rules (area_code, question_key, question_text) values ('dental', 'dental.q99', 'Any new dental notes?')`);
  await db.query(`delete from horsegpt.helper_rules where question_key = 'dental.q99'`);
});
await check("barn invites: one-time, tied to the email, 7 days; only owner gives money or manager; strangers cannot invite", async () => {
  const w = await world();
  await asOwner();
  const fresh = await member();
  await as("authenticated", w.O.id);
  const inv = await one(`select * from horsegpt.care_invite_create(p_email => $1, p_role => 'staff', p_barn => $2)`, [fresh.email, w.barn]);
  const days = await one(`select round(extract(epoch from (expires_at - now())) / 86400) d from horsegpt.care_invites where id = $1`, [inv.id]);
  eq(Number(days.d), 7, "expiry days");
  await as("authenticated", w.X.id);
  eq((await one(`select status from horsegpt.care_invite_peek($1)`, [inv.code])).status, "unknown", "peek by wrong person");
  await mustFail(`select horsegpt.care_invite_accept($1)`, [inv.code], /HG_INVITE_EMAIL/);
  await mustFail(`select * from horsegpt.care_invite_create(p_email => 'a@example.test', p_role => 'staff', p_barn => $1)`, [w.barn], /HG_NOT_ALLOWED/);
  await mustFail(`select * from horsegpt.care_invite_create(p_email => 'a@example.test', p_role => 'vet', p_animal => $1)`, [w.dash], /HG_NOT_ALLOWED/);
  eq(await cnt(`select count(*) n from horsegpt.care_invites`), 0, "stranger sees invites");
  await as("authenticated", fresh.id);
  eq((await one(`select status, target_name from horsegpt.care_invite_peek($1)`, [inv.code])).target_name, "Cedar Draw", "peek");
  await db.query(`select horsegpt.care_invite_accept($1)`, [inv.code]);
  await mustFail(`select horsegpt.care_invite_accept($1)`, [inv.code], /HG_INVITE_INVALID/);
  await as("authenticated", w.M.id);
  await mustFail(`select * from horsegpt.care_invite_create(p_email => 'b@example.test', p_role => 'staff', p_barn => $1, p_can_see_money => true)`, [w.barn], /HG_OWNER_ONLY/);
  await mustFail(`select * from horsegpt.care_invite_create(p_email => 'b@example.test', p_role => 'manager', p_barn => $1)`, [w.barn], /HG_OWNER_ONLY/);
  const m2 = await one(`select * from horsegpt.care_invite_create(p_email => 'b@example.test', p_role => 'farrier', p_barn => $1, p_all_horses => false, p_horse_ids => $2::uuid[])`, [w.barn, [w.dash]]);
  eq(await cnt(`select count(*) n from horsegpt.care_invites where id = $1`, [m2.id]), 1, "manager sees barn invites");
  await db.query(`update horsegpt.care_invites set revoked_at = now() where id = $1`, [m2.id]);
  await mustFail(`select * from horsegpt.care_invite_create(p_email => 'c@example.test', p_role => 'staff', p_barn => $1, p_horse_ids => $2::uuid[])`, [w.barn, [w.rio, randomUUID()]], /HG_NOT_AT_BARN/);
  await asOwner();
  const late = await member();
  await as("authenticated", w.O.id);
  const old = await one(`select * from horsegpt.care_invite_create(p_email => $1, p_role => 'staff', p_barn => $2)`, [late.email, w.barn]);
  await asOwner();
  await db.query(`update horsegpt.care_invites set expires_at = now() - interval '1 minute' where id = $1`, [old.id]);
  await as("authenticated", late.id);
  await mustFail(`select horsegpt.care_invite_accept($1)`, [old.code], /HG_INVITE_INVALID/);
});
await check("barn team: team sees the list, clients and strangers do not; nobody writes member rows directly", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  const team = await rows(`select role from horsegpt.barn_team($1) order by role`, [w.barn]);
  eq(team.map((r) => r.role), ["client", "manager", "owner", "staff", "staff"], "team list");
  eq((await one(`select my_role from horsegpt.my_barns()`)).my_role, "staff", "my_barns role");
  eq(await cnt(`select count(*) n from horsegpt.barn_members`), 4, "staff sees member rows (not the vet, who is per-horse)");
  await mustFail(`insert into horsegpt.barn_members (barn_id, user_id, role) values ($1, $2, 'manager')`, [w.barn, w.X.id], /permission denied/);
  await mustFail(`update horsegpt.barn_members set can_see_money = true`, [], /permission denied/);
  await as("authenticated", w.C.id);
  await mustFail(`select * from horsegpt.barn_team($1)`, [w.barn], /HG_NOT_ALLOWED/);
  eq(await cnt(`select count(*) n from horsegpt.barn_members`), 1, "client sees only own row");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.barn_members`), 0, "stranger sees member rows");
  eq(await cnt(`select count(*) n from horsegpt.my_barns()`), 0, "stranger barns");
  eq(await cnt(`select count(*) n from horsegpt.profiles where id = $1`, [w.barn]), 0, "stranger sees private barn");
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.profiles where id = $1`, [w.barn]), 1, "client reads the private barn page");
});
await check("team changes: owner turns on money and delegation; a manager cannot; people can leave or be removed", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const s = await one(`select id from horsegpt.barn_members where user_id = $1`, [w.S.id]);
  const m = await one(`select id from horsegpt.barn_members where user_id = $1`, [w.M.id]);
  await as("authenticated", w.M.id);
  await mustFail(`select horsegpt.barn_member_update($1, p_can_see_money => true)`, [s.id], /HG_OWNER_ONLY/);
  await mustFail(`select horsegpt.barn_member_update($1, p_acts_for_owner => true)`, [m.id], /HG_NOT_ALLOWED/);
  await db.query(`select horsegpt.barn_member_update($1, p_can_edit => false)`, [s.id]);
  await as("authenticated", w.S.id);
  await mustFail(`select horsegpt.barn_member_update($1, p_can_edit => true)`, [s.id], /HG_NOT_ALLOWED/);
  ok(!(await one(`select horsegpt.barn_can($1, 'edit') b`, [w.barn])).b, "edit switch still on");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.barn_member_update($1, p_acts_for_owner => true)`, [m.id]);
  await as("authenticated", w.M.id);
  ok((await one(`select horsegpt.barn_can($1, 'money') b`, [w.barn])).b, "delegate has owner rights");
  await db.query(`select horsegpt.barn_member_update($1, p_can_see_money => true)`, [s.id]);
  await as("authenticated", w.S.id);
  ok((await one(`select horsegpt.barn_can($1, 'money') b`, [w.barn])).b, "money switch did not apply");
  await db.query(`select horsegpt.barn_member_remove($1)`, [s.id]);
  ok(!(await one(`select horsegpt.barn_can($1, 'any') b`, [w.barn])).b, "left the barn but still on it");
  await as("authenticated", w.N.id);
  await mustFail(`select horsegpt.barn_member_remove($1)`, [m.id], /HG_NOT_ALLOWED/);
});
await check("care records: owner and staff write; no-health staff see no health; client only own horse; vet only Dash; strangers nothing", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, details) values ($1, 'vaccines', 'vaccine', '{"product":"West Nile","lot":"A1"}')`, [w.dash]);
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, details) values ($1, 'feed', 'feed_note', '{"note":"eats slow"}')`, [w.dash]);
  await mustFail(`insert into horsegpt.care_records (animal_id, area_code, kind) values ($1, 'vaccines', 'farrier')`, [w.dash], /foreign key/);
  await as("authenticated", w.N.id);
  eq((await rows(`select area_code from horsegpt.care_records order by area_code`)).map((r) => r.area_code), ["feed"], "no-health staff");
  await mustFail(`insert into horsegpt.care_records (animal_id, area_code, kind) values ($1, 'health', 'vet_visit')`, [w.dash], /row-level security/);
  await as("authenticated", w.V.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records`), 2, "vet sees Dash records");
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, details) values ($1, 'health', 'vet_visit', '{"findings":"sound"}')`, [w.dash]);
  await mustFail(`insert into horsegpt.care_records (animal_id, area_code, kind) values ($1, 'health', 'vet_visit')`, [w.rio], /row-level security/);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records`), 0, "client sees Dash");
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind) values ($1, 'farrier', 'farrier')`, [w.rio]);
  await as("authenticated", w.S.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records where animal_id = $1`, [w.rio]), 1, "staff sees client horse at barn");
  await as("authenticated", w.V.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records where animal_id = $1`, [w.rio]), 0, "vet sees Rio");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records`), 0, "stranger sees records");
  eq(await cnt(`select count(*) n from horsegpt.animals where id = $1`, [w.dash]), 0, "stranger sees private horse");
  await mustFail(`insert into horsegpt.care_records (animal_id, area_code, kind) values ($1, 'health', 'injury')`, [w.dash], /row-level security/);
  eq((await db.query(`update horsegpt.care_records set title = 'x'`)).rowCount, 0, "stranger updated");
  eq((await db.query(`delete from horsegpt.care_records`)).rowCount, 0, "stranger deleted");
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.animals where id = $1`, [w.dash]), 1, "team reads the private horse row");
});
await check("admins manage lists but do not read members' care records; a block cuts a team member off", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind) values ($1, 'dental', 'dental')`, [w.dash]);
  await as("authenticated", w.AD.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records`), 0, "admin reads care records");
  eq(await cnt(`select count(*) n from horsegpt.barn_members`), 0, "admin reads team rows");
  await as("authenticated", w.S.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records`), 1, "staff before block");
  await as("authenticated", w.O.id);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [w.S.id]);
  await as("authenticated", w.S.id);
  eq(await cnt(`select count(*) n from horsegpt.care_records`), 0, "blocked staff still reads");
  ok(!(await one(`select horsegpt.barn_can($1, 'any') b`, [w.barn])).b, "blocked staff still on barn");
});
await check("horse shares: owner shares one horse directly, can revoke; the person can leave; others see nothing", async () => {
  const w = await world();
  await as("authenticated", w.C.id);
  await db.query(`insert into horsegpt.horse_shares (animal_id, user_id, role, granted_by, can_edit) values ($1, $2, 'farrier', $3, true)`, [w.rio, w.X.id, w.C.id]);
  await mustFail(`insert into horsegpt.horse_shares (animal_id, user_id, role, granted_by) values ($1, $2, 'vet', $3)`, [w.dash, w.X.id, w.C.id], /row-level security/);
  await as("authenticated", w.X.id);
  ok((await one(`select horsegpt.can_edit_horse($1, 'farrier') b`, [w.rio])).b, "share gives edit");
  ok(!(await one(`select horsegpt.can_see_horse($1, 'money') b`, [w.rio])).b, "share gives money");
  eq((await db.query(`update horsegpt.horse_shares set can_see_money = true`)).rowCount, 0, "sharee raised own rights");
  await as("authenticated", w.C.id);
  await db.query(`update horsegpt.horse_shares set revoked_at = now() where user_id = $1`, [w.X.id]);
  await as("authenticated", w.X.id);
  ok(!(await one(`select horsegpt.can_see_horse($1) b`, [w.rio])).b, "revoked share still works");
  await as("authenticated", w.V.id);
  eq(await cnt(`select count(*) n from horsegpt.horse_shares`), 1, "vet sees own share");
  await db.query(`delete from horsegpt.horse_shares where user_id = $1`, [w.V.id]);
  ok(!(await one(`select horsegpt.can_see_horse($1) b`, [w.dash])).b, "vet left but still sees");
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.horse_shares`), 0, "others see shares");
});
await check("barn horses: owner links own horse; client and bill payer must be on the team; strangers cannot link", async () => {
  const w = await world();
  await as("authenticated", w.X.id);
  const xh = (await one(`insert into horsegpt.animals (name) values ('Stray') returning id`)).id;
  await mustFail(`insert into horsegpt.barn_horses (barn_id, animal_id) values ($1, $2)`, [w.barn, xh], /row-level security/);
  eq(await cnt(`select count(*) n from horsegpt.barn_horses`), 0, "stranger sees barn horses");
  await as("authenticated", w.O.id);
  const pep = (await one(`insert into horsegpt.animals (name, barn_name) values ('PEPPY JET', 'Pepper') returning id`)).id;
  await mustFail(`insert into horsegpt.barn_horses (barn_id, animal_id, client_user_id) values ($1, $2, $3)`, [w.barn, pep, w.X.id], /HG_NOT_ON_TEAM/);
  await db.query(`insert into horsegpt.barn_horses (barn_id, animal_id, client_user_id) values ($1, $2, $3)`, [w.barn, pep, w.C.id]);
  await mustFail(`insert into horsegpt.barn_horses (barn_id, animal_id) values ($1, $2)`, [w.barn, w.rio], /row-level security|duplicate/);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.my_care_horses()`), 2, "client sees Rio and Pepper");
  await as("authenticated", w.M.id);
  await db.query(`update horsegpt.barn_horses set ended_on = current_date where animal_id = $1`, [pep]);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.my_care_horses()`), 1, "horse that left still visible to client");
});
await check("care_record_add: record plus next-due calendar item with my reminder; wrong kind refused; offline resend is a no-op", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  const ref = randomUUID();
  const r = await one(`select horsegpt.care_record_add(p_animal => $1, p_area => 'vaccines', p_kind => 'vaccine', p_occurred_on => '2026-04-03',
     p_details => '{"product":"West Nile"}', p_title => 'West Nile', p_next_due_on => '2027-04-03', p_remind_minutes => '{20160}', p_client_ref => $2) j`, [w.dash, ref]);
  ok(r.j.event_id && r.j.record_id, "no event made");
  const again = await one(`select horsegpt.care_record_add(p_animal => $1, p_area => 'vaccines', p_kind => 'vaccine', p_client_ref => $2) j`, [w.dash, ref]);
  ok(again.j.duplicate && again.j.record_id === r.j.record_id, "offline resend made a second record");
  const ev = await one(`select title, record_kind, all_day from horsegpt.calendar_events where id = $1`, [r.j.event_id]);
  eq([ev.title, ev.record_kind, ev.all_day], ["West Nile due", "vaccine", true], "event");
  eq(await cnt(`select count(*) n from horsegpt.event_reminders where event_id = $1 and minutes_before = 20160`, [r.j.event_id]), 1, "reminder");
  await mustFail(`select horsegpt.care_record_add(p_animal => $1, p_area => 'vaccines', p_kind => 'farrier')`, [w.dash], /HG_BAD_KIND/);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.care_record_add(p_animal => $1, p_area => 'vaccines', p_kind => 'vaccine')`, [w.dash], /row-level security/);
});
await check("care_record_patch: two people's field edits both survive; a stale save is refused; strangers cannot patch", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const id = (await one(`insert into horsegpt.care_records (animal_id, area_code, kind, details) values ($1, 'health', 'vet_visit', '{"a":1}') returning id`, [w.dash])).id;
  await as("authenticated", w.V.id);
  eq((await one(`select horsegpt.care_record_patch($1, '{"findings":"sound"}') v`, [id])).v, 2, "version");
  await as("authenticated", w.S.id);
  await db.query(`select horsegpt.care_record_patch($1, '{"weight":1100}')`, [id]);
  eq((await one(`select details from horsegpt.care_records where id = $1`, [id])).details, { a: 1, weight: 1100, findings: "sound" }, "merged");
  await mustFail(`select horsegpt.care_record_patch($1, '{"x":1}', 1)`, [id], /HG_STALE/);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.care_record_patch($1, '{"x":1}')`, [id], /HG_NOT_FOUND/);
});
await check("calendar repeat rules: every 6 weeks, yearly, Mon/Wed/Fri x5, daily until, month ends, daylight saving; range limit", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const add = async (cols, vals) => (await one(`insert into horsegpt.calendar_events (area_code, title, ${cols}) values (${vals}) returning id`)).id;
  const six = await add(`starts_at, repeat_freq, repeat_interval`, `'farrier', 'Reset', '2026-01-05 10:00Z', 'weekly', 6`);
  let r = await rows(`select occurs_at from horsegpt.calendar_range('2026-01-01Z', '2026-06-01Z') where event_id = $1`, [six]);
  eq(r.map((x) => x.occurs_at.toISOString().slice(0, 10)), ["2026-01-05", "2026-02-16", "2026-03-30", "2026-05-11"], "6 weeks");
  const yr = await add(`starts_at, all_day, repeat_freq`, `'dental', 'Float', '2025-03-01Z', true, 'yearly'`);
  r = await rows(`select occurs_at from horsegpt.calendar_range('2026-01-01Z', '2027-01-31Z') where event_id = $1`, [yr]);
  eq(r.map((x) => x.occurs_at.toISOString().slice(0, 10)), ["2026-03-01"], "yearly");
  const mwf = await add(`starts_at, repeat_freq, repeat_byday, repeat_count`, `'training', 'Ride plan', '2026-01-07 09:00Z', 'weekly', '{1,3,5}', 5`);
  r = await rows(`select occurs_at, occurrence_no from horsegpt.calendar_range('2026-01-01Z', '2026-02-01Z') where event_id = $1`, [mwf]);
  eq(r.map((x) => x.occurs_at.toISOString().slice(5, 10)), ["01-07", "01-09", "01-12", "01-14", "01-16"], "mwf");
  eq(r.map((x) => x.occurrence_no), [1, 2, 3, 4, 5], "mwf numbers");
  r = await rows(`select occurrence_no from horsegpt.calendar_range('2026-01-13Z', '2026-02-01Z') where event_id = $1`, [mwf]);
  eq(r.map((x) => x.occurrence_no), [4, 5], "numbers when starting mid-series");
  const until = await add(`starts_at, repeat_freq, repeat_until`, `'barn', 'Chores', '2026-02-01 06:00Z', 'daily', '2026-02-10'`);
  eq(await cnt(`select count(*) n from horsegpt.calendar_range('2026-01-01Z', '2026-03-01Z') where event_id = $1`, [until]), 10, "daily until");
  const mon = await add(`starts_at, repeat_freq, repeat_count`, `'money', 'Board', '2026-01-31 12:00Z', 'monthly', 3`);
  r = await rows(`select occurs_at from horsegpt.calendar_range('2026-01-01Z', '2026-12-01Z') where event_id = $1`, [mon]);
  eq(r.map((x) => x.occurs_at.toISOString().slice(0, 10)), ["2026-01-31", "2026-02-28", "2026-03-31"], "month ends");
  const dst = await add(`starts_at, tz, repeat_freq`, `'feed', 'Breakfast', '2026-03-06 07:00 America/Chicago', 'America/Chicago', 'daily'`);
  r = await rows(`select occurs_at from horsegpt.calendar_range('2026-03-07Z', '2026-03-10Z') where event_id = $1`, [dst]);
  eq(r.map((x) => x.occurs_at.toISOString().slice(0, 16)), ["2026-03-07T13:00", "2026-03-08T12:00", "2026-03-09T12:00"], "7am local across DST");
  await mustFail(`select * from horsegpt.calendar_range('2026-01-01Z', '2027-06-01Z')`, [], /HG_RANGE/);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_range('2026-01-01Z', '2026-06-01Z')`), 0, "stranger sees personal items");
});

await finish();

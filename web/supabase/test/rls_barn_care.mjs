// Barn and horse care: row-level security and function tests, run AS the signed-in role
// ("authenticated" with a JWT subject), never as the service key. Each check runs in a rolled-back transaction.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_care.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() {
  await db.query("reset role");
}
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "TX", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member() {
  const email = `${randomUUID()}@example.test`;
  return { id: await signUp(await makeInvite(email), email), email };
}

const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const cnt = async (sql, p = []) => Number((await db.query(sql, p)).rows[0].n);
function eq(got, want, msg) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}
function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}

// Invite `who` (by email) as `inviter`, then accept as `who`.
async function join(inviter, who, o) {
  await as("authenticated", inviter.id);
  const inv = await one(
    `select * from horsegpt.care_invite_create(p_email => $1, p_role => $2, p_barn => $3, p_animal => $4,
       p_can_see_health => $5, p_can_see_money => $6, p_can_edit => $7, p_all_horses => $8, p_horse_ids => $9::uuid[])`,
    [who.email, o.role, o.barn ?? null, o.animal ?? null, o.health ?? true, o.money ?? false, o.edit ?? false, o.all ?? true, o.horses ?? []]);
  await as("authenticated", who.id);
  await db.query(`select horsegpt.care_invite_accept($1)`, [inv.code]);
  return inv;
}

// A barn (Cedar Draw, private) owned by O with horse Dash (private). M manager, S staff (edit), N staff without the
// health switch, C client with own horse Rio at the barn, V vet invited to Dash only, X a stranger, AD an admin.
async function world() {
  await asOwner();
  const [O, M, S, N, C, V, X, AD] = [await member(), await member(), await member(), await member(), await member(),
    await member(), await member(), await member()];
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [AD.id]);
  await as("authenticated", O.id);
  const barn = (await one(`insert into horsegpt.profiles (kind, slug, name, visibility) values ('farm', $1, 'Cedar Draw', 'private') returning id`,
    ["cedar-" + randomUUID().slice(0, 8)])).id;
  const dash = (await one(`insert into horsegpt.animals (name, barn_name, farm_id, visibility, sex) values ('SAMPLE BRISK ARROW', 'Dash', $1, 'private', 'gelding') returning id`, [barn])).id;
  await join(O, M, { role: "manager", barn, edit: true });
  await join(O, S, { role: "staff", barn, edit: true });
  await join(O, N, { role: "staff", barn, edit: true, health: false });
  await join(O, C, { role: "client", barn });
  await as("authenticated", C.id);
  const rio = (await one(`insert into horsegpt.animals (name, barn_name, visibility) values ('RIO GRANDE JET', 'Rio', 'private') returning id`)).id;
  await db.query(`insert into horsegpt.barn_horses (barn_id, animal_id, client_user_id, billpayer_user_id) values ($1, $2, $3, $3)`, [barn, rio, C.id]);
  await join(O, V, { role: "vet", animal: dash, health: true, edit: true });
  return { O, M, S, N, C, V, X, AD, barn, dash, rio };
}

const ALL_TABLES = ["management_areas", "care_record_kinds", "area_helpers", "helper_rules", "barn_members", "care_invites",
  "barn_horses", "horse_shares", "providers", "provider_horses", "care_records", "barn_places", "place_assignments",
  "turnout_groups", "medication_plans", "feed_plans", "feed_items", "feed_ticks", "inventory_items", "equipment", "trips",
  "checklists", "checklist_ticks", "time_entries", "training_logs", "video_comments", "booking_slots", "bookings",
  "expenses", "expense_splits", "board_plans", "client_invoices", "invoice_lines", "client_contracts", "sales_leads",
  "barn_messages", "haul_posts", "outbreak_alerts", "calendar_events", "calendar_occurrences", "event_reminders",
  "care_notifications", "care_notification_prefs", "calendar_feeds", "care_helper_asks"];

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

await check("medication plan: 10 doses twice a day make exactly 10 dated doses, then stop; reminders follow the doses", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = await one(`select horsegpt.medication_plan_create(p_animal => $1, p_drug => 'Bute', p_starts_at => now() + interval '20 minutes',
     p_doses => 10, p_every_hours => 12, p_dose => 1, p_dose_unit => 'g', p_remind_minutes => 15) j`, [w.dash]);
  eq(await cnt(`select count(*) n from horsegpt.calendar_range(now(), now() + interval '30 days') where event_id = $1`, [p.j.event_id]), 10, "doses");
  const last = await one(`select max(occurrence_no) m from horsegpt.calendar_range(now(), now() + interval '30 days') where event_id = $1`, [p.j.event_id]);
  eq(last.m, 10, "last dose number");
  ok((await one(`select ends_on = ((starts_at + interval '108 hours') at time zone 'UTC')::date b from horsegpt.medication_plans where id = $1`, [p.j.plan_id])).b, "plan end date");
  await asOwner();
  await db.query(`select horsegpt.care_tick()`);
  const q = await cnt(`select count(*) n from horsegpt.care_notifications where event_id = $1`, [p.j.event_id]);
  ok(q >= 2 && q <= 3, `expected 2-3 queued dose reminders in the next day, got ${q}`);
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.medication_plans`), 0, "no-health staff sees medications");
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.medication_plan_create(p_animal => $1, p_drug => 'x', p_starts_at => now(), p_doses => 2)`, [w.dash], /row-level security/);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.medication_plan_create(p_animal => $1, p_drug => 'x', p_starts_at => now(), p_doses => 0)`, [w.dash], /HG_DOSES/);
});

await check("'Farrier done' logs the visit and books the next one 6 weeks out, with the same reminders", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const prov = (await one(`insert into horsegpt.providers (kind, name, phone) values ('farrier', 'Sam Shoes', '555-123-4567') returning id`)).id;
  const ev = (await one(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, record_kind, repeat_after_done_days, provider_id)
     values ($1, 'farrier', 'Farrier', now() - interval '1 hour', 'farrier', 42, $2) returning id`, [w.dash, prov])).id;
  await db.query(`select horsegpt.calendar_set_reminders($1, '{1440}')`, [ev]);
  await as("authenticated", w.S.id);
  const r = await one(`select horsegpt.calendar_complete($1, p_details => '{"work":"reset, pads"}') j`, [ev]);
  const rec = await one(`select kind, area_code, details ->> 'work' work, provider_id, next_due_on - current_date d from horsegpt.care_records where id = $1`, [r.j.record_id]);
  eq([rec.kind, rec.area_code, rec.work, rec.provider_id, rec.d], ["farrier", "farrier", "reset, pads", prov, 42], "visit record");
  const nx = await one(`select (starts_at at time zone 'UTC')::date - current_date d, status from horsegpt.calendar_events where id = $1`, [r.j.next_event_id]);
  eq([nx.d, nx.status], [42, "open"], "next visit");
  eq((await one(`select status from horsegpt.calendar_events where id = $1`, [ev])).status, "done", "first marked done");
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.event_reminders where event_id = $1`, [r.j.next_event_id]), 1, "reminder copied");
  await as("authenticated", w.C.id);
  await mustFail(`select horsegpt.calendar_complete($1)`, [r.j.next_event_id], /HG_NOT_FOUND/);
});

await check("tasks: assignees see and complete them; staff without edit can complete their own; bad assignee and no-health refused", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const s = await one(`select id from horsegpt.barn_members where user_id = $1`, [w.N.id]);
  await db.query(`select horsegpt.barn_member_update($1, p_can_edit => false)`, [s.id]);
  const t = (await one(`insert into horsegpt.calendar_events (barn_id, area_code, kind, title, starts_at, assignees)
     values ($1, 'staff', 'task', 'Clean water tanks', now(), $2) returning id`, [w.barn, [w.N.id]])).id;
  await mustFail(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at, assignees) values ($1, 'staff', 'x', now(), $2)`, [w.barn, [w.X.id]], /HG_BAD_ASSIGNEE/);
  const h = (await one(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at) values ($1, 'health', 'Vet day', now()) returning id`, [w.barn])).id;
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where id = $1`, [h]), 0, "no-health staff sees health item");
  await mustFail(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at) values ($1, 'staff', 'x', now())`, [w.barn], /row-level security/);
  const r = await one(`select horsegpt.calendar_complete($1) j`, [t]);
  eq(r.j.status, "done", "assignee completed");
  eq((await one(`select done_by from horsegpt.calendar_events where id = $1`, [t])).done_by, w.N.id, "who did it");
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_events`), 0, "client sees barn tasks");
  await mustFail(`select horsegpt.calendar_complete($1)`, [t], /HG_NOT_FOUND/);
  await as("authenticated", w.X.id);
  eq((await db.query(`update horsegpt.calendar_events set title = 'x'`)).rowCount, 0, "stranger edited");
  eq((await db.query(`delete from horsegpt.calendar_events`)).rowCount, 0, "stranger deleted");
});

await check("one date at a time: skip, move and reopen; moved dates show at the new time; offline resend ignored; wrong date refused", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const e = (await one(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, repeat_freq) values ($1, 'barn', 'Turnout', '2026-05-01 08:00Z', 'daily') returning id`, [w.dash])).id;
  await db.query(`select horsegpt.calendar_complete($1, '2026-05-02 08:00Z', 'skip')`, [e]);
  await db.query(`select horsegpt.calendar_complete($1, '2026-05-03 08:00Z', 'move', '2026-05-03 15:00Z')`, [e]);
  const ref = randomUUID();
  await db.query(`select horsegpt.calendar_complete($1, '2026-05-04 08:00Z', 'done', p_client_ref => $2)`, [e, ref]);
  const dup = await one(`select horsegpt.calendar_complete($1, '2026-05-04 08:00Z', 'done', p_client_ref => $2) j`, [e, ref]);
  ok(dup.j.duplicate, "offline resend not flagged");
  const r = await rows(`select occurs_at, status from horsegpt.calendar_range('2026-05-01Z', '2026-05-05Z') where event_id = $1 order by occurs_at`, [e]);
  eq(r.map((x) => [x.occurs_at.toISOString().slice(5, 16), x.status]),
    [["05-01T08:00", "open"], ["05-02T08:00", "skipped"], ["05-03T15:00", "open"], ["05-04T08:00", "done"]], "dates");
  await db.query(`select horsegpt.calendar_complete($1, '2026-05-02 08:00Z', 'reopen')`, [e]);
  eq((await one(`select status from horsegpt.calendar_occurrences where event_id = $1 and occurs_at = '2026-05-02 08:00Z'`, [e])).status, "open", "reopen");
  await mustFail(`select horsegpt.calendar_complete($1, '2026-05-02 09:00Z', 'done')`, [e], /HG_NO_SUCH_DATE/);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_occurrences`), 0, "stranger sees occurrences");
  await mustFail(`insert into horsegpt.calendar_occurrences (event_id, occurs_at) values ($1, now())`, [e], /permission denied/);
});

await check("Today, due soon, horse status and All areas: overdue first, daily chores never overdue, 21 areas listed", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await db.query(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, all_day) values
     ($1, 'vaccines', 'Rabies due', (current_date - 3)::timestamptz, true),
     ($1, 'farrier', 'Farrier', (current_date)::timestamptz + interval '10 hours', false),
     ($1, 'dental', 'Float', (current_date + 3)::timestamptz, true)`, [w.dash]);
  await db.query(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at, repeat_freq) values ($1, 'barn', 'Morning chores', (current_date - 5)::timestamptz + interval '6 hours', 'daily')`, [w.barn]);
  const t = await rows(`select bucket, title from horsegpt.care_today(current_date, 'UTC')`);
  eq(t[0].bucket, "overdue", "overdue first");
  eq(t.filter((x) => x.bucket === "overdue").map((x) => x.title), ["Rabies due"], "only the single item is overdue");
  eq(t.filter((x) => x.bucket === "today").map((x) => x.title).sort(), ["Farrier", "Morning chores"], "today");
  ok(t.some((x) => x.bucket === "this_week" && x.title === "Float"), "this week");
  const soon = await rows(`select title from horsegpt.care_due_soon(30)`);
  ok(!soon.some((x) => x.title === "Morning chores") && soon.some((x) => x.title === "Float"), "due soon");
  const hs = await rows(`select name, overdue, due_today from horsegpt.care_horse_status(current_date, 'UTC')`);
  eq(hs.map((x) => [x.name, x.overdue, x.due_today]), [["Dash", 1, 1], ["Rio", 0, 0]], "horse status (client horse at the barn too)");
  const ao = await rows(`select code, upcoming_30, set_up from horsegpt.areas_overview()`);
  eq(ao.length, 21, "areas");
  eq(ao.find((x) => x.code === "dental").upcoming_30, 1, "dental upcoming");
  eq(ao.find((x) => x.code === "pedigree").set_up, false, "pedigree not set up");
  await as("authenticated", w.N.id);
  eq((await rows(`select title from horsegpt.care_today(current_date, 'UTC') where bucket = 'overdue'`)).length, 0, "no-health staff sees vaccines due");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.care_today(current_date, 'UTC')`), 0, "stranger today");
});

await check("money: staff without the money switch see no expense or invoice; owner bills the client; client sees only own sent invoices", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ex = (await one(`insert into horsegpt.expenses (barn_id, animal_id, kind, amount_cents, vendor, billable_to_client) values ($1, $2, 'farrier', 9000, 'Sam Shoes', true) returning id`, [w.barn, w.rio])).id;
  const split = (await one(`insert into horsegpt.expenses (barn_id, kind, amount_cents) values ($1, 'feed', 10000) returning id`, [w.barn])).id;
  await db.query(`insert into horsegpt.expense_splits (expense_id, animal_id, amount_cents) values ($1, $2, 5000), ($1, $3, 5000)`, [split, w.dash, w.rio]);
  await db.query(`insert into horsegpt.board_plans (barn_id, animal_id, client_user_id, monthly_cents) values ($1, $2, $3, 60000)`, [w.barn, w.rio, w.C.id]);
  await mustFail(`insert into horsegpt.client_invoices (barn_id, client_user_id) values ($1, $2)`, [w.barn, w.X.id], /HG_NOT_ON_TEAM/);
  await mustFail(`insert into horsegpt.client_contracts (barn_id, client_user_id, kind, title) values ($1, $2, 'waiver', 'x')`, [w.barn, w.X.id], /HG_NOT_ON_TEAM/);
  for (const who of [w.S, w.M, w.V, w.C, w.X]) {
    await as("authenticated", who.id);
    eq(await cnt(`select count(*) n from horsegpt.expenses`), 0, "expenses leak");
    eq(await cnt(`select count(*) n from horsegpt.expense_splits`), 0, "splits leak");
    eq(await cnt(`select count(*) n from horsegpt.board_plans`), 0, "board leak");
    eq(await cnt(`select count(*) n from horsegpt.client_invoices`), 0, "invoice leak");
    eq(await cnt(`select count(*) n from horsegpt.money_report($1)`, [w.barn]), 0, "report leak");
    await mustFail(`insert into horsegpt.expenses (barn_id, kind, amount_cents) values ($1, 'fuel', 100)`, [w.barn], /row-level security/);
    await mustFail(`select horsegpt.board_billing_run($1)`, [w.barn], /HG_NOT_ALLOWED/);
  }
  await as("authenticated", w.S.id);
  await db.query(`insert into horsegpt.expenses (kind, amount_cents) values ('fuel', 4500)`);
  eq(await cnt(`select count(*) n from horsegpt.expenses`), 1, "own personal expense");
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.expenses`), 2, "owner sees barn expenses only, not staff's own");
  eq(await one(`select horsegpt.board_billing_run($1) n`, [w.barn]).then((r) => r.n), 1, "invoices made");
  eq(await one(`select horsegpt.board_billing_run($1) n`, [w.barn]).then((r) => r.n), 1, "second run reuses the draft");
  const inv = await one(`select id from horsegpt.client_invoices where client_user_id = $1`, [w.C.id]);
  const lines = await rows(`select source_kind, amount_cents from horsegpt.invoice_lines where invoice_id = $1 order by source_kind`, [inv.id]);
  eq(lines.map((l) => [l.source_kind, Number(l.amount_cents)]), [["board", 60000], ["expense", 9000]], "lines (no duplicates)");
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.client_invoices`), 0, "client sees draft");
  await as("authenticated", w.O.id);
  const due = await one(`select horsegpt.invoice_send($1, current_date + 10) ev`, [inv.id]);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.client_invoices`), 1, "client sees sent invoice");
  eq(await cnt(`select count(*) n from horsegpt.invoice_lines`), 2, "client sees lines");
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where id = $1`, [due.ev]), 1, "client sees due date");
  eq((await db.query(`update horsegpt.client_invoices set status = 'paid'`)).rowCount, 0, "client marked paid");
  await mustFail(`insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values ($1, 'credit', -100)`, [inv.id], /row-level security/);
  await as("authenticated", w.S.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where id = $1`, [due.ev]), 0, "staff sees invoice due date");
  await asOwner();
  await db.query(`update horsegpt.client_invoices set due_on = current_date - 1 where id = $1`, [inv.id]);
  await db.query(`select horsegpt.care_tick()`);
  eq((await one(`select status from horsegpt.client_invoices where id = $1`, [inv.id])).status, "overdue", "overdue");
  eq(await cnt(`select count(*) n from horsegpt.care_notifications where kind = 'invoice_overdue' and ref_id = $1`, [inv.id]), 2, "owner and client told");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.invoice_mark_paid($1)`, [inv.id]);
  const rep = await rows(`select animal_name, kind, expense_cents, income_cents from horsegpt.money_report($1)`, [w.barn]);
  ok(rep.some((r) => r.animal_name === "Rio" && r.kind === "feed" && Number(r.expense_cents) === 5000), "split by horse");
  ok(rep.some((r) => r.kind === "income_board" && Number(r.income_cents) === 60000), "income");
  await as("authenticated", w.M.id);
  await mustFail(`select horsegpt.invoice_send($1)`, [inv.id], /HG_NOT_ALLOWED/);
  await mustFail(`select horsegpt.invoice_mark_paid($1)`, [inv.id], /HG_NOT_ALLOWED/);
});

await check("contracts: client signs a sent contract; nobody else can write a signature; drafts hidden from the client", async () => {
  const w = await world();
  await as("authenticated", w.M.id);
  const c = (await one(`insert into horsegpt.client_contracts (barn_id, client_user_id, animal_id, kind, title, renews_on) values ($1, $2, $3, 'boarding', 'Board 2027', '2027-12-31') returning id`, [w.barn, w.C.id, w.rio])).id;
  await mustFail(`update horsegpt.client_contracts set signed_name = 'Forged', status = 'signed' where id = $1`, [c], /HG_SIGNATURE/);
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.client_contracts`), 0, "client sees a draft");
  await mustFail(`select horsegpt.contract_sign($1, 'Casey Client')`, [c], /HG_NOT_FOUND/);
  await as("authenticated", w.M.id);
  await db.query(`update horsegpt.client_contracts set status = 'sent' where id = $1`, [c]);
  await as("authenticated", w.C.id);
  await db.query(`select horsegpt.contract_sign($1, 'Casey Client')`, [c]);
  eq((await one(`select status, signed_name from horsegpt.client_contracts where id = $1`, [c])).signed_name, "Casey Client", "signed");
  eq((await db.query(`update horsegpt.client_contracts set title = 'x'`)).rowCount, 0, "client edited contract");
  for (const who of [w.S, w.X]) {
    await as("authenticated", who.id);
    eq(await cnt(`select count(*) n from horsegpt.client_contracts`), 0, "contract leak");
  }
});

await check("stalls, pastures, turnout: team edits; client and stranger cannot see; a stall needs a horse at the barn", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  const stall = (await one(`insert into horsegpt.barn_places (barn_id, kind, name, map_x, map_y) values ($1, 'stall', 'Stall 1', 10, 20) returning id`, [w.barn])).id;
  const pasture = (await one(`insert into horsegpt.barn_places (barn_id, kind, name) values ($1, 'pasture', 'North') returning id`, [w.barn])).id;
  await db.query(`insert into horsegpt.place_assignments (place_id, barn_id, animal_id) values ($1, $2, $3)`, [stall, w.barn, w.dash]);
  await db.query(`insert into horsegpt.turnout_groups (barn_id, name, place_id, days, animal_ids) values ($1, 'Geldings', $2, '{1,3,5}', $3)`, [w.barn, pasture, [w.dash, w.rio]]);
  await as("authenticated", w.X.id);
  const xh = (await one(`insert into horsegpt.animals (name) values ('Stray') returning id`)).id;
  const xb = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Other') returning id`, ["other-" + randomUUID().slice(0, 8)])).id;
  const xs = (await one(`insert into horsegpt.barn_places (barn_id, kind, name) values ($1, 'stall', 'X1') returning id`, [xb])).id;
  await mustFail(`insert into horsegpt.place_assignments (place_id, barn_id, animal_id) values ($1, $2, $3)`, [xs, xb, w.dash], /HG_NOT_AT_BARN/);
  await mustFail(`insert into horsegpt.turnout_groups (barn_id, name, place_id) values ($1, 'x', $2)`, [xb, stall], /HG_PLACE/);
  await mustFail(`insert into horsegpt.barn_places (barn_id, kind, name) values ($1, 'stall', 'Sneaky')`, [w.barn], /row-level security/);
  for (const t of ["barn_places", "place_assignments", "turnout_groups"]) eq(await cnt(`select count(*) n from horsegpt.${t} where barn_id = $1`, [w.barn]), 0, `stranger ${t}`);
  await as("authenticated", w.C.id);
  for (const t of ["barn_places", "place_assignments", "turnout_groups"]) eq(await cnt(`select count(*) n from horsegpt.${t}`), 0, `client ${t}`);
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.barn_places`), 2, "staff sees places");
  eq((await db.query(`delete from horsegpt.turnout_groups`)).rowCount, 1, "staff with edit deletes");
});

await check("feed plans and the feed board: owner plans, staff tick once (offline resend ignored), strangers see nothing", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const plan = (await one(`insert into horsegpt.feed_plans (animal_id, feeding_time) values ($1, 'morning') returning id`, [w.dash])).id;
  await db.query(`insert into horsegpt.feed_items (plan_id, kind, product, amount, unit) values ($1, 'hay', 'Coastal', 2, 'flakes'), ($1, 'grain', 'Senior', 3, 'lb')`, [plan]);
  await db.query(`insert into horsegpt.feed_items (plan_id, kind, product, stops_on) values ($1, 'supplement', 'Old', current_date - 1)`, [plan]);
  const ev = await one(`select horsegpt.feed_change_create($1, 'Senior', 'Performance', current_date) id`, [w.dash]);
  eq(await cnt(`select count(*) n from horsegpt.calendar_range(now() - interval '1 day', now() + interval '20 days') where event_id = $1`, [ev.id]), 10, "10-day switch");
  await mustFail(`select horsegpt.feed_change_create($1, 'a', 'b', current_date, 0)`, [w.dash], /HG_DAYS/);
  await as("authenticated", w.N.id);
  const ref = randomUUID();
  ok((await one(`select horsegpt.feed_tick($1, current_date, true, null, $2) t`, [plan, ref])).t, "tick");
  ok(!(await one(`select horsegpt.feed_tick($1, current_date, true, null, $2) t`, [plan, ref])).t, "second tick counted");
  const b = await rows(`select name, feeding_time, jsonb_array_length(items) n, ticked from horsegpt.feed_board($1)`, [w.barn]);
  eq(b.map((r) => [r.name, r.feeding_time, r.n, r.ticked]), [["Dash", "morning", 2, true]], "board");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.feed_plans`), 0, "stranger plans");
  eq(await cnt(`select count(*) n from horsegpt.feed_items`), 0, "stranger items");
  eq(await cnt(`select count(*) n from horsegpt.feed_ticks`), 0, "stranger ticks");
  await mustFail(`select horsegpt.feed_tick($1)`, [plan], /HG_NOT_FOUND/);
  await mustFail(`insert into horsegpt.feed_items (plan_id, kind, product) values ($1, 'hay', 'x')`, [plan], /row-level security/);
});

await check("daily checklists: '1 of 3 done', one-tap All done with 'something was different'; strangers cannot tick", async () => {
  const w = await world();
  await as("authenticated", w.M.id);
  const cl = (await one(`insert into horsegpt.checklists (barn_id, name, time_of_day, items) values ($1, 'Morning', 'morning', '[{"key":"feed","label":"Feed"},{"key":"water","label":"Water"},{"key":"stalls","label":"Stalls"}]') returning id`, [w.barn])).id;
  await as("authenticated", w.S.id);
  ok((await one(`select horsegpt.checklist_tick($1, 'water') t`, [cl])).t, "tick");
  let p = await one(`select done, total from horsegpt.checklist_progress($1)`, [w.barn]);
  eq([p.done, p.total], [1, 3], "progress");
  await mustFail(`select horsegpt.checklist_tick($1, 'nope')`, [cl], /HG_NOT_FOUND/);
  eq((await one(`select horsegpt.checklist_all_done($1, current_date, 'Blue left hay', true) n`, [cl])).n, 2, "all done adds the rest");
  p = await one(`select done, something_different from horsegpt.checklist_progress($1)`, [w.barn]);
  eq([p.done, p.something_different], [3, true], "after all done");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.checklists`), 0, "stranger lists");
  eq(await cnt(`select count(*) n from horsegpt.checklist_ticks`), 0, "stranger ticks");
  await mustFail(`insert into horsegpt.checklist_ticks (checklist_id, item_key, on_date) values ($1, 'feed', current_date + 1)`, [cl], /row-level security/);
  await mustFail(`select horsegpt.checklist_all_done($1)`, [cl], /HG_NOT_FOUND/);
  eq(await cnt(`select count(*) n from horsegpt.checklist_progress($1)`, [w.barn]), 0, "stranger progress");
  await db.query(`insert into horsegpt.checklists (name, items) values ('My own', '[]')`);
  eq(await cnt(`select count(*) n from horsegpt.checklists`), 1, "personal list");
});

await check("stock, tack and trailers, trips, my pros: mine-or-barn rules; days left and low stock; client and stranger shut out", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  await db.query(`insert into horsegpt.inventory_items (barn_id, kind, name, unit, on_hand, use_per_day, reorder_days) values ($1, 'hay', 'Coastal', 'bales', 12, 3, 7), ($1, 'grain', 'Senior', 'bags', 30, 1, 7)`, [w.barn]);
  const low = await rows(`select name, days_left from horsegpt.inventory_low($1)`, [w.barn]);
  eq(low.map((r) => [r.name, Number(r.days_left)]), [["Coastal", 4]], "low stock");
  const tr = (await one(`insert into horsegpt.equipment (barn_id, kind, name, serial) values ($1, 'trailer', '4-horse slant', 'VIN123') returning id`, [w.barn])).id;
  await db.query(`insert into horsegpt.trips (barn_id, title, leave_on, return_on, to_states, animal_ids, trailer_id) values ($1, 'Jan 9 race', current_date + 20, current_date + 22, '{OK}', $2, $3)`, [w.barn, [w.dash], tr]);
  const pv = (await one(`insert into horsegpt.providers (barn_id, kind, name, phone, after_hours_phone) values ($1, 'vet', 'Dr. Vet', '555-222-3333', '555-999-0000') returning id`, [w.barn])).id;
  await db.query(`insert into horsegpt.provider_horses (provider_id, animal_id, is_primary) values ($1, $2, true)`, [pv, w.dash]);
  await mustFail(`insert into horsegpt.providers (kind, name, phone) values ('vet', 'Bad', 'call me')`, [], /check constraint/);
  for (const who of [w.C, w.X]) {
    await as("authenticated", who.id);
    for (const t of ["inventory_items", "equipment", "trips"]) eq(await cnt(`select count(*) n from horsegpt.${t}`), 0, `${t} leak`);
    eq((await db.query(`update horsegpt.inventory_items set on_hand = 0`)).rowCount, 0, "outsider changed stock");
  }
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.providers`), 1, "client sees barn pros list");
  eq(await cnt(`select count(*) n from horsegpt.provider_horses`), 0, "client sees which pro serves Dash");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.providers`), 0, "stranger sees pros");
  await mustFail(`insert into horsegpt.provider_horses (provider_id, animal_id) values ($1, $2)`, [pv, w.dash], /row-level security/);
  await db.query(`insert into horsegpt.equipment (kind, name) values ('saddle', 'My roper')`);
  eq(await cnt(`select count(*) n from horsegpt.equipment`), 1, "own tack");
  await mustFail(`insert into horsegpt.trips (barn_id, title, leave_on) values ($1, 'x', current_date)`, [w.barn], /row-level security/);
});

await check("time clock: staff clock in and out; managers see everyone's hours; clients cannot clock in; staff see only their own", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  await db.query(`select horsegpt.clock_in($1)`, [w.barn]);
  await mustFail(`select horsegpt.clock_in($1)`, [w.barn], /HG_ALREADY_IN/);
  await db.query(`update horsegpt.time_entries set clock_in = now() - interval '2 hours'`);
  ok(Number((await one(`select horsegpt.clock_out($1) h`, [w.barn])).h) >= 1.99, "hours");
  await mustFail(`select horsegpt.clock_out($1)`, [w.barn], /HG_NOT_IN/);
  await as("authenticated", w.N.id);
  await db.query(`select horsegpt.clock_in($1)`, [w.barn]);
  eq(await cnt(`select count(*) n from horsegpt.time_entries`), 1, "staff sees only own");
  await as("authenticated", w.M.id);
  eq(await cnt(`select count(*) n from horsegpt.hours_summary($1, current_date - 1, current_date)`, [w.barn]), 2, "manager summary");
  await as("authenticated", w.C.id);
  await mustFail(`select horsegpt.clock_in($1)`, [w.barn], /row-level security/);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.time_entries`), 0, "stranger time entries");
});

await check("training logs and coach comments: rider logs, trainer comments, youth rider page must be the logger's own; strangers shut out", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const kid = (await one(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider', $1, 'J. D.', true) returning id`, ["rider-" + randomUUID().replace(/-/g, "").slice(0, 10)])).id;
  const log = (await one(`insert into horsegpt.training_logs (animal_id, rider_profile_id, kind, minutes, what, how_it_went, run_time_ms, distance_m)
     values ($1, $2, 'run', 30, 'pattern work', 4, 15890, 800) returning id`, [w.dash, kid])).id;
  await as("authenticated", w.S.id);
  await mustFail(`insert into horsegpt.training_logs (animal_id, rider_profile_id) values ($1, $2)`, [w.dash, kid], /HG_RIDER_PAGE/);
  await db.query(`insert into horsegpt.video_comments (training_log_id, at_ms, body) values ($1, 4200, 'Sit deeper at the second barrel')`, [log]);
  const sum = await rows(`select sessions, best_run_ms from horsegpt.training_summary($1)`, [w.dash]);
  eq(sum.map((r) => [r.sessions, r.best_run_ms]), [[1, 15890]], "summary");
  await as("authenticated", w.X.id);
  await db.query(`insert into horsegpt.training_logs (kind, minutes) values ('fitness', 20)`);
  eq(await cnt(`select count(*) n from horsegpt.training_logs`), 1, "stranger sees only own fitness log");
  eq(await cnt(`select count(*) n from horsegpt.video_comments`), 0, "stranger comments");
  await mustFail(`insert into horsegpt.training_logs (animal_id) values ($1)`, [w.dash], /row-level security/);
  await mustFail(`insert into horsegpt.video_comments (training_log_id, body) values ($1, 'spam')`, [log], /row-level security/);
});

await check("lessons and arena: client books an open slot, full slots refused, arena double booking refused, cancel reopens", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  const arena = (await one(`insert into horsegpt.barn_places (barn_id, kind, name) values ($1, 'arena', 'Big arena') returning id`, [w.barn])).id;
  const slot = (await one(`insert into horsegpt.booking_slots (barn_id, kind, place_id, host_user_id, starts_at, ends_at) values ($1, 'lesson', $2, $3, now() + interval '2 days', now() + interval '2 days 1 hour') returning id`, [w.barn, arena, w.S.id])).id;
  await as("authenticated", w.C.id);
  eq(await cnt(`select count(*) n from horsegpt.booking_slots`), 1, "client sees openings");
  const b = (await one(`select horsegpt.book_slot($1, $2) id`, [slot, w.rio])).id;
  const ev = await one(`select assignees, area_code from horsegpt.calendar_events where booking_id = $1`, [b]);
  eq([ev.assignees.length, ev.area_code], [2, "lessons"], "on both calendars");
  await mustFail(`insert into horsegpt.booking_slots (barn_id, kind, starts_at, ends_at) values ($1, 'lesson', now(), now() + interval '1 hour')`, [w.barn], /row-level security/);
  await as("authenticated", w.N.id);
  await mustFail(`select horsegpt.book_slot($1)`, [slot], /HG_CLOSED|HG_FULL/);
  await db.query(`insert into horsegpt.bookings (barn_id, kind, place_id, starts_at, ends_at) values ($1, 'arena', $2, now() + interval '5 days', now() + interval '5 days 2 hours')`, [w.barn, arena]);
  await mustFail(`insert into horsegpt.bookings (barn_id, kind, place_id, starts_at, ends_at) values ($1, 'arena', $2, now() + interval '5 days 1 hour', now() + interval '5 days 3 hours')`, [w.barn, arena], /HG_TAKEN/);
  await as("authenticated", w.C.id);
  await db.query(`select horsegpt.booking_cancel($1)`, [b]);
  ok((await one(`select is_open from horsegpt.booking_slots where id = $1`, [slot])).is_open, "slot reopened");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.bookings`), 0, "stranger bookings");
  await mustFail(`select horsegpt.book_slot($1)`, [slot], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.booking_cancel($1)`, [b], /HG_NOT_FOUND/);
});

await check("barn messages: group chat for the team, direct messages to clients; blocks refuse; strangers read nothing", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  await db.query(`select horsegpt.barn_message_send($1, 'Hay delivery at 3')`, [w.barn]);
  await db.query(`select horsegpt.barn_message_send($1, 'Rio ate well today', $2, $3)`, [w.barn, w.C.id, w.rio]);
  await mustFail(`insert into horsegpt.barn_messages (barn_id, body) values ($1, 'x')`, [w.barn], /permission denied/);
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.barn_messages`), 1, "team sees group only");
  await as("authenticated", w.C.id);
  eq((await rows(`select body from horsegpt.barn_messages`)).map((r) => r.body), ["Rio ate well today"], "client sees DM only");
  await mustFail(`select horsegpt.barn_message_send($1, 'hi all')`, [w.barn], /HG_NOT_ALLOWED/);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [w.S.id]);
  await as("authenticated", w.S.id);
  await mustFail(`select horsegpt.barn_message_send($1, 'hello?', $2)`, [w.barn, w.C.id], /HG_BLOCKED/);
  await mustFail(`select horsegpt.barn_message_send($1, 'hi', $2)`, [w.barn, w.X.id], /HG_NOT_ON_TEAM/);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.barn_messages`), 0, "stranger messages");
  await mustFail(`select horsegpt.barn_message_send($1, 'spam')`, [w.barn], /HG_NOT_ALLOWED/);
});

await check("hauling posts: members read open posts; blocked posters hidden; only the poster edits; admins remove", async () => {
  const w = await world();
  await as("authenticated", w.X.id);
  const h = (await one(`insert into horsegpt.haul_posts (kind, from_state, to_state, leave_on, spaces) values ('have_room', 'TX', 'OK', current_date + 3, 2) returning id`)).id;
  await as("authenticated", w.S.id);
  eq(await cnt(`select count(*) n from horsegpt.haul_posts`), 1, "member reads");
  eq((await db.query(`update horsegpt.haul_posts set spaces = 9`)).rowCount, 0, "non-poster edits");
  await mustFail(`insert into horsegpt.haul_posts (created_by, kind, from_state, to_state, leave_on) values ($1, 'need_ride', 'TX', 'OK', current_date)`, [w.X.id], /row-level security/);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [w.X.id]);
  eq(await cnt(`select count(*) n from horsegpt.haul_posts`), 0, "blocked poster still shown");
  await as("authenticated", w.AD.id);
  eq((await db.query(`delete from horsegpt.haul_posts where id = $1`, [h])).rowCount, 1, "admin removes");
});

await check("outbreak alerts and notification settings: admins add alerts, members read nearby; settings are own, texts stay off", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  await mustFail(`insert into horsegpt.outbreak_alerts (disease, state, reported_on, title, source_name, source_url) values ('Strangles', 'TX', current_date, 'x', 'x', 'https://example.test/a')`, [], /row-level security/);
  await as("authenticated", w.AD.id);
  await db.query(`insert into horsegpt.outbreak_alerts (disease, state, county, reported_on, title, source_name, source_url) values ('Strangles', 'TX', 'Parker', current_date - 2, 'Strangles in Parker County', 'EDCC', 'https://example.test/edcc/1')`);
  await as("authenticated", w.S.id);
  eq((await rows(`select disease from horsegpt.outbreak_alerts_near('tx')`)).map((r) => r.disease), ["Strangles"], "nearby");
  eq(await cnt(`select count(*) n from horsegpt.outbreak_alerts_near('OK')`), 0, "other state");
  await db.query(`insert into horsegpt.care_notification_prefs (kind, app, email, default_before_minutes) values ('care_due', true, true, '{1440,10080}')`);
  await mustFail(`insert into horsegpt.care_notification_prefs (kind, text_msg) values ('safety', true)`, [], /check constraint/);
  await mustFail(`insert into horsegpt.care_notification_prefs (user_id, kind) values ($1, 'news')`, [w.O.id], /row-level security/);
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.care_notification_prefs`), 0, "others' settings");
});

await check("reminders: the job queues and marks due, skips people who lost access, cancels done dates; app list and dismiss; email batch is server-only", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const soon = (await one(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at) values ($1, 'health', 'Vet visit', now() + interval '30 minutes') returning id`, [w.barn])).id;
  const later = (await one(`insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at) values ($1, 'barn', 'Fence check', now() + interval '10 hours') returning id`, [w.barn])).id;
  await db.query(`select horsegpt.calendar_set_reminders($1, '{60}')`, [soon]);
  await db.query(`select horsegpt.calendar_set_reminders($1, '{60}', 'email')`, [later]);
  await mustFail(`select horsegpt.calendar_set_reminders($1, '{60}', 'text')`, [later], /HG_CHANNEL/);
  await as("authenticated", w.S.id);
  await db.query(`select horsegpt.calendar_set_reminders($1, '{60}')`, [soon]);
  await as("authenticated", w.N.id);
  await mustFail(`insert into horsegpt.event_reminders (event_id, minutes_before) values ($1, 60)`, [soon], /row-level security/);
  await as("authenticated", w.O.id);
  const s = await one(`select id from horsegpt.barn_members where user_id = $1`, [w.S.id]);
  await db.query(`select horsegpt.barn_member_update($1, p_can_see_health => false)`, [s.id]);
  await as("authenticated", w.S.id);
  await mustFail(`select horsegpt.care_tick()`, [], /permission denied/);
  await asOwner();
  const t = await one(`select horsegpt.care_tick() j`);
  eq([t.j.queued, t.j.due], [2, 1], "queued and due");
  eq(await cnt(`select count(*) n from horsegpt.care_notifications where user_id = $1`, [w.S.id]), 0, "lost access but queued");
  await as("authenticated", w.O.id);
  const mine = await rows(`select id, title from horsegpt.my_reminders()`);
  eq(mine.map((r) => r.title), ["Vet visit"], "app reminders");
  await db.query(`select horsegpt.reminder_dismiss($1)`, [mine[0].id]);
  eq(await cnt(`select count(*) n from horsegpt.my_reminders()`), 0, "dismissed");
  await db.query(`select horsegpt.calendar_complete($1)`, [later]);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.care_notifications`), 0, "stranger notifications");
  eq(await cnt(`select count(*) n from horsegpt.event_reminders`), 0, "stranger reminders");
  await mustFail(`select * from horsegpt.reminders_email_batch()`, [], /permission denied/);
  await asOwner();
  eq((await one(`select status from horsegpt.care_notifications where event_id = $1`, [later])).status, "cancelled", "done date cancelled");
  await as("service_role", null);
  await db.query(`update horsegpt.care_notifications set status = 'due', channel = 'email' where event_id = $1`, [soon]);
  const batch = await rows(`select id, email from horsegpt.reminders_email_batch()`);
  eq(batch.map((b) => b.email), [w.O.email], "email batch");
  eq((await one(`select horsegpt.reminders_mark_sent($1::uuid[]) n`, [batch.map((b) => b.id)])).n, 1, "marked sent");
});

await check("calendar subscription link: token shown once, works for the server only, follows access, can be turned off", async () => {
  const w = await world();
  await as("authenticated", w.N.id);
  await db.query(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at) values ($1, 'feed', 'Hay day', now() + interval '1 day')`, [w.dash]);
  await as("authenticated", w.O.id);
  await db.query(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at) values ($1, 'health', 'Vet', now() + interval '2 days')`, [w.dash]);
  await as("authenticated", w.N.id);
  const token = (await one(`select horsegpt.calendar_feed_create('Google') t`)).t;
  await mustFail(`select * from horsegpt.calendar_feed_events($1)`, [token], /permission denied/);
  await mustFail(`select horsegpt.calendar_feed_create('x', $1)`, [randomUUID()], /HG_NOT_ALLOWED/);
  const f = await one(`select id, token_hash from horsegpt.calendar_feeds`);
  ok(f.token_hash !== token && /^[0-9a-f]{64}$/.test(f.token_hash), "token stored in clear");
  await as("service_role", null);
  eq((await rows(`select title from horsegpt.calendar_feed_events($1)`, [token])).map((r) => r.title), ["Dash: Hay day"], "feed follows access");
  eq(await cnt(`select count(*) n from horsegpt.calendar_feed_events('wrong')`), 0, "bad token");
  await as("authenticated", w.N.id);
  await db.query(`select horsegpt.calendar_feed_revoke($1)`, [f.id]);
  await as("service_role", null);
  eq(await cnt(`select count(*) n from horsegpt.calendar_feed_events($1)`, [token]), 0, "revoked token");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.calendar_feeds`), 0, "stranger feeds");
});

await check("helper questions: one at a time, at most 3 new a day on Today, skipped not repeated in a session, answered saved; private", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await db.query(`insert into horsegpt.care_helper_asks (area_code, animal_id, question_key, question_text, priority) values
    ('vaccines', $1, 'vaccines.q01', 'When was Dash''s last West Nile shot?', 90),
    ('farrier', $1, 'farrier.q01', 'How many weeks between Dash''s resets?', 80),
    ('feed', $1, 'feed.q01', 'What does Dash get in the morning?', 70),
    ('dental', $1, 'dental.q01', 'When were Dash''s teeth last floated?', 60)`, [w.dash]);
  let q = await one(`select * from horsegpt.helper_next_question(p_session => 's1')`);
  eq(q.question_key, "vaccines.q01", "most urgent first");
  eq((await one(`select * from horsegpt.helper_next_question(p_session => 's1')`)).id, q.id, "same question until answered or skipped");
  await db.query(`select horsegpt.helper_skip($1, 's1')`, [q.id]);
  const q2 = await one(`select * from horsegpt.helper_next_question(p_session => 's1')`);
  eq(q2.question_key, "farrier.q01", "skipped not repeated");
  const rec = await one(`select horsegpt.care_record_add(p_animal => $1, p_area => 'farrier', p_kind => 'farrier') j`, [w.dash]);
  await db.query(`select horsegpt.helper_answer($1, '{"weeks":6}', $2)`, [q2.id, rec.j.record_id]);
  const q3 = await one(`select * from horsegpt.helper_next_question(p_session => 's1')`);
  eq(q3.question_key, "feed.q01", "third");
  await db.query(`select horsegpt.helper_skip($1, 's1')`, [q3.id]);
  eq(await cnt(`select count(*) n from horsegpt.helper_next_question(p_session => 's1')`), 0, "daily cap on Today");
  eq((await one(`select * from horsegpt.helper_next_question('dental', 's1')`)).question_key, "dental.q01", "area screen not capped");
  eq((await one(`select * from horsegpt.helper_next_question('vaccines', 's2')`)).question_key, "vaccines.q01", "comes back next session");
  const ctx = await one(`select horsegpt.area_helper_context('farrier', $1, 's1') j`, [w.dash]);
  eq(ctx.j.answered_keys, ["farrier.q01"], "answered keys");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.care_helper_asks`), 0, "stranger sees questions");
  await mustFail(`select horsegpt.helper_answer($1, '{}')`, [q.id], /HG_NOT_FOUND/);
  await mustFail(`insert into horsegpt.care_helper_asks (area_code, animal_id, question_key, question_text) values ('health', $1, 'health.q01', 'Who is the vet?')`, [w.dash], /row-level security/);
});

await check("area_helper_context: area, helper, questions, horse, records, upcoming; refuses areas and horses you cannot see", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.care_record_add(p_animal => $1, p_area => 'health', p_kind => 'vet_visit', p_details => '{"findings":"sound"}', p_next_due_on => current_date + 14)`, [w.dash]);
  await db.query(`select horsegpt.medication_plan_create(p_animal => $1, p_drug => 'Adequan', p_starts_at => now() + interval '1 day', p_doses => 7, p_every_hours => 96)`, [w.dash]);
  const c = (await one(`select horsegpt.area_helper_context('health', $1) j`, [w.dash])).j;
  eq([c.area.code, c.helper.name, c.helper.prompt_key, c.horse.call_name], ["health", "Health helper", "helper.health", "Dash"], "basics");
  eq(c.questions.length, 8, "health questions");
  eq(c.recent_records.length, 1, "records");
  ok(c.upcoming.length >= 2, "upcoming");
  eq(c.extra.active_medications[0].drug, "Adequan", "medications");
  const m = (await one(`select horsegpt.area_helper_context('money') j`)).j;
  eq(m.helper.name, "Money helper", "money helper");
  await mustFail(`select horsegpt.area_helper_context('nope')`, [], /HG_BAD_AREA/);
  await as("authenticated", w.N.id);
  await mustFail(`select horsegpt.area_helper_context('health', $1)`, [w.dash], /HG_NO_ACCESS/);
  eq((await one(`select horsegpt.area_helper_context('feed', $1) j`, [w.dash])).j.area.code, "feed", "feed allowed");
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.area_helper_context('feed', $1)`, [w.dash], /HG_NO_ACCESS/);
});

await check("rider safety: watchers see the check-in and location; overdue and phone alerts tell them; nobody else sees; lockbox closed", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  await mustFail(`select horsegpt.safety_start(now() + interval '1 hour', $1)`, [[w.S.id]], /HG_WATCHERS/);
  const id = (await one(`select horsegpt.safety_start(now() + interval '1 hour', $1, $2) id`, [[w.O.id], w.dash])).id;
  await db.query(`select horsegpt.safety_ping($1, 32.75, -97.79)`, [id]);
  await mustFail(`select * from horsegpt_lockbox.safety_checkins`, [], /permission denied/);
  await as("authenticated", w.O.id);
  const seen = await one(`select rider_name, animal_name, last_lat, status from horsegpt.safety_watching()`);
  eq([seen.animal_name, seen.last_lat, seen.status], ["Dash", 32.75, "active"], "watcher view");
  await mustFail(`select horsegpt.safety_ping($1, 0, 0)`, [id], /HG_NOT_FOUND/);
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.safety_watching()`), 0, "stranger watching");
  await asOwner();
  await db.query(`update horsegpt_lockbox.safety_checkins set expected_back_at = now() - interval '1 minute' where id = $1`, [id]);
  eq((await one(`select horsegpt.care_tick() j`)).j.safety_alerts, 2, "overdue alerts (app + email)");
  await as("authenticated", w.O.id);
  eq((await rows(`select kind from horsegpt.my_reminders()`)).map((r) => r.kind), ["safety"], "owner told");
  await mustFail(`select horsegpt.safety_done($1)`, [id], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.safety_alert_now($1)`, [id], /HG_NOT_FOUND/);
  await as("authenticated", w.S.id);
  ok((await one(`select horsegpt.safety_alert_now($1, 32.7, -97.8) n`, [id])).n >= 1, "phone alert");
  await db.query(`select horsegpt.safety_done($1)`, [id]);
  await as("authenticated", w.O.id);
  eq((await one(`select status, last_lat from horsegpt.safety_watching()`)).last_lat, null, "location hidden after done");
});

await check("care files bucket: horse paths follow care access by area, barn paths the team, user paths the owner", async () => {
  const w = await world();
  const ins = (name) => db.query(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [name]);
  await as("authenticated", w.S.id);
  await ins(`horse/${w.dash}/health/xray-1.jpg`);
  await ins(`barn/${w.barn}/tack/saddle.jpg`);
  await as("authenticated", w.N.id);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [`horse/${w.dash}/health/x.jpg`], /row-level security/);
  await ins(`horse/${w.dash}/feed/label.jpg`);
  eq(await cnt(`select count(*) n from storage.objects where bucket_id = 'care-files'`), 2, "no-health staff sees x-ray");
  await as("authenticated", w.V.id);
  eq(await cnt(`select count(*) n from storage.objects where bucket_id = 'care-files'`), 2, "vet sees Dash files only");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from storage.objects where bucket_id = 'care-files'`), 0, "stranger sees files");
  await mustFail(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [`user/${w.O.id}/a.pdf`], /row-level security/);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [`horse/not-a-uuid/health/a.pdf`], /row-level security/);
  await ins(`user/${w.X.id}/coggins.pdf`);
  await asOwner();
  ok(!(await one(`select public from storage.buckets where id = 'care-files'`)).public, "bucket is public");
});

await check("reports: care report, breeding report, client owner view and pros list give only what the person may see", async () => {
  const w = await world();
  await as("authenticated", w.C.id);
  await db.query(`update horsegpt.animals set sex = 'mare' where id = $1`, [w.rio]);
  await db.query(`select horsegpt.care_record_add(p_animal => $1, p_area => 'breeding', p_kind => 'breeding', p_occurred_on => '2026-04-10',
     p_details => '{"stallion_name":"SAMPLE RUSTY DRIFTER","method":"frozen","station":"Sample Station"}')`, [w.rio]);
  await as("authenticated", w.S.id);
  await db.query(`insert into horsegpt.care_records (animal_id, area_code, kind, title) values ($1, 'clients', 'owner_update', 'Friday photo')`, [w.rio]);
  const br = await rows(`select stallion_name, method from horsegpt.breeding_report($1, 2026)`, [w.rio]);
  eq(br.map((r) => [r.stallion_name, r.method]), [["SAMPLE RUSTY DRIFTER", "frozen"]], "breeding report");
  eq((await rows(`select area_name from horsegpt.care_report($1) order by area_name`, [w.rio])).map((r) => r.area_name),
    ["Boarders and clients", "Breeding and foaling"], "care report");
  await as("authenticated", w.C.id);
  const ch = await one(`select name, barn_name, jsonb_array_length(recent) n from horsegpt.my_client_horses()`);
  eq([ch.name, ch.barn_name, ch.n], ["Rio", "Cedar Draw", 2], "client view");
  await as("authenticated", w.X.id);
  eq(await cnt(`select count(*) n from horsegpt.care_report($1)`, [w.rio]), 0, "stranger report");
  eq(await cnt(`select count(*) n from horsegpt.breeding_report($1)`, [w.rio]), 0, "stranger breeding report");
});

await check("sales leads: owner and managers only; staff and strangers see nothing", async () => {
  const w = await world();
  await as("authenticated", w.M.id);
  await db.query(`insert into horsegpt.sales_leads (barn_id, animal_id, buyer_name, buyer_phone, status) values ($1, $2, 'Pat Buyer', '555-777-8888', 'visit')`, [w.barn, w.dash]);
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.sales_leads`), 1, "owner sees lead");
  for (const who of [w.S, w.C, w.X]) {
    await as("authenticated", who.id);
    eq(await cnt(`select count(*) n from horsegpt.sales_leads`), 0, "lead leak");
    await mustFail(`insert into horsegpt.sales_leads (barn_id, buyer_name) values ($1, 'x')`, [w.barn], /row-level security/);
  }
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

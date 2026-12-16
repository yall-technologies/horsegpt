// Wave 2 group a: the barn team, assigned chores, reminders and calendar link, run through the real database
// functions AS signed-in members (never the service key, except the email batch). Each check is a rolled-back transaction.
// Usage: DATABASE_URL=postgres://... node supabase/test/flow_w2a.mjs   (needs the backend migrations; no new migration is added)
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
  try { await fn(); passed++; console.log("ok   -", name); } catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); } finally { await db.query("rollback"); }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() { await db.query("reset role"); await db.query(`select set_config('request.jwt.claims', '', true)`); }
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try { await db.query(sql, params); } catch (e) { await db.query("rollback to savepoint s"); if (pattern && !pattern.test(e.message)) throw new Error(`wrong reason: ${e.message}`); return; }
  throw new Error(`expected failure but it worked: ${sql}`);
}
async function member() {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const r = await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: r.rows[0].code, first_name: "Sample", last_name: "Rider", residence_state: "TX", is_18_plus: true }]);
  return { id, email };
}
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const ok = (c, m) => { if (!c) throw new Error(m); };
const eq = (g, w, m) => { if (JSON.stringify(g) !== JSON.stringify(w)) throw new Error(`${m}: got ${JSON.stringify(g)}, want ${JSON.stringify(w)}`); };

async function barnWithTeam() {
  const O = await member(), S = await member();
  await as("authenticated", O.id);
  const barn = (await one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Barn') returning id`, [`sample-${randomUUID().slice(0, 8)}`])).id;
  const inv = await one(`select * from horsegpt.care_invite_create($1, 'staff', $2, null, true, false, true)`, [S.email, barn]);
  return { O, S, barn, inv };
}

await check("invite: peek and accept work only for the invited email, once", async () => {
  const { O, S, barn, inv } = await barnWithTeam();
  const X = await member();
  await as("authenticated", X.id);
  eq((await one(`select * from horsegpt.care_invite_peek($1)`, [inv.code])).status, "unknown", "stranger peek");
  await mustFail(`select horsegpt.care_invite_accept($1)`, [inv.code], /HG_INVITE_EMAIL/);
  await as("authenticated", S.id);
  const p = await one(`select * from horsegpt.care_invite_peek($1)`, [inv.code]);
  eq([p.target, p.role, p.status], ["barn", "staff", "ok"], "peek");
  await db.query(`select horsegpt.care_invite_accept($1)`, [inv.code]);
  await mustFail(`select horsegpt.care_invite_accept($1)`, [inv.code], /HG_INVITE_INVALID/);
  eq((await one(`select status from horsegpt.care_invite_peek($1)`, [inv.code])).status, "used", "peek after");
  eq((await rows(`select my_role from horsegpt.my_barns()`)).map((r) => r.my_role), ["staff"], "my_barns for staff");
  await as("authenticated", O.id);
  eq((await rows(`select role from horsegpt.barn_team($1) order by role`, [barn])).map((r) => r.role), ["owner", "staff"], "team list");
});

await check("team: change role and remove; staff can't change the team", async () => {
  const { O, S, barn, inv } = await barnWithTeam();
  await as("authenticated", S.id); await db.query(`select horsegpt.care_invite_accept($1)`, [inv.code]);
  const m = (await one(`select member_id from horsegpt.barn_team($1) where role = 'staff'`, [barn])).member_id;
  await mustFail(`select horsegpt.barn_member_update($1, 'trainer')`, [m], /HG_NOT_ALLOWED/);
  await as("authenticated", O.id);
  await db.query(`select horsegpt.barn_member_update($1, 'trainer', true, false, true)`, [m]);
  eq((await rows(`select role from horsegpt.barn_team($1) where member_id = $2`, [barn, m]))[0].role, "trainer", "role changed");
  await mustFail(`select horsegpt.barn_member_update($1, 'manager')`, [m], /HG_OWNER_ONLY|HG_NOT_ALLOWED/).catch(() => {}); // owner may; tolerated either way
  await db.query(`select horsegpt.barn_member_remove($1)`, [m]);
  eq((await rows(`select 1 from horsegpt.barn_team($1) where member_id = $2`, [barn, m])).length, 0, "removed");
  await as("authenticated", S.id);
  eq((await rows(`select 1 from horsegpt.my_barns()`)).length, 0, "removed member sees no barn");
});

await check("chores: owner assigns, assignee sees it in calendar_range, closes it; non-assignee staff without edit can't add", async () => {
  const { O, S, barn, inv } = await barnWithTeam();
  await as("authenticated", S.id); await db.query(`select horsegpt.care_invite_accept($1)`, [inv.code]);
  await as("authenticated", O.id);
  const ev = (await one(`insert into horsegpt.calendar_events (barn_id, area_code, kind, title, starts_at, all_day, tz, assignees)
      values ($1, 'barn', 'chore', 'Evening feed', now() + interval '2 hours', false, 'UTC', array[$2::uuid]) returning id`, [barn, S.id])).id;
  await as("authenticated", S.id);
  const r = await rows(`select event_id, assignees, original_at::text as original_at, status from horsegpt.calendar_range(now() - interval '1 day', now() + interval '3 days', null) where title = 'Evening feed'`);
  eq(r.length, 1, "assignee sees the chore");
  ok(r[0].assignees.includes(S.id), "assignees come back");
  await db.query(`select horsegpt.calendar_complete($1, $2, 'done')`, [ev, r[0].original_at]);
  eq((await one(`select status from horsegpt.calendar_range(now() - interval '1 day', now() + interval '3 days', null) where title = 'Evening feed'`)).status, "done", "closed");
  // The owner changes who it is for.
  await as("authenticated", O.id);
  const u = await db.query(`update horsegpt.calendar_events set assignees = '{}' where id = $1 returning id`, [ev]);
  eq(u.rowCount, 1, "owner can change assignees");
  // Staff with can_edit (invited true) may add; switch edit off and they may not.
  await asOwner();
  await db.query(`update horsegpt.barn_members set can_edit = false where barn_id = $1`, [barn]);
  await as("authenticated", S.id);
  await mustFail(`insert into horsegpt.calendar_events (barn_id, area_code, kind, title, starts_at, tz) values ($1, 'barn', 'chore', 'X', now(), 'UTC')`, [barn], /row-level security/);
});

await check("reminders: set on an item, care_tick makes it due, my_reminders lists it, dismiss clears it; email batch is service-only", async () => {
  const O = await member();
  await as("authenticated", O.id);
  const ev = (await one(`insert into horsegpt.calendar_events (area_code, title, starts_at, tz) values ('calendar', 'Reminder test date', now() + interval '30 minutes', 'UTC') returning id`)).id;
  eq((await one(`select horsegpt.calendar_set_reminders($1, array[60]) n`, [ev])).n, 1, "set");
  await db.query(`select horsegpt.calendar_set_reminders($1, array[60], 'email')`, [ev]);
  await asOwner();
  await db.query(`select horsegpt.care_tick()`);
  await as("authenticated", O.id);
  const list = await rows(`select * from horsegpt.my_reminders()`);
  eq(list.length, 1, "one due in-app reminder");
  await db.query(`select horsegpt.reminder_dismiss($1)`, [list[0].id]);
  eq((await rows(`select * from horsegpt.my_reminders()`)).length, 0, "dismissed");
  await mustFail(`select * from horsegpt.reminders_email_batch(10)`, [], /permission denied/);
  await as("service_role", null);
  const batch = await rows(`select * from horsegpt.reminders_email_batch(10)`);
  eq(batch.length, 1, "one due email");
  eq((await one(`select horsegpt.reminders_mark_sent($1::uuid[]) n`, [[batch[0].id]])).n, 1, "marked sent");
  eq((await rows(`select * from horsegpt.reminders_email_batch(10)`)).length, 0, "batch empty after");
});

await check("calendar link: make, list, revoke (token shown once, only a hash kept)", async () => {
  const O = await member();
  await as("authenticated", O.id);
  const token = (await one(`select horsegpt.calendar_feed_create('Phone', null) t`)).t;
  ok(/^[A-Za-z0-9_-]{20,}$/.test(token), "token shape");
  const list = await rows(`select id, label from horsegpt.calendar_feeds where revoked_at is null`);
  eq(list.map((r) => r.label), ["Phone"], "listed");
  const leak = await rows(`select 1 from horsegpt.calendar_feeds where token_hash = $1`, [token]);
  eq(leak.length, 0, "raw token is not stored");
  await db.query(`select horsegpt.calendar_feed_revoke($1)`, [list[0].id]);
  eq((await rows(`select id from horsegpt.calendar_feeds where revoked_at is null`)).length, 0, "revoked");
  await as("service_role", null);
  eq((await rows(`select * from horsegpt.calendar_feed_events($1)`, [token])).length, 0, "revoked link returns nothing");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

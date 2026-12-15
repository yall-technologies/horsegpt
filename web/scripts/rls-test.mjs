// Row-level security and sign-up gate tests, run AS the signed-in role
// ("authenticated" with a JWT subject), never as the service key.
// Usage: DATABASE_URL=postgres://... [APPLY_MIGRATIONS=1] node scripts/rls-test.mjs
import pg from "pg";
import { readFileSync, readdirSync } from "node:fs";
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
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member() {
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email), email);
}

if (process.env.APPLY_MIGRATIONS === "1") {
  await db.query(readFileSync(new URL("../supabase/test/auth_stub.sql", import.meta.url), "utf8"));
  const dir = new URL("../supabase/migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.query(readFileSync(new URL(f, dir), "utf8"));
    console.log("applied", f);
  }
}

await check("sign-up without an invite code is refused", async () => {
  await asOwner();
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'x@example.test', '{}')`, [randomUUID()], /HG_INVITE_REQUIRED/);
});
await check("sign-up with a made-up code is refused", async () => {
  await asOwner();
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'x@example.test', $2)`,
    [randomUUID(), { invite_code: "notARealCode123", first_name: "A", last_name: "B", is_18_plus: true }], /HG_INVITE_INVALID/);
});
await check("sign-up with someone else's invite (different email) is refused", async () => {
  await asOwner();
  const code = await makeInvite("invited@example.test");
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'other@example.test', $2)`,
    [randomUUID(), { invite_code: code, first_name: "A", last_name: "B", is_18_plus: true }], /HG_INVITE_EMAIL/);
});
await check("sign-up under 18 is refused", async () => {
  await asOwner();
  const code = await makeInvite("kid@example.test");
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'kid@example.test', $2)`,
    [randomUUID(), { invite_code: code, first_name: "A", last_name: "B", is_18_plus: false }], /HG_UNDER_18/);
});
await check("an invite works once: account made, link marked used, second use refused", async () => {
  await asOwner();
  const code = await makeInvite("Once@Example.test");
  const id = await signUp(code, "once@example.test");
  const a = await db.query(`select first_name from horsegpt.accounts where user_id = $1`, [id]);
  if (a.rowCount !== 1) throw new Error("no account row");
  const s = await db.query(`select horsegpt.invite_status($1) s`, [code]);
  if (s.rows[0].s !== "used") throw new Error(`status ${s.rows[0].s}`);
  await mustFail(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'once@example.test', $2)`,
    [randomUUID(), { invite_code: code, first_name: "A", last_name: "B", is_18_plus: true }], /HG_INVITE_INVALID/);
});
await check("signed-out visitors can only ask invite_status, and read no tables", async () => {
  await asOwner();
  const code = await makeInvite("anon@example.test");
  await as("anon", null);
  const s = await db.query(`select horsegpt.invite_status($1) s`, [code]);
  if (s.rows[0].s !== "ok") throw new Error("anon could not check a code");
  for (const t of ["accounts", "profiles", "animals", "invite_links", "admins"]) {
    await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  }
  await mustFail(`select 1 from horsegpt_lockbox.messages limit 1`, [], /permission denied/);
  await mustFail(`select * from horsegpt.create_invite('a@example.test')`, [], /permission denied/);
  const o = await db.query(`select horsegpt.invite_open($1) s`, [code]);
  if (o.rows[0].s !== "ok") throw new Error("anon could not open a code");
});
await check("members see members' pages, not private ones; cannot edit others'", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','a-farm','A Farm')`);
  await db.query(`insert into horsegpt.profiles (kind, slug, name, visibility) values ('business','a-secret','A Secret','private')`);
  await as("authenticated", b);
  const seen = await db.query(`select slug from horsegpt.profiles order by slug`);
  const slugs = seen.rows.map((r) => r.slug).join(",");
  if (slugs !== "a-farm") throw new Error(`B saw: ${slugs}`);
  const upd = await db.query(`update horsegpt.profiles set name = 'Hacked' where slug = 'a-farm'`);
  if (upd.rowCount !== 0) throw new Error("B edited A's page");
  const del = await db.query(`delete from horsegpt.profiles where slug = 'a-farm'`);
  if (del.rowCount !== 0) throw new Error("B deleted A's page");
  await mustFail(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('farm','b-fake','Fake',$1)`, [a], /row-level security/);
});
await check("a horse can only be put inside your own farm", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','a-farm2','A Farm') returning id`);
  await db.query(`insert into horsegpt.animals (name, farm_id) values ('Dash', $1)`, [f.rows[0].id]);
  await as("authenticated", b);
  await mustFail(`insert into horsegpt.animals (name, farm_id) values ('Sneaky', $1)`, [f.rows[0].id], /row-level security/);
  const seen = await db.query(`select name from horsegpt.animals`);
  if (seen.rowCount !== 1) throw new Error("B should see A's members horse");
});
await check("youth riders are stored as initials only", async () => {
  await asOwner();
  const a = await member();
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider','kid-rider','Jane Doe', true)`, [], /profiles_minor_initials/);
  await db.query(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider','kid-rider','J. D.', true)`);
});
await check("chats sit in the lockbox: each member sees only their own", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  const c = await db.query(`select horsegpt.chat_new('Mare question') id`);
  await db.query(`select horsegpt.chat_add_message($1,'user','Who sired my mare?')`, [c.rows[0].id]);
  await as("authenticated", b);
  const list = await db.query(`select * from horsegpt.chat_list()`);
  if (list.rowCount !== 0) throw new Error("B saw A's chat list");
  const msgs = await db.query(`select * from horsegpt.chat_messages($1)`, [c.rows[0].id]);
  if (msgs.rowCount !== 0) throw new Error("B read A's chat");
  await mustFail(`select horsegpt.chat_add_message($1,'user','injected')`, [c.rows[0].id], /Chat not found/);
  await mustFail(`select * from horsegpt_lockbox.conversations`, [], /permission denied/);
  await as("authenticated", a);
  const mine = await db.query(`select * from horsegpt.chat_messages($1)`, [c.rows[0].id]);
  if (mine.rowCount !== 1) throw new Error("A could not read own chat");
});
await check("members invite by email; only admins see every invite; emails stay in the lockbox", async () => {
  await asOwner();
  const a = await member();
  const admin = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [admin]);
  await as("authenticated", a);
  await mustFail(`select * from horsegpt.invite_list()`, [], /Only an admin/);
  await mustFail(`select * from horsegpt.create_invite('not-an-email')`, [], /HG_BAD_EMAIL/);
  const mine = await db.query(`select * from horsegpt.create_invite('Friend@Example.test', 'barn friend', 'text')`);
  if (!/^[A-Za-z0-9_-]{16}$/.test(mine.rows[0].code)) throw new Error("bad code");
  const seen = await db.query(`select count(*)::int n from horsegpt.invite_links`);
  if (seen.rows[0].n !== 0) throw new Error("non-admin can read the invite table directly");
  const own = await db.query(`select email, channel, status from horsegpt.my_invites()`);
  if (own.rowCount !== 1 || own.rows[0].email !== "friend@example.test" || own.rows[0].channel !== "text") throw new Error("my_invites wrong");
  await as("authenticated", admin);
  const inv = await db.query(`select * from horsegpt.create_invite('New@Example.test', 'first riders')`);
  const list = await db.query(`select email, status, inviter_name from horsegpt.invite_list('new@ex') where code = $1`, [inv.rows[0].code]);
  if (list.rows[0].email !== "new@example.test" || list.rows[0].status !== "ok") throw new Error("list wrong");
  const all = await db.query(`select count(*)::int n from horsegpt.invite_list(null)`);
  if (all.rows[0].n < 2) throw new Error("admin does not see every invite");
  const other = await db.query(`select count(*)::int n from horsegpt.my_invites()`);
  if (other.rows[0].n !== 1) throw new Error("my_invites shows other people's invites");
  await mustFail(`select * from horsegpt_lockbox.invite_contacts`, [], /permission denied/);
  await asOwner();
  const id = await signUp(inv.rows[0].code, "new@example.test");
  const acc = await db.query(`select invited_by, member_no from horsegpt.accounts where user_id = $1`, [id]);
  if (acc.rows[0].invited_by !== admin) throw new Error("invited_by not recorded");
  if (!acc.rows[0].member_no) throw new Error("no permanent member number");
});
await check("invite tracking: opened, sent, joined counts and channel", async () => {
  await asOwner();
  const a = await member();
  await as("authenticated", a);
  const inv = await db.query(`select * from horsegpt.create_invite('track@example.test')`);
  await db.query(`select horsegpt.mark_invite_sent($1, 'email')`, [inv.rows[0].id]);
  await as("anon", null);
  const st = await db.query(`select horsegpt.invite_open($1) s`, [inv.rows[0].code]);
  if (st.rows[0].s !== "ok") throw new Error("open failed");
  await asOwner();
  await signUp(inv.rows[0].code, "track@example.test");
  await as("authenticated", a);
  const c = await db.query(`select * from horsegpt.my_invite_counts()`);
  const r = c.rows[0];
  if (r.made !== 1 || r.sent !== 1 || r.opened !== 1 || r.joined !== 1) throw new Error(JSON.stringify(r));
  const m = await db.query(`select channel, sent_at, opened_at, used_at from horsegpt.my_invites()`);
  if (m.rows[0].channel !== "email" || !m.rows[0].sent_at || !m.rows[0].opened_at || !m.rows[0].used_at) throw new Error("times missing");
});
await check("who-invited-whom: only an admin corrects it, it is logged, loops refused; chain goes to the top", async () => {
  await asOwner();
  const top = await member();
  const admin = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [admin]);
  await as("authenticated", top);
  const i1 = await db.query(`select * from horsegpt.create_invite('mid@example.test')`);
  await asOwner();
  const mid = await signUp(i1.rows[0].code, "mid@example.test");
  await as("authenticated", mid);
  const i2 = await db.query(`select * from horsegpt.create_invite('low@example.test')`);
  await asOwner();
  const low = await signUp(i2.rows[0].code, "low@example.test");
  await as("authenticated", low);
  const chain = await db.query(`select depth, user_id from horsegpt.invite_chain()`);
  if (chain.rowCount !== 3 || chain.rows[2].user_id !== top) throw new Error("chain wrong: " + JSON.stringify(chain.rows));
  await mustFail(`select * from horsegpt.invite_chain($1)`, [top], /Not allowed/);
  await mustFail(`select horsegpt.admin_correct_inviter($1, $2, 'trying it')`, [low, top], /Only an admin/);
  await as("authenticated", admin);
  await mustFail(`select horsegpt.admin_correct_inviter($1, $2, 'make a loop')`, [top, low], /loop/);
  await db.query(`select horsegpt.admin_correct_inviter($1, $2, 'rider says top invited her')`, [low, top]);
  const log = await db.query(`select old_inviter, new_inviter, corrected_by from horsegpt.inviter_corrections where user_id = $1`, [low]);
  if (log.rowCount !== 1 || log.rows[0].old_inviter !== mid || log.rows[0].new_inviter !== top || log.rows[0].corrected_by !== admin) throw new Error("log wrong");
  await asOwner();
  await mustFail(`update horsegpt.accounts set invited_by = null where user_id = $1`, [low], /only be corrected by an admin/);
  await as("authenticated", top);
  const seenLog = await db.query(`select count(*)::int n from horsegpt.inviter_corrections`);
  if (seenLog.rows[0].n !== 0) throw new Error("non-admin can read the corrections log");
});
await check("members write photos only in their own folder", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  await as("authenticated", a);
  await db.query(`insert into storage.objects (bucket_id, name) values ('photos', $1)`, [`${a}/me.jpg`]);
  await mustFail(`insert into storage.objects (bucket_id, name) values ('photos', $1)`, [`${b}/fake.jpg`], /row-level security/);
  await as("authenticated", b);
  const seen = await db.query(`select count(*)::int n from storage.objects where bucket_id = 'photos'`);
  if (seen.rows[0].n !== 1) throw new Error("member cannot view another member's photo");
  const del = await db.query(`delete from storage.objects where name = $1`, [`${a}/me.jpg`]);
  if (del.rowCount !== 0) throw new Error("B deleted A's photo");
});
await check("a member cannot make themselves admin or change their status or inviter", async () => {
  await asOwner();
  const a = await member();
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.admins (user_id) values ($1)`, [a], /permission denied/);
  await mustFail(`update horsegpt.accounts set invited_by = null where user_id = $1`, [a], /permission denied/);
  await mustFail(`update horsegpt.accounts set is_18_plus = true where user_id = $1`, [a], /permission denied/);
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

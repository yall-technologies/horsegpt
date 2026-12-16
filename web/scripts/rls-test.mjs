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
await check("riders under 18 can sign up with an invite (no age answer needed)", async () => {
  await asOwner();
  const id = await signUp(await makeInvite("kid@example.test"), "kid@example.test", { is_18_plus: undefined });
  const a = await db.query(`select is_18_plus from horsegpt.accounts where user_id = $1`, [id]);
  if (a.rowCount !== 1) throw new Error("no account row");
  const id2 = await signUp(await makeInvite("kid2@example.test"), "kid2@example.test", { is_18_plus: false });
  if ((await db.query(`select 1 from horsegpt.accounts where user_id = $1`, [id2])).rowCount !== 1) throw new Error("no account row (answered no)");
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
  const ok = await db.query(`select horsegpt.invite_email_ok($1, 'anon@example.test') ok`, [code]);
  if (ok.rows[0].ok !== true) throw new Error("email check failed for a live invite");
  await asOwner();
  await db.query(`update horsegpt.invite_links set revoked_at = now() where code = $1`, [code]);
  await as("anon", null);
  const off = await db.query(`select horsegpt.invite_email_ok($1, 'anon@example.test') ok`, [code]);
  if (off.rows[0].ok !== false) throw new Error("email check still answers for a turned-off invite");
  await mustFail(`select horsegpt.chat_quota()`, [], /permission denied/);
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
  await mustFail(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider','rider-a1b2c3','Jane Doe', true)`, [], /profiles_minor_initials/);
  await mustFail(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider','jane-doe','J. D.', true)`, [], /profiles_minor_slug/);
  await db.query(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider','jane-doe','Jane Doe', false)`);
  await mustFail(`update horsegpt.profiles set is_minor = true, name = 'J. D.' where slug = 'jane-doe'`, [], /profiles_minor_slug/);
  await db.query(`insert into horsegpt.profiles (kind, slug, name, is_minor) values ('rider','rider-a1b2c3','J. D.', true)`);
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
  await mustFail(`select horsegpt.chat_rename($1, 'taken over')`, [c.rows[0].id], /Chat not found/);
  await as("authenticated", a);
  const mine = await db.query(`select * from horsegpt.chat_messages($1)`, [c.rows[0].id]);
  if (mine.rowCount !== 1) throw new Error("A could not read own chat");
  await db.query(`select horsegpt.chat_rename($1, '  Mare pedigree  ')`, [c.rows[0].id]);
  const renamed = await db.query(`select title from horsegpt.chat_list() where id = $1`, [c.rows[0].id]);
  if (renamed.rows[0]?.title !== "Mare pedigree") throw new Error("rename did not save");
  await mustFail(`select horsegpt.chat_rename($1, '   ')`, [c.rows[0].id], /HG_BAD_TITLE/);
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

await check("chat limit: 10 questions a minute per member", async () => {
  await asOwner();
  const a = await member();
  // Free is 3 questions a day (20261217137000), so use a paid plan to reach the per-minute cap.
  // accounts.plan_code is a read-only copy now (20261217264000); give the plan the one supported way.
  await db.query(`insert into horsegpt.plan_grants (user_id, plan_slug, reason) values ($1, 'max', 'rls-test: chat minute cap')
    on conflict (user_id) do update set plan_slug = 'max'`, [a]);
  await as("authenticated", a);
  const c = await db.query(`select horsegpt.chat_new('Limit') id`);
  for (let i = 0; i < 10; i++) await db.query(`select horsegpt.chat_add_message($1,'user','q')`, [c.rows[0].id]);
  const q = await db.query(`select horsegpt.chat_quota() q`);
  if (q.rows[0].q !== "minute") throw new Error(`quota said ${q.rows[0].q}`);
  await mustFail(`select horsegpt.chat_add_message($1,'user','one too many')`, [c.rows[0].id], /HG_CHAT_LIMIT/);
  await db.query(`select horsegpt.chat_add_message($1,'assistant','answers still save')`, [c.rows[0].id]);
});
await check("photos must sit in the owner's own folder; status is locked; members can't probe emails", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const bEmail = (await db.query(`select email from auth.users where id = $1`, [b])).rows[0].email;
  await as("authenticated", a);
  await mustFail(`update horsegpt.accounts set photo_path = $2 where user_id = $1`, [a, `${b}/x.jpg`], /accounts_photo_own_folder/);
  await db.query(`update horsegpt.accounts set photo_path = $2 where user_id = $1`, [a, `${a}/x.jpg`]);
  await mustFail(`insert into horsegpt.profiles (kind, slug, name, photo_path) values ('farm','a-farm','A Farm', $1)`, [`${b}/x.jpg`], /profiles_photo_own_folder/);
  await mustFail(`update horsegpt.accounts set status = 'active' where user_id = $1`, [a], /permission denied|cannot be changed/);
  await db.query(`select * from horsegpt.create_invite($1)`, [bEmail]);
});

// ---------------------------------------------------------------------------
// Day one tracks: safety, support replies, answer test, knowledge search
// ---------------------------------------------------------------------------
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}

await check("signed-out visitors get nothing from the day one tables and functions", async () => {
  await as("anon", null);
  for (const t of ["blocks", "reports", "report_actions", "support_replies", "answer_test_questions", "answer_test_runs",
    "answer_test_results", "knowledge_sources", "knowledge_chunks"]) {
    await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  }
  await mustFail(`select * from horsegpt.knowledge_search('barrel')`, [], /permission denied/);
  await mustFail(`select horsegpt.report_item('member', gen_random_uuid(), 'spam')`, [], /permission denied/);
  await mustFail(`select horsegpt.answer_test_start('x')`, [], /permission denied/);
  await mustFail(`select * from horsegpt.my_blocks()`, [], /permission denied/);
});

await check("blocking hides that member's pages and horses from the blocker only; unblock brings them back", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const c = await member();
  await as("authenticated", b);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','b-farm','B Farm') returning id`);
  await db.query(`insert into horsegpt.animals (name, farm_id) values ('B Horse', $1)`, [f.rows[0].id]);
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [c, b], /row-level security/);
  await mustFail(`insert into horsegpt.blocks (blocked) values ($1)`, [a], /blocks_not_self/);
  await mustFail(`insert into horsegpt.blocks (blocked) values ($1)`, [randomUUID()], /row-level security|foreign key/);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [b]);
  const p = await db.query(`select count(*)::int n from horsegpt.profiles where owner_id = $1`, [b]);
  const h = await db.query(`select count(*)::int n from horsegpt.animals where owner_id = $1`, [b]);
  if (p.rows[0].n !== 0 || h.rows[0].n !== 0) throw new Error("blocker still sees blocked member's page or horse");
  const list = await db.query(`select blocked, display_name from horsegpt.my_blocks()`);
  if (list.rowCount !== 1 || list.rows[0].blocked !== b) throw new Error("block list wrong");
  await as("authenticated", c);
  const cp = await db.query(`select count(*)::int n from horsegpt.profiles where owner_id = $1`, [b]);
  if (cp.rows[0].n !== 1) throw new Error("another member lost sight of the page");
  const cb = await db.query(`select count(*)::int n from horsegpt.blocks`);
  if (cb.rows[0].n !== 0) throw new Error("member can read someone else's blocks");
  const cdel = await db.query(`delete from horsegpt.blocks where blocker = $1`, [a]);
  if (cdel.rowCount !== 0) throw new Error("member removed someone else's block");
  await as("authenticated", a);
  await db.query(`delete from horsegpt.blocks where blocked = $1`, [b]);
  const back = await db.query(`select count(*)::int n from horsegpt.profiles where owner_id = $1`, [b]);
  if (back.rows[0].n !== 1) throw new Error("unblock did not bring the page back");
});

await check("reports: members report others (not themselves), see only their own, and get 10 a day", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const others = [];
  for (let i = 0; i < 8; i++) others.push(await member());
  await as("authenticated", b);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','rep-farm','Rep Farm') returning id`);
  const h = await db.query(`insert into horsegpt.animals (name, farm_id) values ('Rep Horse', $1) returning id`, [f.rows[0].id]);
  await mustFail(`select horsegpt.report_item('profile', $1, 'spam')`, [f.rows[0].id], /HG_OWN_ITEM/);
  await as("authenticated", a);
  await mustFail(`select horsegpt.report_item('profile', $1, 'made-up')`, [f.rows[0].id], /HG_BAD_REASON/);
  await mustFail(`select horsegpt.report_item('profile', $1, 'spam')`, [randomUUID()], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.report_item('profile', $1, 'spam', 'selling fake papers')`, [f.rows[0].id]);
  await db.query(`select horsegpt.report_item('profile', $1, 'spam')`, [f.rows[0].id]); // same open report: no duplicate
  await db.query(`select horsegpt.report_item('animal', $1, 'animal_welfare')`, [h.rows[0].id]);
  await db.query(`select horsegpt.report_item('member', $1, 'harassment')`, [b]);
  const mine = await db.query(`select count(*)::int n from horsegpt.reports`);
  if (mine.rows[0].n !== 3) throw new Error(`reporter sees ${mine.rows[0].n} reports`);
  await mustFail(`insert into horsegpt.reports (target_kind, target_id, reason) values ('member', $1, 'spam')`, [b], /permission denied/);
  await mustFail(`select * from horsegpt.admin_reports()`, [], /Only an admin/);
  await mustFail(`select horsegpt.admin_resolve_report(gen_random_uuid(), 'hide')`, [], /Only an admin/);
  await mustFail(`select * from horsegpt.admin_report_log()`, [], /Only an admin/);
  for (let i = 0; i < 7; i++) await db.query(`select horsegpt.report_item('member', $1, 'spam')`, [others[i]]);
  await mustFail(`select horsegpt.report_item('member', $1, 'other')`, [others[7]], /HG_REPORT_LIMIT/);
  await as("authenticated", b);
  const theirs = await db.query(`select count(*)::int n from horsegpt.reports`);
  if (theirs.rows[0].n !== 0) throw new Error("reported member can read the reports");
  const log = await db.query(`select count(*)::int n from horsegpt.report_actions`);
  if (log.rows[0].n !== 0) throw new Error("member can read the action log");
});

await check("admin hides a reported page: hidden from members, seen by owner and admin, logged; owner can't unhide", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const c = await member();
  const boss = await admin();
  await as("authenticated", b);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','hide-farm','Hide Farm') returning id`);
  await db.query(`insert into horsegpt.animals (name, farm_id) values ('Hide Horse', $1)`, [f.rows[0].id]);
  await as("authenticated", a);
  await db.query(`select horsegpt.report_item('profile', $1, 'fake')`, [f.rows[0].id]);
  await as("authenticated", c);
  await db.query(`select horsegpt.report_item('profile', $1, 'spam')`, [f.rows[0].id]);
  await as("authenticated", boss);
  const q = await db.query(`select id, target_label, target_href, reporter_name, same_target_open from horsegpt.admin_reports('open') where target_id = $1`, [f.rows[0].id]);
  if (q.rowCount !== 2 || q.rows[0].target_label !== "Hide Farm" || q.rows[0].target_href !== "/profiles/hide-farm" || q.rows[0].same_target_open !== 2)
    throw new Error("queue wrong: " + JSON.stringify(q.rows));
  const n = await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'fake papers') n`, [q.rows[0].id]);
  if (n.rows[0].n !== 2) throw new Error("both open reports on the page should close");
  await mustFail(`select horsegpt.admin_resolve_report($1, 'no_action')`, [q.rows[0].id], /HG_NOT_OPEN/);
  const log = await db.query(`select action, admin_name, target_label from horsegpt.admin_report_log()`);
  if (log.rowCount !== 2 || log.rows[0].action !== "hide" || log.rows[0].target_label !== "Hide Farm") throw new Error("log wrong");
  const seenAdmin = await db.query(`select hidden_at from horsegpt.profiles where id = $1`, [f.rows[0].id]);
  if (seenAdmin.rowCount !== 1 || !seenAdmin.rows[0].hidden_at) throw new Error("admin cannot see the hidden page");
  await as("authenticated", a);
  const seenA = await db.query(`select count(*)::int n from horsegpt.profiles where id = $1`, [f.rows[0].id]);
  if (seenA.rows[0].n !== 0) throw new Error("members still see the hidden page");
  const mineA = await db.query(`select status from horsegpt.reports where target_id = $1`, [f.rows[0].id]);
  if (mineA.rows[0].status !== "hidden") throw new Error("reporter's report not closed");
  await as("authenticated", b);
  const own = await db.query(`select count(*)::int n from horsegpt.profiles where id = $1 and hidden_at is not null`, [f.rows[0].id]);
  if (own.rows[0].n !== 1) throw new Error("owner cannot see their hidden page");
  await mustFail(`update horsegpt.profiles set hidden_at = null where id = $1`, [f.rows[0].id], /Only an admin/);
  await mustFail(`insert into horsegpt.profiles (kind, slug, name, hidden_at) values ('farm','sneak-farm','Sneak', now())`, [], /cannot be set/);
  await as("authenticated", c);
  await db.query(`select horsegpt.report_item('member', $1, 'harassment')`, [b]);
  await as("authenticated", boss);
  const mq = await db.query(`select id from horsegpt.admin_reports('open') where target_id = $1`, [b]);
  await db.query(`select horsegpt.admin_resolve_report($1, 'hide')`, [mq.rows[0].id]);
  await as("authenticated", a);
  const horses = await db.query(`select count(*)::int n from horsegpt.animals where owner_id = $1`, [b]);
  if (horses.rows[0].n !== 0) throw new Error("hiding a member left their horses visible");
});

await check("admin 'no action' closes the report and leaves the item visible", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const boss = await admin();
  await as("authenticated", b);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','ok-farm','OK Farm') returning id`);
  await as("authenticated", a);
  await db.query(`select horsegpt.report_item('profile', $1, 'other')`, [f.rows[0].id]);
  await as("authenticated", boss);
  const q = await db.query(`select id from horsegpt.admin_reports('open') where target_id = $1`, [f.rows[0].id]);
  await db.query(`select horsegpt.admin_resolve_report($1, 'no_action', 'looks fine')`, [q.rows[0].id]);
  await as("authenticated", a);
  const seen = await db.query(`select count(*)::int n from horsegpt.profiles where id = $1`, [f.rows[0].id]);
  if (seen.rows[0].n !== 1) throw new Error("page hidden after no action");
});

await check("daily limits: 20 new pages and 50 new horses for members; admins have none", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const f = await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('farm','lim-farm-0','Lim 0') returning id`);
  for (let i = 1; i < 20; i++) await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('rider',$1,'Lim')`, [`lim-rider-${i}`]);
  await mustFail(`insert into horsegpt.profiles (kind, slug, name) values ('rider','lim-rider-x','Lim')`, [], /HG_RATE_LIMIT/);
  for (let i = 0; i < 50; i++) await db.query(`insert into horsegpt.animals (name, farm_id) values ('H', $1)`, [f.rows[0].id]);
  await mustFail(`insert into horsegpt.animals (name, farm_id) values ('H', $1)`, [f.rows[0].id], /HG_RATE_LIMIT/);
  await as("authenticated", boss);
  for (let i = 0; i < 21; i++) await db.query(`insert into horsegpt.profiles (kind, slug, name) values ('rider',$1,'Adm')`, [`adm-rider-${i}`]);
});

await check("support replies: 10 seeded; only admins read and change them", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const seen = await db.query(`select count(*)::int n from horsegpt.support_replies`);
  if (seen.rows[0].n !== 0) throw new Error("member can read support replies");
  await mustFail(`insert into horsegpt.support_replies (topic, title, body) values ('x_y','Hi','Body')`, [], /row-level security/);
  await as("authenticated", boss);
  const all = await db.query(`select topic, body from horsegpt.support_replies order by sort`);
  if (all.rowCount !== 10) throw new Error(`admin sees ${all.rowCount}`);
  const billing = all.rows.find((r) => r.topic === "billing");
  if (!billing || !/paid plans are not open yet/i.test(billing.body)) throw new Error("billing reply wrong");
  await db.query(`update horsegpt.support_replies set body = body || ' Thanks.' where topic = 'billing'`);
});

await check("answer test: only admins read questions and start, record and finish runs", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  const q = await db.query(`select count(*)::int n from horsegpt.answer_test_questions`);
  if (q.rows[0].n !== 0) throw new Error("member can read test questions");
  await mustFail(`select horsegpt.answer_test_start('m')`, [], /Only an admin/);
  await mustFail(`select horsegpt.answer_test_record(gen_random_uuid(), 1, 'a', true, '[]', true)`, [], /Only an admin/);
  await mustFail(`select * from horsegpt.answer_test_finish(gen_random_uuid())`, [], /Only an admin/);
  await as("authenticated", boss);
  const qs = await db.query(`select id from horsegpt.answer_test_questions where active order by id limit 3`);
  const all = await db.query(`select count(*)::int n from horsegpt.answer_test_questions`);
  if (all.rows[0].n !== 100) throw new Error(`expected 100 questions, found ${all.rows[0].n}`);
  const run = (await db.query(`select horsegpt.answer_test_start('test-model') id`)).rows[0].id;
  await db.query(`select horsegpt.answer_test_record($1, $2, 'Bred by X [1]', true, '[{"id":1}]', true, 'm', 900)`, [run, qs.rows[0].id]);
  await db.query(`select horsegpt.answer_test_record($1, $2, 'UNKNOWN', false, '[]', false, 'm', 800)`, [run, qs.rows[1].id]);
  await db.query(`select horsegpt.answer_test_record($1, $2, 'ok [1]', true, '[]', true, 'm', 700)`, [run, qs.rows[2].id]);
  const fin = await db.query(`select * from horsegpt.answer_test_finish($1, 'night run')`, [run]);
  if (fin.rows[0].passed !== 2 || fin.rows[0].total !== 3) throw new Error(JSON.stringify(fin.rows[0]));
  await mustFail(`select horsegpt.answer_test_record($1, $2, 'late', true, '[]', true)`, [run, qs.rows[0].id], /HG_RUN_CLOSED/);
  await mustFail(`insert into horsegpt.answer_test_runs (model) values ('x')`, [], /permission denied/);
  await as("authenticated", a);
  const runs = await db.query(`select count(*)::int n from horsegpt.answer_test_runs`);
  const res = await db.query(`select count(*)::int n from horsegpt.answer_test_results`);
  if (runs.rows[0].n !== 0 || res.rows[0].n !== 0) throw new Error("member can read test runs or results");
});

await check("knowledge search: members search, only admins add sources and chunks", async () => {
  await asOwner();
  const a = await member();
  const boss = await admin();
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.knowledge_sources (title, url, kind) values ('Fake rules','https://example.test','rulebook')`, [], /row-level security/);
  await as("authenticated", boss);
  const s = await db.query(`insert into horsegpt.knowledge_sources (title, publisher, year, url, kind) values ('Test Rulebook','Test Assoc',2026,'https://example.test/rules','rulebook') returning id`);
  await db.query(`insert into horsegpt.knowledge_chunks (source_id, seq, heading, body) values
    ($1, 0, 'Knocked barrels', 'A five second penalty is added for each knocked barrel.'),
    ($1, 1, 'Divisions', 'A 4D race splits times into four divisions a half second apart.')`, [s.rows[0].id]);
  await as("authenticated", a);
  await mustFail(`insert into horsegpt.knowledge_chunks (source_id, seq, body) values ($1, 2, 'sneaky')`, [s.rows[0].id], /row-level security/);
  const del = await db.query(`delete from horsegpt.knowledge_sources where id = $1`, [s.rows[0].id]);
  if (del.rowCount !== 0) throw new Error("member deleted a source");
  const hits = await db.query(`select heading, title, url, year from horsegpt.knowledge_search('knocked barrel penalty')`);
  if (hits.rowCount !== 1 || hits.rows[0].heading !== "Knocked barrels" || hits.rows[0].url !== "https://example.test/rules" || hits.rows[0].year !== 2026)
    throw new Error("search wrong: " + JSON.stringify(hits.rows));
  const none = await db.query(`select count(*)::int n from horsegpt.knowledge_search('saddle fitting')`);
  if (none.rows[0].n !== 0) throw new Error("unrelated search returned hits");
});

await check("free app: every app feature is on every plan; plans differ only in AI limits", async () => {
  await asOwner();
  const missing = await db.query(`select p.slug, f.key from horsegpt.plans p cross join horsegpt.features f
    left join horsegpt.plan_features pf on pf.plan_slug = p.slug and pf.feature_key = f.key
    where f.grp = 'app' and coalesce(pf.included, false) = false`);
  if (missing.rowCount) throw new Error("app feature not on every plan: " + JSON.stringify(missing.rows));
  const lim = await db.query(`select plan_slug, limit_value from horsegpt.plan_features where feature_key = 'chat_questions' order by plan_slug`);
  const caps = Object.fromEntries(lim.rows.map((r) => [r.plan_slug, r.limit_value]));
  const plans = await db.query(`select slug, daily_cap from horsegpt.plans`);
  for (const p of plans.rows) if (caps[p.slug] !== p.daily_cap) throw new Error(`questions limit for ${p.slug} is ${caps[p.slug]}, plans.daily_cap ${p.daily_cap}`);
  const gb = await db.query(`select plan_slug, limit_value from horsegpt.plan_features where feature_key = 'storage_gb' order by limit_value`);
  if (gb.rows.map((r) => r.limit_value).join() !== "5,25,100,100,500,1000") throw new Error("storage GB per plan: " + JSON.stringify(gb.rows));
  const a = await member();
  await as("authenticated", a);
  for (const k of ["results", "barn_care", "marketplace", "social", "uploads", "exports", "registry_lookup"]) {
    const r = await db.query(`select horsegpt.plan_allows($1) ok`, [k]);
    if (r.rows[0].ok !== true) throw new Error(`Free member can't use ${k}`);
  }
  const deep = await db.query(`select horsegpt.plan_allows('deep_answers') ok`);
  if (deep.rows[0].ok !== false) throw new Error("Free member got Deep answers");
});

await check("AI training: members can opt out; only 13+ accounts that didn't opt out count", async () => {
  await asOwner();
  const a = await member();
  const yes = await db.query(`select horsegpt.ai_training_allowed($1) ok, (select age_group from horsegpt.accounts where user_id = $1) ag`, [a]);
  const expect = yes.rows[0].ag === "13_17" || yes.rows[0].ag === "18_plus";
  if (yes.rows[0].ok !== expect) throw new Error("allowed should follow the age group before opt-out");
  await as("authenticated", a);
  const u = await db.query(`update horsegpt.accounts set ai_training_opt_out = true where user_id = $1`, [a]);
  if (u.rowCount !== 1) throw new Error("member couldn't opt out");
  await mustFail(`select horsegpt.ai_training_allowed($1)`, [a], /permission denied/);
  await asOwner();
  const after = await db.query(`select horsegpt.ai_training_allowed($1) ok, ai_training_opt_out_at is not null stamped from horsegpt.accounts where user_id = $1`, [a]);
  if (after.rows[0].ok !== false || after.rows[0].stamped !== true) throw new Error("opt-out not honoured or not stamped");
});

await check("AI training scope: adults full, teens horse-only until Kinnon's switch is off, opted out none", async () => {
  await asOwner();
  const adult = await member();
  const teen = await member();
  await db.query(`update horsegpt.accounts set age_group = '18_plus' where user_id = $1`, [adult]);
  await db.query(`update horsegpt.accounts set age_group = '13_17' where user_id = $1`, [teen]);
  const scope = async (u) => (await db.query(`select horsegpt.ai_training_scope($1) s`, [u])).rows[0].s;
  if ((await scope(adult)) !== "full") throw new Error("adult not full");
  if ((await scope(teen)) !== "horse_only") throw new Error("teen not horse_only");
  await db.query(`update horsegpt.system_settings set value = 'false'::jsonb where key = 'ai_training_teens'`);
  if ((await scope(teen)) !== "none") throw new Error("teen switch off ignored");
  if ((await scope(adult)) !== "full") throw new Error("switch touched adults");
  if ((await scope("00000000-0000-4000-8000-00000000dead")) !== "none") throw new Error("unknown user not none");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

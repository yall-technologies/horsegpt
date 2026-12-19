// Row-level security tests for wave 5 content: news, sponsors, directory, jobs, coaching, services
// (migration 20261217040000_horsegpt_wave5_content.sql). Run AS the signed-in role, never as the service key.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_wave5_content.mjs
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
  await db.query(`select set_config('request.jwt.claims', '', true)`);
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
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function count(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
async function makeInvite(email, createdBy = null) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash, created_by) values (horsegpt.email_hash($1), $2) returning code`,
    [email, createdBy]);
  return r.rows[0].code;
}
async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
async function member(extra = {}, invitedBy = null) {
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email, invitedBy), email, extra);
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
function birthDate(yearsAgo) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - yearsAgo);
  d.setDate(d.getDate() - 2);
  return d.toISOString().slice(0, 10);
}
async function page(owner, kind = "farm", extra = "") {
  await as("authenticated", owner);
  const slug = `p-${randomUUID().slice(0, 8)}`;
  const r = await one(`insert into horsegpt.profiles (kind, slug, name ${extra ? ", visibility" : ""}) values ($1, $2, 'Test Page' ${extra ? ", $3" : ""}) returning id`,
    extra ? [kind, slug, extra] : [kind, slug]);
  return r.id;
}

async function memberNo(uid) {
  await asOwner();
  return (await one(`select member_no from horsegpt.accounts where user_id = $1`, [uid])).member_no;
}
async function block(blocker, blocked) {
  await as("authenticated", blocker);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [blocked]);
}
async function follow(a, b) {
  await as("authenticated", a);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [b]);
}
const TABLES = ["news_sources", "news_items", "news_follows", "sponsors", "job_posts", "job_reports", "job_contacts",
  "video_shares", "service_requests"];

// ---------------------------------------------------------------------------
// signed out and safety epilogue
// ---------------------------------------------------------------------------
await check("signed out: no table or function reachable; row security forced on every new table", async () => {
  await asOwner();
  const r = await db.query(`select c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c
    join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'horsegpt' and c.relname = any($1)`, [TABLES]);
  assert(r.rows.length === TABLES.length, "missing tables");
  for (const t of r.rows) assert(t.relrowsecurity && t.relforcerowsecurity, `${t.relname} rls not forced`);
  await as("anon");
  for (const t of TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  for (const f of ["horsegpt.news_feed()", "horsegpt.directory_search()", "horsegpt.job_list()", "horsegpt.coaching_list()",
    "horsegpt.my_service_requests()", "horsegpt.svc_news_claim(1)"]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
});

// ---------------------------------------------------------------------------
// news
// ---------------------------------------------------------------------------
await check("news: members see only checked feeds; only admins add feeds; only the server saves items", async () => {
  const m = await member();
  const ad = await admin();
  await as("authenticated", m);
  // Members see only feeds an admin has checked (status 'ok'); live has checked feeds, so count the others.
  assert((await count(`select count(*) n from horsegpt.news_sources where status <> 'ok'`)) === 0, "member sees unchecked feeds");
  await mustFail(`insert into horsegpt.news_sources (name, feed_url) values ('X', 'https://x.example/feed')`, [], /row-level security/);
  await mustFail(`select * from horsegpt.svc_news_claim(1)`, [], /permission denied/);
  await mustFail(`select horsegpt.svc_news_ingest(gen_random_uuid(), true, null, '[]')`, [], /permission denied/);
  await as("authenticated", ad);
  assert((await count(`select count(*) n from horsegpt.news_sources`)) >= 7, "admin should see the seeds");
  const src = (await one(`insert into horsegpt.news_sources (name, kind, feed_url, topics) values ('Test Pod', 'podcast', 'https://pod.example/feed', '{training}') returning id`)).id;
  await mustFail(`insert into horsegpt.news_sources (name, feed_url) values ('Bad', 'http://plain.example/feed')`, [], /check constraint/);
  // the server (secret key) claims due feeds once, then saves a read
  await asOwner();
  await db.query(`set local role service_role`);
  // A claim takes at most 20 feeds; there are more than 20 seeded feeds now, so the server claims in rounds.
  const claimed = [];
  for (let i = 0; i < 10; i++) {
    const batch = (await db.query(`select * from horsegpt.svc_news_claim(20)`)).rows;
    if (batch.length === 0) break;
    assert(batch.length <= 20, "claimed more than 20 at once");
    claimed.push(...batch);
  }
  assert(claimed.some((c) => c.id === src), "new feed not claimed");
  assert(new Set(claimed.map((c) => c.id)).size === claimed.length, "claimed twice within 30 minutes");
  assert((await db.query(`select * from horsegpt.svc_news_claim(20)`)).rows.length === 0, "claimed twice within 30 minutes");
  const items = [
    { guid: "a1", title: "Spring vaccine reminders", link: "https://pod.example/a1", published_at: "2026-12-10T10:00:00Z", summary: "Short.", audio_url: "https://pod.example/a1.mp3", audio_type: "audio/mpeg" },
    { guid: "a2", title: "Bad link", link: "javascript:alert(1)" },
    { guid: "a3", title: "Older", link: "https://pod.example/a3", published_at: "2026-12-01T10:00:00Z", summary: "x".repeat(400) },
  ];
  const n = (await one(`select horsegpt.svc_news_ingest($1, true, null, $2) n`, [src, JSON.stringify(items)])).n;
  assert(n === 2, `saved ${n}, expected 2 (bad link skipped)`);
  await db.query(`reset role`);
  assert((await one(`select status from horsegpt.news_sources where id = $1`, [src])).status === "ok", "feed not ok");
  assert((await count(`select count(*) n from horsegpt.news_items where source_id = $1 and char_length(coalesce(summary,'')) <= 300`, [src])) === 2, "summary too long kept");
  await as("authenticated", m);
  const feed = (await db.query(`select * from horsegpt.news_feed('all')`)).rows;
  assert(feed.length === 2 && feed[0].title === "Spring vaccine reminders" && feed[0].audio_url, "member feed wrong");
  assert((await db.query(`select * from horsegpt.news_feed('following')`)).rows.length === 0, "following should be empty");
  await db.query(`insert into horsegpt.news_follows (kind, target) values ('topic', 'training')`);
  assert((await db.query(`select * from horsegpt.news_feed('following')`)).rows.length === 2, "topic follow not applied");
  await mustFail(`insert into horsegpt.news_follows (user_id, kind, target) values ($1, 'topic', 'health')`, [ad], /row-level security|permission denied/);
  assert((await db.query(`update horsegpt.news_items set hidden_at = now() returning id`)).rows.length === 0, "member hid an item");
  // admin hides an item; another member can't see the admin's follows
  await as("authenticated", ad);
  await db.query(`update horsegpt.news_items set hidden_at = now() where source_id = $1 and guid = 'a3'`, [src]);
  assert((await count(`select count(*) n from horsegpt.news_follows`)) === 0, "admin sees member follows");
  await as("authenticated", m);
  assert((await db.query(`select * from horsegpt.news_feed('all')`)).rows.length === 1, "hidden item still shown");
  // three failed reads in a row take a good feed off the screen
  await asOwner();
  await db.query(`set local role service_role`);
  for (let i = 0; i < 3; i++) await db.query(`select horsegpt.svc_news_ingest($1, false, 'timeout', null)`, [src]);
  await db.query(`reset role`);
  await as("authenticated", m);
  assert((await db.query(`select * from horsegpt.news_feed('all')`)).rows.length === 0, "failing feed still shown");
});

// ---------------------------------------------------------------------------
// sponsors
// ---------------------------------------------------------------------------
await check("sponsors: admins manage; members see active ones; never under 13", async () => {
  const m = await member();
  const ad = await admin();
  await as("authenticated", m);
  await mustFail(`insert into horsegpt.sponsors (name, website) values ('Feed Co Sample', 'https://feed.example')`, [], /row-level security/);
  await as("authenticated", ad);
  await db.query(`insert into horsegpt.sponsors (name, website, blurb) values ('Feed Co Sample', 'https://feed.example', 'Hay and grain.')`);
  await db.query(`insert into horsegpt.sponsors (name, website, status) values ('Paused Sample', 'https://paused.example', 'paused')`);
  await db.query(`insert into horsegpt.sponsors (name, website, ends_on) values ('Old Sample', 'https://old.example', current_date - 1)`);
  assert((await count(`select count(*) n from horsegpt.sponsors`)) === 3, "admin sees all");
  await as("authenticated", m);
  assert((await count(`select count(*) n from horsegpt.sponsors`)) === 1, "member sees paused/ended sponsors");
  assert((await db.query(`update horsegpt.sponsors set status = 'paused' returning id`)).rows.length === 0, "member paused a sponsor");
  assert((await one(`select horsegpt.sponsors_allowed() ok`)).ok === true, "adult not allowed");
  // an under-13 account (second lock; such accounts are parent-managed and have no login)
  await asOwner();
  await db.query(`alter table horsegpt.accounts disable trigger accounts_guard_age`);
  await db.query(`update horsegpt.accounts set adult_on = current_date + interval '6 years' where user_id = $1`, [m]);
  await db.query(`alter table horsegpt.accounts enable trigger accounts_guard_age`);
  await as("authenticated", m);
  assert((await count(`select count(*) n from horsegpt.sponsors`)) === 0, "under-13 sees sponsors");
  assert((await one(`select horsegpt.sponsors_allowed() ok`)).ok === false, "under-13 allowed");
  // a teen (13-17) sees them
  await asOwner();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  await as("authenticated", teen);
  assert((await count(`select count(*) n from horsegpt.sponsors`)) === 1, "teen should see the sponsored card");
});

// ---------------------------------------------------------------------------
// directory
// ---------------------------------------------------------------------------
await check("directory: business pages listed by kind and place; blocked and private drop out; save goes to my own pros list", async () => {
  const owner = await member();
  const m = await member();
  const other = await member();
  const biz = await page(owner, "business");
  await db.query(`update horsegpt.profiles set service_kind = 'farrier', city = 'Ogden', state = 'UT', lat = 41.22, lng = -111.97 where id = $1`, [biz]);
  const far = await page(owner, "business");
  await db.query(`update horsegpt.profiles set service_kind = 'farrier', city = 'Provo', state = 'UT', lat = 40.23, lng = -111.66 where id = $1`, [far]);
  const priv = await page(owner, "business", "private");
  await db.query(`update horsegpt.profiles set service_kind = 'vet' where id = $1`, [priv]);
  await mustFail(`update horsegpt.profiles set lng = null where id = $1`, [biz], /check constraint/);
  const rider = await page(owner, "rider");
  await mustFail(`update horsegpt.profiles set service_kind = 'trainer' where id = $1`, [rider], /profiles_service_kind_pages/);
  await as("authenticated", m);
  const all = (await db.query(`select * from horsegpt.directory_search(null, 'farrier', 'UT')`)).rows;
  assert(all.length === 2, `found ${all.length}`);
  const near = (await db.query(`select * from horsegpt.directory_search(null, null, null, null, 40.3, -111.7)`)).rows;
  assert(near[0].id === far && near[0].distance_km < 20 && near[1].distance_km > 50, "nearest not first");
  assert((await db.query(`select * from horsegpt.directory_search(null, null, null, 'ogden')`)).rows.length === 1, "city filter");
  assert(!(await db.query(`select * from horsegpt.directory_search()`)).rows.some((r) => r.id === priv), "private page listed");
  const saved = (await one(`select horsegpt.directory_save($1) id`, [biz])).id;
  assert((await one(`select horsegpt.directory_save($1) id`, [biz])).id === saved, "saved twice");
  const prov = await one(`select kind, name, city, state, source_profile_id, member_user_id from horsegpt.providers where id = $1`, [saved]);
  assert(prov.kind === "farrier" && prov.source_profile_id === biz && prov.member_user_id === null, JSON.stringify(prov));
  assert((await db.query(`select * from horsegpt.directory_search(null, 'farrier')`)).rows.find((r) => r.id === biz).saved, "saved flag");
  await mustFail(`select horsegpt.directory_save($1)`, [rider], /HG_NOT_FOUND/);
  // the business owner and other members never see my saved pro
  await as("authenticated", owner);
  assert((await count(`select count(*) n from horsegpt.providers where id = $1`, [saved])) === 0, "owner sees my saved pro");
  await as("authenticated", other);
  assert((await count(`select count(*) n from horsegpt.providers where id = $1`, [saved])) === 0, "other sees my saved pro");
  // block: the blocked member no longer finds the page
  await block(owner, other);
  await as("authenticated", other);
  assert((await db.query(`select * from horsegpt.directory_search(null, 'farrier')`)).rows.length === 0, "blocked member sees pages");
});

// ---------------------------------------------------------------------------
// jobs
// ---------------------------------------------------------------------------
const JOB = `insert into horsegpt.job_posts (title, kind, state, pay_text, description) values ($1, 'working_student', 'TX', 'Room and board', $2) returning id`;
await check("jobs: adults post; no phone or email; teens read but can't post or answer; answers go by message", async () => {
  const poster = await member();
  const seeker = await member();
  const teen = await member({ is_18_plus: false, birth_date: birthDate(16) });
  await as("authenticated", teen);
  await mustFail(JOB, ["Barn help", "Feeding and turnout, mornings and weekends."], /HG_ADULTS_ONLY/);
  await as("authenticated", poster);
  await mustFail(JOB, ["Barn help", "Call me at 555-123-4567 for the barn job details."], /HG_NO_CONTACT/);
  await mustFail(JOB, ["Barn help", "Email barn@example.com for the barn job details."], /HG_NO_CONTACT/);
  await mustFail(`insert into horsegpt.job_posts (title, kind, description, expires_on) values ('Barn help', 'day_work', 'Feeding and turnout, mornings only.', current_date + 120)`, [], /HG_JOB_EXPIRY/);
  await mustFail(`insert into horsegpt.job_posts (title, kind, description, min_age) values ('Barn help', 'day_work', 'Feeding and turnout, mornings only.', 16)`, [], /check constraint/);
  await mustFail(`insert into horsegpt.job_posts (title, kind, description, report_count) values ('Barn help', 'day_work', 'Feeding and turnout, mornings only.', 0)`, [], /permission denied/);
  const job = (await one(JOB, ["Working student, reining barn", "Ride and care for six horses. Lessons included each week."])).id;
  await mustFail(`update horsegpt.job_posts set hidden_at = null, hidden_by = $2 where id = $1`, [job, poster], /Only an admin|permission denied/);
  await as("authenticated", teen);
  assert((await db.query(`select * from horsegpt.job_list()`)).rows.length >= 1, "teen can't browse");
  assert((await one(`select can_contact from horsegpt.job_get($1)`, [job])).can_contact === "minor", "teen contact state");
  await mustFail(`select horsegpt.job_contact($1, 'Hi there')`, [job], /HG_JOB_ADULTS/);
  await as("authenticated", seeker);
  assert((await one(`select can_contact, poster_name from horsegpt.job_get($1)`, [job])).can_contact === "ok", "seeker can't contact");
  await db.query(`update horsegpt.job_posts set title = 'Mine now' where id = $1`, [job]);
  assert((await one(`select title from horsegpt.job_posts where id = $1`, [job])).title.startsWith("Working student"), "seeker changed the post");
  const thread = (await one(`select horsegpt.job_contact($1, 'I would love to apply.') t`, [job])).t;
  const msgs = (await db.query(`select * from horsegpt.dm_messages($1)`, [thread])).rows;
  assert(msgs.length === 1 && msgs[0].body.includes("Working student") && msgs[0].body.includes("I would love to apply."), "message not sent");
  assert((await one(`select can_contact from horsegpt.job_get($1)`, [job])).can_contact === "contacted", "contacted state");
  await as("authenticated", poster);
  assert((await one(`select contacts from horsegpt.job_list(null, null, null, true)`)).contacts === 1, "poster count");
  assert((await count(`select count(*) n from horsegpt.job_contacts where job_id = $1`, [job])) === 1, "poster sees contacts");
  await mustFail(`select horsegpt.job_contact($1, 'Me')`, [job], /HG_OWN_ITEM/);
  // the poster closes it: gone from the board
  await db.query(`update horsegpt.job_posts set status = 'filled' where id = $1`, [job]);
  await as("authenticated", seeker);
  assert((await count(`select count(*) n from horsegpt.job_posts where id = $1`, [job])) === 0, "filled post still shown");
});

await check("jobs: blocks hide posts both ways; three reports hide a post; admins see and hide everything", async () => {
  const poster = await member();
  const blocked = await member();
  const ad = await admin();
  const rs = [await member(), await member(), await member()];
  await as("authenticated", poster);
  const job = (await one(JOB, ["Groom for show season", "Travel to shows, braid, wrap and pack the trailer."])).id;
  await block(poster, blocked);
  await as("authenticated", blocked);
  assert((await count(`select count(*) n from horsegpt.job_posts where id = $1`, [job])) === 0, "blocked member sees post");
  await mustFail(`select horsegpt.job_contact($1, 'Hello there')`, [job], /HG_NOT_FOUND/);
  for (const [i, r] of rs.entries()) {
    await as("authenticated", r);
    await db.query(`select horsegpt.job_report($1, 'spam', 'looks fake')`, [job]);
    if (i < 2) assert((await count(`select count(*) n from horsegpt.job_posts where id = $1`, [job])) === 1, "hidden too early");
  }
  await as("authenticated", rs[0]);
  assert((await count(`select count(*) n from horsegpt.job_posts where id = $1`, [job])) === 0, "3 reports did not hide");
  await as("authenticated", poster);
  const own = await one(`select hidden_at, report_count from horsegpt.job_posts where id = $1`, [job]);
  assert(own.hidden_at && own.report_count === 3, "poster should see own hidden post");
  await mustFail(`select horsegpt.job_report($1, 'spam')`, [job], /HG_OWN_ITEM|HG_NOT_FOUND/);
  await as("authenticated", ad);
  assert((await count(`select count(*) n from horsegpt.reports where target_kind = 'member' and target_id = $1`, [poster])) >= 1, "not in admin queue");
  assert((await count(`select count(*) n from horsegpt.job_reports where job_id = $1`, [job])) === 3, "admin can't see job reports");
  await db.query(`update horsegpt.job_posts set hidden_at = null where id = $1`, [job]);
  await as("authenticated", rs[1]);
  assert((await count(`select count(*) n from horsegpt.job_posts where id = $1`, [job])) === 1, "admin un-hide failed");
  assert((await count(`select count(*) n from horsegpt.job_reports`)) === 1, "reporter sees others' reports");
});

// ---------------------------------------------------------------------------
// coaching
// ---------------------------------------------------------------------------
async function rideWithVideo(rider) {
  await as("authenticated", rider);
  const path = `user/${rider}/coaching/${randomUUID()}.mp4`;
  const log = (await one(`insert into horsegpt.training_logs (kind, what, notes, video_path, route) values ('ride', 'Pattern 4 practice', 'Late lead change', $1, '{"home": [1,2]}') returning id`, [path])).id;
  await db.query(`insert into storage.objects (bucket_id, name) values ('care-files', $1)`, [path]);
  return { log, path };
}
await check("coaching: rider shares a ride video; the coach watches and comments at a time; the rider sees it", async () => {
  await asOwner();
  await db.query(`insert into storage.buckets (id, name) values ('care-files', 'care-files') on conflict do nothing`);
  const rider = await member();
  const coach = await member();
  const stranger = await member();
  const [riderNo, coachNo] = [await memberNo(rider), await memberNo(coach)];
  const { log, path } = await rideWithVideo(rider);
  const noVideo = (await one(`insert into horsegpt.training_logs (kind) values ('ride') returning id`)).id;
  await mustFail(`select horsegpt.coaching_share($1, $2)`, [noVideo, coachNo], /HG_NO_VIDEO/);
  await as("authenticated", rider);
  await mustFail(`select horsegpt.coaching_share($1, $2)`, [log, riderNo], /HG_SELF/);
  await db.query(`select horsegpt.coaching_share($1, $2, 'Watch my lead change at the end')`, [log, coachNo]);
  // a stranger can't share someone else's ride
  await as("authenticated", stranger);
  await mustFail(`insert into horsegpt.video_shares (training_log_id, coach_id) values ($1, $2)`, [log, stranger], /HG_NO_VIDEO|row-level security/);
  // coach
  await as("authenticated", coach);
  assert((await count(`select count(*) n from horsegpt.training_logs where id = $1`, [log])) === 0, "coach reads the raw log (GPS)");
  const v = await one(`select * from horsegpt.coaching_log($1)`, [log]);
  assert(v && v.role === "coach" && v.notes === null && v.video_path === path && v.share_note.includes("lead change"), JSON.stringify(v));
  assert((await count(`select count(*) n from storage.objects where name = $1`, [path])) === 1, "coach can't read the video file");
  await db.query(`insert into horsegpt.video_comments (training_log_id, at_ms, body) values ($1, 12500, 'Sit back before the change')`, [log]);
  const list = (await db.query(`select * from horsegpt.coaching_list()`)).rows;
  assert(list.length === 1 && list[0].role === "coach" && list[0].comments === 1, "coach list");
  // rider sees the comment and a notification
  await as("authenticated", rider);
  const cs = (await db.query(`select * from horsegpt.coaching_comments($1)`, [log])).rows;
  assert(cs.length === 1 && cs[0].at_ms === 12500 && !cs[0].from_rider, "rider can't see coach comment");
  assert((await count(`select count(*) n from horsegpt.video_comments where training_log_id = $1`, [log])) === 1, "rider table read");
  assert((await one(`select notes from horsegpt.coaching_log($1)`, [log])).notes === "Late lead change", "rider notes");
  assert((await count(`select count(*) n from horsegpt.notifications where kind = 'video_comment'`)) === 1, "rider not notified");
  // stranger sees nothing and can't comment
  await as("authenticated", stranger);
  assert((await db.query(`select * from horsegpt.coaching_log($1)`, [log])).rows.length === 0, "stranger sees log");
  assert((await db.query(`select * from horsegpt.coaching_comments($1)`, [log])).rows.length === 0, "stranger sees comments");
  assert((await count(`select count(*) n from horsegpt.video_comments`)) === 0, "stranger reads comments");
  assert((await count(`select count(*) n from storage.objects where name = $1`, [path])) === 0, "stranger reads the video");
  await mustFail(`insert into horsegpt.video_comments (training_log_id, body) values ($1, 'hi')`, [log], /row-level security/);
  // the rider takes it back: the coach loses access
  await as("authenticated", rider);
  await db.query(`update horsegpt.video_shares set revoked_at = now() where training_log_id = $1`, [log]);
  await as("authenticated", coach);
  assert((await db.query(`select * from horsegpt.coaching_log($1)`, [log])).rows.length === 0, "revoked coach sees log");
  assert((await count(`select count(*) n from storage.objects where name = $1`, [path])) === 0, "revoked coach reads video");
  await mustFail(`insert into horsegpt.video_comments (training_log_id, body) values ($1, 'hi')`, [log], /row-level security/);
});

await check("coaching: blocks and the under-18 rule apply; admins can see shares", async () => {
  await asOwner();
  await db.query(`insert into storage.buckets (id, name) values ('care-files', 'care-files') on conflict do nothing`);
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  const coach = await member();
  const blockedCoach = await member();
  const ad = await admin();
  const [coachNo, blockedNo] = [await memberNo(coach), await memberNo(blockedCoach)];
  const t = await rideWithVideo(teen);
  await mustFail(`select horsegpt.coaching_share($1, $2)`, [t.log, coachNo], /youth_rule/);
  await follow(teen, coach);
  await as("authenticated", teen);
  await db.query(`select horsegpt.coaching_share($1, $2)`, [t.log, coachNo]);
  await block(teen, blockedCoach);
  await as("authenticated", teen);
  await mustFail(`select horsegpt.coaching_share($1, $2)`, [t.log, blockedNo], /unavailable/);
  // block after sharing cuts the coach off
  await block(coach, teen);
  await as("authenticated", coach);
  assert((await db.query(`select * from horsegpt.coaching_log($1)`, [t.log])).rows.length === 0, "blocked share still open");
  await as("authenticated", ad);
  assert((await count(`select count(*) n from horsegpt.video_shares where training_log_id = $1`, [t.log])) === 1, "admin can't see share");
});

// ---------------------------------------------------------------------------
// services
// ---------------------------------------------------------------------------
await check("services: a request becomes my support ticket; others can't see it; admins can", async () => {
  const m = await member();
  const other = await member();
  const ad = await admin();
  await as("authenticated", m);
  await mustFail(`select * from horsegpt.service_request_create('payment', 'x', 'Please enter me in the show.')`, [], /HG_BAD_KIND/);
  await mustFail(`select * from horsegpt.service_request_create('entry_service', 'x', 'short')`, [], /HG_EMPTY/);
  const r = await one(`select * from horsegpt.service_request_create('entry_service', 'Fall Classic Sample', 'Enter Dash Sample in the 3D barrel race.', '{"event": "Fall Classic Sample"}')`);
  assert(r.ticket_no > 0 && r.due_at, "no ticket");
  const t = await one(`select subject, topic, status from horsegpt.support_tickets where id = $1`, [r.ticket_id]);
  assert(t.subject === "Entry service: Fall Classic Sample" && t.status === "open", JSON.stringify(t));
  assert((await db.query(`select * from horsegpt.my_service_requests()`)).rows.length === 1, "my list");
  await mustFail(`insert into horsegpt.service_requests (kind, ticket_id) values ('entry_service', $1)`, [r.ticket_id], /permission denied/);
  await as("authenticated", other);
  assert((await count(`select count(*) n from horsegpt.service_requests`)) === 0, "other sees request");
  assert((await db.query(`select * from horsegpt.my_service_requests()`)).rows.length === 0, "other list");
  await as("authenticated", ad);
  assert((await count(`select count(*) n from horsegpt.service_requests where id = $1`, [r.request_id])) === 1, "admin can't see");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

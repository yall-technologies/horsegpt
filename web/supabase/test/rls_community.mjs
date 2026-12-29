// Community (group b): row-level security and function tests, run AS the signed-in role ("authenticated" with a
// JWT subject), never as the service key. Each check runs in a rolled-back transaction.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_community.mjs   (needs the backend migrations + 20261216320000)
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
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const r = await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  const meta = { invite_code: r.rows[0].code, first_name: "Sample", last_name: "Rider", residence_state: "TX", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return { id, email };
}
async function minor() {
  const m = await member();
  await asOwner();
  await setAdultOn(m.id, 400);
  return m;
}
// The age field is locked by a trigger (members can never change it); the test turns that off inside its own transaction.
async function setAdultOn(user, days) {
  await asOwner();
  await db.query(`alter table horsegpt.accounts disable trigger accounts_guard_age`);
  await db.query(`update horsegpt.accounts set adult_on = current_date + $2::int where user_id = $1`, [user, days]);
  await db.query(`alter table horsegpt.accounts enable trigger accounts_guard_age`);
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
async function page(owner, kind = "farm") {
  await as("authenticated", owner.id);
  return (await one(`insert into horsegpt.profiles (kind, slug, name) values ($1, $2, 'Sample Page') returning id`,
    [kind, `sample-${randomUUID().slice(0, 8)}`])).id;
}
async function block(a, b) {
  await as("authenticated", a.id);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [b.id]);
}

// Jobs, Meet, fan judging and fantasy are the Wave 5 tables now (the first community versions were replaced):
// jobs -> job_posts/job_contacts/job_reports, meet_cards/meet_waves -> meet_profiles/meet_choices,
// community_fan_scores -> fan_scores, fantasy_teams -> fantasy_picks.
const TABLES = ["fundraisers", "fundraiser_donations", "job_posts", "job_contacts", "job_reports", "rehoming_listings",
  "rehoming_enquiries", "meet_profiles", "meet_choices", "fan_scores", "fantasy_picks"];

await check("every community table has row-level security on and forced", async () => {
  await asOwner();
  const r = await rows(`select c.relname, c.relrowsecurity, c.relforcerowsecurity from pg_class c
    where c.relnamespace = 'horsegpt'::regnamespace and c.relname = any ($1)`, [TABLES]);
  eq(r.length, TABLES.length, "tables found");
  for (const t of r) ok(t.relrowsecurity && t.relforcerowsecurity, `${t.relname} not forced`);
});

await check("signed-out visitors read no community table and run no community function", async () => {
  await as("anon", null);
  for (const t of TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  for (const f of ["horsegpt.meet_cards(20)", "horsegpt.fan_events(20)", "horsegpt.fundraiser_progress('{}')",
    `horsegpt.fantasy_leaderboard('${randomUUID()}', 20)`, `horsegpt.job_get('${randomUUID()}')`]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
});

// ---------------------------------------------------------------------------
// Fundraisers
await check("fundraisers: a farm page's owner creates one; strangers can't, and a rider page can't", async () => {
  const O = await member(); const X = await member();
  const farm = await page(O, "farm");
  const rider = await page(O, "rider");
  await as("authenticated", O.id);
  await db.query(`insert into horsegpt.fundraisers (profile_id, title, story, goal_cents) values ($1, 'Hay for winter', 'We need hay.', 500000)`, [farm]);
  await mustFail(`insert into horsegpt.fundraisers (profile_id, title, story, goal_cents) values ($1, 'Nope', 'x', 1000)`, [rider], /row-level security/);
  await as("authenticated", X.id);
  await mustFail(`insert into horsegpt.fundraisers (profile_id, title, story, goal_cents) values ($1, 'Not mine', 'x', 1000)`, [farm], /row-level security/);
  eq(await cnt(`select count(*) n from horsegpt.fundraisers`), 1, "members see the fundraiser");
  const u = await db.query(`update horsegpt.fundraisers set title = 'Taken over' where profile_id = $1`, [farm]);
  eq(u.rowCount, 0, "stranger update");
  const d = await db.query(`delete from horsegpt.fundraisers where profile_id = $1`, [farm]);
  eq(d.rowCount, 0, "stranger delete");
});

// Only the server marks a gift paid; the app does it after Stripe says so. Then we are the donor again.
const serverConfirms = async (donor, gift, session) => {
  await as("service_role", null);
  await db.query(`select horsegpt.donation_confirm($1, $2)`, [gift, session]);
  await as("authenticated", donor.id);
};

await check("donations: pending → session → confirmed counts; wrong session and direct writes refused; anonymous hides name", async () => {
  const O = await member(); const D = await member(); const E = await member();
  const farm = await page(O);
  await as("authenticated", O.id);
  const f = (await one(`insert into horsegpt.fundraisers (profile_id, title, story, goal_cents) values ($1, 'Hay', 'Hay story', 100000) returning id`, [farm])).id;
  await as("authenticated", D.id);
  await mustFail(`insert into horsegpt.fundraiser_donations (fundraiser_id, amount_cents) values ($1, 5000)`, [f], /permission denied/);
  await mustFail(`select horsegpt.donation_start($1, 50, true, null)`, [f], /HG_AMOUNT/);
  const gift = (await one(`select horsegpt.donation_start($1, 2500, true, 'Go team') id`, [f])).id;
  await db.query(`select horsegpt.donation_set_session($1, 'cs_test_abc123')`, [gift]);
  await mustFail(`select horsegpt.donation_set_session($1, 'cs_test_other')`, [gift], /HG_NOT_FOUND/);
  eq(Number((await one(`select raised_cents from horsegpt.fundraiser_progress(array[$1]::uuid[])`, [f])).raised_cents), 0, "pending doesn't count");
  await mustFail(`select horsegpt.donation_confirm($1, 'cs_test_abc123')`, [gift], /permission denied/);
  await as("authenticated", E.id);
  await mustFail(`select horsegpt.donation_confirm($1, 'cs_test_abc123')`, [gift], /permission denied/);
  await as("service_role", null);
  await mustFail(`select horsegpt.donation_confirm($1, 'cs_test_wrong')`, [gift], /HG_NOT_FOUND/);
  await serverConfirms(D, gift, "cs_test_abc123");
  const anon = (await one(`select horsegpt.donation_start($1, 1000, false, null) id`, [f])).id;
  await db.query(`select horsegpt.donation_set_session($1, 'cs_test_anon1')`, [anon]);
  await serverConfirms(D, anon, "cs_test_anon1");
  const p = await one(`select raised_cents, donors from horsegpt.fundraiser_progress(array[$1]::uuid[])`, [f]);
  eq([Number(p.raised_cents), p.donors], [3500, 1], "progress");
  const list = await rows(`select name, amount_cents from horsegpt.fundraiser_donors($1) order by amount_cents`, [f]);
  eq(list.map((r) => r.name === null), [true, false], "anonymous gift has no name");
  await as("authenticated", E.id);
  eq(await cnt(`select count(*) n from horsegpt.fundraiser_donations`), 0, "other members don't read gift rows");
  await as("authenticated", O.id);
  eq(await cnt(`select count(*) n from horsegpt.fundraiser_donations`), 2, "page owner sees gifts");
  eq(await cnt(`select count(*) n from horsegpt.notifications where kind = 'donation'`), 2, "page owner is told about each gift");
  eq(await cnt(`select count(*) n from horsegpt.notifications where kind = 'donation' and body like 'Someone gave%'`), 1, "only the hidden donor is called Someone");
});

await check("fundraisers: the owner closes it; then no new gifts; can't delete once money came in", async () => {
  const O = await member(); const D = await member();
  const farm = await page(O);
  await as("authenticated", O.id);
  const f = (await one(`insert into horsegpt.fundraisers (profile_id, title, story, goal_cents) values ($1, 'Vet bills', 'Story', 100000) returning id`, [farm])).id;
  await as("authenticated", D.id);
  const g = (await one(`select horsegpt.donation_start($1, 1000, true, null) id`, [f])).id;
  await db.query(`select horsegpt.donation_set_session($1, 'cs_test_close1')`, [g]);
  await serverConfirms(D, g, "cs_test_close1");
  await as("authenticated", O.id);
  await db.query(`update horsegpt.fundraisers set status = 'closed', closed_at = now() where id = $1`, [f]);
  const del = await db.query(`delete from horsegpt.fundraisers where id = $1`, [f]);
  eq(del.rowCount, 0, "can't delete with paid gifts");
  await as("authenticated", D.id);
  await mustFail(`select horsegpt.donation_start($1, 1000, true, null)`, [f], /HG_CLOSED/);
});

await check("fundraisers: a member who is blocked doesn't see it", async () => {
  const O = await member(); const B = await member();
  const farm = await page(O);
  await as("authenticated", O.id);
  await db.query(`insert into horsegpt.fundraisers (profile_id, title, story, goal_cents) values ($1, 'Hay', 'S', 1000)`, [farm]);
  await block(O, B);
  await as("authenticated", B.id);
  eq(await cnt(`select count(*) n from horsegpt.fundraisers`), 0, "blocked member sees it");
});

// ---------------------------------------------------------------------------
// Jobs
// Posting, browsing, contacting the poster, the poster's contact list and strangers not editing are tested on the
// current job_posts table in rls_wave5_content.mjs ("jobs: adults post ..." and "jobs: blocks hide posts ...").
const JOB = `insert into horsegpt.job_posts (title, kind, description, profile_id) values ('Groom', 'day_work', 'Feeding and turnout, mornings and weekends.', $1) returning id`;
await check("jobs: posting for a page needs to own it; blocked members don't see posts", async () => {
  const P = await member(); const X = await member();
  const farm = await page(P);
  await as("authenticated", X.id);
  await mustFail(JOB, [farm], /HG_NOT_YOUR_PAGE/);
  await as("authenticated", P.id);
  const j = (await one(JOB, [farm])).id;
  await as("authenticated", X.id);
  eq(await cnt(`select count(*) n from horsegpt.job_posts where id = $1`, [j]), 1, "member sees job");
  eq((await db.query(`update horsegpt.job_posts set title = 'x' where id = $1`, [j])).rowCount, 0, "stranger edits job");
  eq((await db.query(`delete from horsegpt.job_posts where id = $1`, [j])).rowCount, 0, "stranger deletes job");
  await block(P, X);
  await as("authenticated", X.id);
  eq(await cnt(`select count(*) n from horsegpt.job_posts where id = $1`, [j]), 0, "blocked sees job");
  eq(await cnt(`select count(*) n from horsegpt.job_list() where id = $1`, [j]), 0, "blocked lists job");
});

// ---------------------------------------------------------------------------
// Rescue and rehoming
await check("rescue: adoption listings need a rescue page you run; private rehoming doesn't", async () => {
  const R = await member(); const X = await member();
  const rescue = await page(R, "organization");
  await as("authenticated", R.id);
  await db.query(`insert into horsegpt.rehoming_listings (kind, profile_id, horse_name, story) values ('adoption', $1, 'Sample Mare', 'Sweet mare')`, [rescue]);
  await mustFail(`insert into horsegpt.rehoming_listings (kind, horse_name, story) values ('adoption', 'No page', 'x')`, [], /rehoming_adoption_needs_page/);
  await as("authenticated", X.id);
  await mustFail(`insert into horsegpt.rehoming_listings (kind, profile_id, horse_name, story) values ('adoption', $1, 'Fake', 'x')`, [rescue], /row-level security/);
  await db.query(`insert into horsegpt.rehoming_listings (kind, horse_name, story, state) values ('rehoming', 'Old Gelding', 'Needs a quiet home', 'OK')`);
  eq(await cnt(`select count(*) n from horsegpt.rehoming_listings`), 2, "member sees both");
  eq((await db.query(`update horsegpt.rehoming_listings set status = 'adopted' where profile_id = $1`, [rescue])).rowCount, 0, "stranger marks adopted");
});

await check("rescue: enquiries reach the lister only; adopted horses take no more enquiries", async () => {
  const R = await member(); const A = await member(); const X = await member();
  await as("authenticated", R.id);
  const l = (await one(`insert into horsegpt.rehoming_listings (kind, horse_name, story) values ('rehoming', 'Sample Pony', 'Kid safe') returning id`)).id;
  await as("authenticated", A.id);
  await db.query(`select horsegpt.rehoming_enquire($1, 'Is he good on trails?')`, [l]);
  await mustFail(`insert into horsegpt.rehoming_enquiries (listing_id, message) values ($1, 'direct')`, [l], /permission denied/);
  await as("authenticated", X.id);
  eq(await cnt(`select count(*) n from horsegpt.rehoming_enquiries_for($1)`, [l]), 0, "stranger reads enquiries");
  eq(await cnt(`select count(*) n from horsegpt.rehoming_enquiries`), 0, "stranger reads enquiry rows");
  await as("authenticated", R.id);
  eq(await cnt(`select count(*) n from horsegpt.rehoming_enquiries_for($1)`, [l]), 1, "lister reads enquiry");
  await db.query(`update horsegpt.rehoming_listings set status = 'adopted', adopted_at = now() where id = $1`, [l]);
  await as("authenticated", X.id);
  await mustFail(`select horsegpt.rehoming_enquire($1, 'Still free?')`, [l], /HG_CLOSED/);
});

// ---------------------------------------------------------------------------
// Meet horse people
// Meet is one 18+ opt-in now (meet_profiles + meet_choices); ride-buddy and dating cards were merged into it.
// Mutual interest, messaging, reports and more are tested in rls_wave5_groups.mjs ("meet: ...").
const MEET_ON = `select horsegpt.meet_set(true, 'Trail rides on weekends', '{riding_buddy}', 'Trail', 'TX')`;
await check("meet: 18+ both ways; under-18s can't switch on or see cards; a block hides; turning out under 18 hides at once", async () => {
  await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = true where key = 'app_meet'`); // Meet starts off; undone with the check
  const A = await member(); const B = await member(); const K = await minor();
  await as("authenticated", A.id); await db.query(MEET_ON);
  await as("authenticated", B.id); await db.query(MEET_ON);
  await as("authenticated", K.id);
  await mustFail(MEET_ON, [], /HG_ADULTS_ONLY/);
  let kidSees = 0;
  try { kidSees = await cnt(`select count(*) n from horsegpt.meet_cards(50)`); } catch { kidSees = 0; }
  eq(kidSees, 0, "under-18 sees Meet cards");
  eq(await cnt(`select count(*) n from horsegpt.meet_profiles where user_id = any($1)`, [[A.id, B.id]]), 0, "under-18 reads Meet profiles");
  await mustFail(`insert into horsegpt.meet_profiles (user_id, is_on) values ($1, true)`, [K.id], /permission denied|row-level security/);
  await as("authenticated", A.id);
  eq(await cnt(`select count(*) n from horsegpt.meet_cards(50) where user_id = $1`, [B.id]), 1, "adult sees adult card");
  await block(B, A);
  await as("authenticated", A.id);
  eq(await cnt(`select count(*) n from horsegpt.meet_cards(50) where user_id = $1`, [B.id]), 0, "blocked card shown");
  const C = await member();
  await as("authenticated", C.id); await db.query(MEET_ON);
  await as("authenticated", A.id);
  eq(await cnt(`select count(*) n from horsegpt.meet_cards(50) where user_id = $1`, [C.id]), 1, "adult sees second card");
  await setAdultOn(C.id, 30);   // the account turns out to be under 18
  await as("authenticated", A.id);
  eq(await cnt(`select count(*) n from horsegpt.meet_cards(50) where user_id = $1`, [C.id]), 0, "under-18 account still in Meet");
});

// ---------------------------------------------------------------------------
// Fan judging and fantasy
async function show(startsInDays = 3) {
  await asOwner();
  const owner = await member();
  await asOwner();
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Producer', 'approved')`, [owner.id]);
  await as("authenticated", owner.id);
  const ev = (await one(`insert into horsegpt.events (name, slug, starts_on, status) values ('Sample Show', $1, current_date + $2::int, 'published') returning id`,
    [`sample-show-${randomUUID().slice(0, 8)}`, startsInDays])).id;
  const cls = (await one(`insert into horsegpt.classes (event_id, name, discipline, show_on_horsegpt) values ($1, 'Open reining', 'Reining', true) returning id`, [ev])).id;
  await asOwner();
  const entries = [];
  for (const [i, h] of ["SAMPLE STAR", "SAMPLE DOC", "SAMPLE JET", "SAMPLE BLUE", "SAMPLE RED", "SAMPLE GOLD"].entries()) {
    entries.push((await one(`insert into horsegpt.entries (event_id, class_id, entrant_id, horse_name, rider_name, draw_position, status) values ($1, $2, $3, $4, 'Sample Rider', $5, 'entered') returning id`,
      [ev, cls, owner.id, h, i + 1])).id);
  }
  return { owner, ev, cls, entries };
}

// Fan judging (fan_scores) and fantasy (fantasy_picks: up to 5 picks, closed at the start, points from real results)
// are tested on the current tables in rls_wave5_groups.mjs ("fantasy: ..." and "fan judging: ...").
// The first version's 100-point fantasy budget is not in the Wave 5 design (fantasy_pick has no cost), so it is not tested.

await check("games: draft events and their runs stay hidden from members", async () => {
  const s = await show(3);
  await asOwner();
  await db.query(`update horsegpt.events set status = 'draft' where id = $1`, [s.ev]);
  const F = await member();
  await as("authenticated", F.id);
  eq((await rows(`select id from horsegpt.fan_events(50)`)).filter((r) => r.id === s.ev).length, 0, "draft event listed");
  const hidden = async (sql) => { try { return await cnt(sql, [s.ev]); } catch (e) { if (/HG_NOT_FOUND|42501|permission/.test(e.message)) return 0; throw e; } };
  eq(await hidden(`select count(*) n from horsegpt.fan_classes($1)`), 0, "draft runs listed");
  eq(await hidden(`select count(*) n from horsegpt.fantasy_field($1)`), 0, "draft entries listed");
  await mustFail(`insert into horsegpt.fan_scores (user_id, result_id, score) values ($1, gen_random_uuid(), 70)`, [F.id], /permission denied/);
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

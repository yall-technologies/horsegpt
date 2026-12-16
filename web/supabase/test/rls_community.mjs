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

const TABLES = ["fundraisers", "fundraiser_donations", "jobs", "job_saves", "job_applications", "rehoming_listings",
  "rehoming_enquiries", "meet_cards", "meet_waves", "community_fan_scores", "fantasy_teams"];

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
  for (const f of ["horsegpt.meet_browse('buddy')", "horsegpt.community_events()", "horsegpt.fundraiser_progress('{}')",
    `horsegpt.fantasy_board('${randomUUID()}')`, `horsegpt.job_applicants('${randomUUID()}')`]) {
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
  await mustFail(`select horsegpt.donation_confirm($1, 'cs_test_wrong')`, [gift], /HG_NOT_FOUND/);
  await as("authenticated", E.id);
  await mustFail(`select horsegpt.donation_confirm($1, 'cs_test_abc123')`, [gift], /HG_NOT_FOUND/);
  await as("authenticated", D.id);
  await db.query(`select horsegpt.donation_confirm($1, 'cs_test_abc123')`, [gift]);
  const anon = (await one(`select horsegpt.donation_start($1, 1000, false, null) id`, [f])).id;
  await db.query(`select horsegpt.donation_set_session($1, 'cs_test_anon1')`, [anon]);
  await db.query(`select horsegpt.donation_confirm($1, 'cs_test_anon1')`, [anon]);
  const p = await one(`select raised_cents, donors from horsegpt.fundraiser_progress(array[$1]::uuid[])`, [f]);
  eq([Number(p.raised_cents), p.donors], [3500, 1], "progress");
  const list = await rows(`select name, amount_cents from horsegpt.fundraiser_donors($1) order by amount_cents`, [f]);
  eq(list.map((r) => r.name === null), [true, false], "anonymous gift has no name");
  await as("authenticated", E.id);
  eq(await cnt(`select count(*) n from horsegpt.fundraiser_donations`), 0, "other members don't read gift rows");
  await as("authenticated", O.id);
  eq(await cnt(`select count(*) n from horsegpt.fundraiser_donations`), 2, "page owner sees gifts");
  eq(await cnt(`select count(*) n from horsegpt.notifications where kind = 'donation'`), 2, "page owner is told about each gift");
});

await check("fundraisers: the owner closes it; then no new gifts; can't delete once money came in", async () => {
  const O = await member(); const D = await member();
  const farm = await page(O);
  await as("authenticated", O.id);
  const f = (await one(`insert into horsegpt.fundraisers (profile_id, title, story, goal_cents) values ($1, 'Vet bills', 'Story', 100000) returning id`, [farm])).id;
  await as("authenticated", D.id);
  const g = (await one(`select horsegpt.donation_start($1, 1000, true, null) id`, [f])).id;
  await db.query(`select horsegpt.donation_set_session($1, 'cs_test_close1')`, [g]);
  await db.query(`select horsegpt.donation_confirm($1, 'cs_test_close1')`, [g]);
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
await check("jobs: post, browse, save, apply; the poster sees applicants; strangers can't edit or read applications", async () => {
  const P = await member(); const A = await member(); const X = await member();
  await as("authenticated", P.id);
  const j = (await one(`insert into horsegpt.jobs (kind, role, discipline, state, housing) values ('working_student', 'Working student', 'Dressage', 'TX', true) returning id`)).id;
  await mustFail(`select horsegpt.job_apply($1, 'me')`, [j], /HG_OWN_ITEM/);
  await as("authenticated", A.id);
  eq(await cnt(`select count(*) n from horsegpt.jobs`), 1, "member sees job");
  await db.query(`insert into horsegpt.job_saves (job_id) values ($1)`, [j]);
  await mustFail(`insert into horsegpt.job_saves (user_id, job_id) values ($1, $2)`, [X.id, j], /row-level security/);
  await db.query(`select horsegpt.job_apply($1, 'I can ride every day.')`, [j]);
  eq((await db.query(`update horsegpt.jobs set role = 'x' where id = $1`, [j])).rowCount, 0, "applicant edits job");
  await mustFail(`insert into horsegpt.job_applications (job_id, note) values ($1, 'direct')`, [j], /permission denied/);
  await as("authenticated", X.id);
  eq(await cnt(`select count(*) n from horsegpt.job_applications`), 0, "stranger reads applications");
  eq(await cnt(`select count(*) n from horsegpt.job_applicants($1)`, [j]), 0, "stranger lists applicants");
  eq(await cnt(`select count(*) n from horsegpt.job_saves`), 0, "stranger sees saves");
  await as("authenticated", P.id);
  const ap = await rows(`select name, note from horsegpt.job_applicants($1)`, [j]);
  eq(ap.map((r) => r.note), ["I can ride every day."], "poster sees application");
  await db.query(`update horsegpt.jobs set status = 'filled', filled_at = now() where id = $1`, [j]);
  await as("authenticated", X.id);
  await mustFail(`select horsegpt.job_apply($1, 'late')`, [j], /HG_CLOSED/);
  await as("authenticated", P.id);
  eq((await db.query(`delete from horsegpt.jobs where id = $1`, [j])).rowCount, 1, "poster deletes");
});

await check("jobs: posting for a page needs to be its admin; blocked members don't see posts", async () => {
  const P = await member(); const X = await member();
  const farm = await page(P);
  await as("authenticated", X.id);
  await mustFail(`insert into horsegpt.jobs (role, profile_id) values ('Groom', $1)`, [farm], /row-level security/);
  await as("authenticated", P.id);
  await db.query(`insert into horsegpt.jobs (role, profile_id) values ('Groom', $1)`, [farm]);
  await block(P, X);
  await as("authenticated", X.id);
  eq(await cnt(`select count(*) n from horsegpt.jobs`), 0, "blocked sees job");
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
await check("ride buddies: cards are found through meet_browse only; a mutual wave connects; a block hides", async () => {
  const A = await member(); const B = await member(); const K = await minor();
  for (const m of [A, B, K]) {
    await as("authenticated", m.id);
    await db.query(`insert into horsegpt.meet_cards (kind, headline, state, disciplines, looking_for) values ('buddy', 'Trail rides', 'TX', '{Trail}', '{riding_buddy}')`);
  }
  await as("authenticated", A.id);
  eq(await cnt(`select count(*) n from horsegpt.meet_cards`), 1, "only my own card by direct read");
  eq(await cnt(`select count(*) n from horsegpt.meet_browse('buddy')`), 2, "browse sees the other two");
  eq(await cnt(`select count(*) n from horsegpt.meet_browse('buddy', 'OK')`), 0, "state filter");
  const kid = await one(`select name from horsegpt.meet_browse('buddy') where user_id = $1`, [K.id]);
  eq(kid.name, "S. R.", "an under-18 member shows initials only");
  eq((await one(`select horsegpt.meet_wave($1, 'buddy') m`, [B.id])).m, false, "first wave isn't mutual");
  await mustFail(`insert into horsegpt.meet_waves (to_id, kind) values ($1, 'buddy')`, [B.id], /permission denied/);
  await as("authenticated", B.id);
  eq(await cnt(`select count(*) n from horsegpt.meet_inbox('buddy')`), 1, "B sees A's wave");
  eq((await one(`select horsegpt.meet_wave($1, 'buddy') m`, [A.id])).m, true, "second wave is mutual");
  eq(await cnt(`select count(*) n from horsegpt.meet_connections('buddy')`), 1, "connected");
  await block(B, A);
  await as("authenticated", A.id);
  eq(await cnt(`select count(*) n from horsegpt.meet_browse('buddy') where user_id = $1`, [B.id]), 0, "blocked card hidden");
  eq(await cnt(`select count(*) n from horsegpt.meet_connections('buddy')`), 0, "blocked connection hidden");
  await mustFail(`select horsegpt.meet_wave($1, 'buddy')`, [B.id], /HG_NOT_FOUND/);
});

await check("dating: adults only both ways; under-18s can't make a card, can't see one and can't be seen", async () => {
  const A = await member(); const B = await member(); const C = await member(); const K = await minor();
  for (const m of [A, B]) {
    await as("authenticated", m.id);
    await db.query(`insert into horsegpt.meet_cards (kind, headline, adult_confirmed_at) values ('dating', 'Rodeo fan', now())`);
  }
  await as("authenticated", A.id);
  await mustFail(`insert into horsegpt.meet_cards (kind, headline) values ('dating', 'no confirm')`, [], /duplicate key|meet_cards_dating_adult/);
  await as("authenticated", C.id);
  await mustFail(`insert into horsegpt.meet_cards (kind, headline) values ('dating', 'no confirm')`, [], /meet_cards_dating_adult/);
  eq(await cnt(`select count(*) n from horsegpt.meet_browse('dating')`), 0, "no dating card of your own: you see none");
  await as("authenticated", K.id);
  await mustFail(`insert into horsegpt.meet_cards (kind, headline, adult_confirmed_at) values ('dating', 'kid', now())`, [], /row-level security/);
  eq(await cnt(`select count(*) n from horsegpt.meet_browse('dating')`), 0, "under-18 sees dating cards");
  await mustFail(`select horsegpt.meet_wave($1, 'dating')`, [A.id], /HG_NO_CARD/);
  await as("authenticated", A.id);
  eq(await cnt(`select count(*) n from horsegpt.meet_browse('dating')`), 1, "adult with a card sees the other adult");
  // A card made before a member's age was known stays invisible once the account shows under 18.
  await setAdultOn(B.id, 30);
  await as("authenticated", A.id);
  eq(await cnt(`select count(*) n from horsegpt.meet_browse('dating')`), 0, "under-18 account hidden");
  await mustFail(`select horsegpt.meet_wave($1, 'dating')`, [B.id], /HG_NOT_FOUND/);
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

await check("fan judging: members score runs; official scores show after results; no changing a score after", async () => {
  const s = await show(0);
  const F = await member(); const G = await member();
  await as("authenticated", F.id);
  await db.query(`insert into horsegpt.community_fan_scores (class_id, entry_id, score) values ($1, $2, 72.5)`, [s.cls, s.entries[0]]);
  await mustFail(`insert into horsegpt.community_fan_scores (user_id, class_id, entry_id, score) values ($1, $2, $3, 70)`, [G.id, s.cls, s.entries[1]], /row-level security/);
  const runs = await rows(`select entry_id, rider, my_score, official_score from horsegpt.fan_judge_runs($1)`, [s.cls]);
  eq(runs.length, 6, "runs listed");
  eq([runs[0].rider, Number(runs[0].my_score), runs[0].official_score], ["S. R.", 72.5, null], "my score, rider initials, no official yet");
  await as("authenticated", G.id);
  eq(await cnt(`select count(*) n from horsegpt.community_fan_scores`), 0, "others' scores are private");
  await db.query(`insert into horsegpt.community_fan_scores (class_id, entry_id, score) values ($1, $2, 74.5)`, [s.cls, s.entries[0]]);
  await asOwner();
  await db.query(`insert into horsegpt.results (event_id, class_id, entry_id, place, score, status, horse_name) values ($1, $2, $3, 1, 73.5, 'official', 'SAMPLE STAR')`, [s.ev, s.cls, s.entries[0]]);
  await as("authenticated", F.id);
  const after = await one(`select official_score, official_place, crowd_avg, crowd_n from horsegpt.fan_judge_runs($1) where entry_id = $2`, [s.cls, s.entries[0]]);
  eq([Number(after.official_score), after.official_place, Number(after.crowd_avg), after.crowd_n], [73.5, 1, 73.5, 2], "official + crowd");
  await mustFail(`update horsegpt.community_fan_scores set score = 73.5 where entry_id = $1`, [s.entries[0]], /row-level security/);
  await mustFail(`insert into horsegpt.community_fan_scores (class_id, entry_id, score) values ($1, $2, 70) on conflict (user_id, entry_id) do update set score = 70`,
    [s.cls, s.entries[0]], /row-level security/);
});

await check("fantasy: pick within 5 and 100 points before the start; others' teams show only after it starts", async () => {
  const s = await show(3);
  const F = await member(); const G = await member();
  // Make one horse expensive: four top-3 finishes in the last year → 30 points.
  await as("authenticated", s.owner.id);
  const past = (await one(`insert into horsegpt.events (name, slug, starts_on, status) values ('Past Show', $1, current_date - 30, 'final') returning id`,
    [`past-${randomUUID().slice(0, 8)}`])).id;
  const pc = (await one(`insert into horsegpt.classes (event_id, name, show_on_horsegpt) values ($1, 'Past class', true) returning id`, [past])).id;
  await asOwner();
  for (let i = 0; i < 4; i++) await db.query(`insert into horsegpt.results (event_id, class_id, place, status, horse_name) values ($1, $2, 1, 'official', 'SAMPLE STAR')`, [past, pc]);
  await as("authenticated", F.id);
  const costs = await rows(`select horse_name, cost from horsegpt.fantasy_entries($1)`, [s.ev]);
  eq(costs.find((c) => c.horse_name === "SAMPLE STAR").cost, 30, "form-based cost");
  eq(costs.find((c) => c.horse_name === "SAMPLE DOC").cost, 10, "base cost");
  eq((await one(`select horsegpt.fantasy_save($1, $2::uuid[]) c`, [s.ev, s.entries.slice(0, 5)])).c, 70, "five picks cost 70");
  await mustFail(`select horsegpt.fantasy_save($1, $2::uuid[])`, [s.ev, s.entries], /HG_PICKS/);
  await mustFail(`select horsegpt.fantasy_save($1, $2::uuid[])`, [s.ev, [s.entries[0], s.entries[0]]], /HG_DUPLICATE/);
  await mustFail(`insert into horsegpt.fantasy_teams (event_id, picks, cost) values ($1, $2::uuid[], 0)`, [s.ev, [s.entries[1]]], /permission denied/);
  await as("authenticated", G.id);
  await db.query(`select horsegpt.fantasy_save($1, $2::uuid[])`, [s.ev, [s.entries[1]]]);
  eq(await cnt(`select count(*) n from horsegpt.fantasy_board($1)`, [s.ev]), 1, "before the start: only my team");
  eq(await cnt(`select count(*) n from horsegpt.fantasy_teams`), 1, "direct read: only my team");
  await asOwner();
  await db.query(`update horsegpt.events set starts_on = current_date where id = $1`, [s.ev]);
  await db.query(`insert into horsegpt.results (event_id, class_id, entry_id, place, status, horse_name) values ($1, $2, $3, 1, 'official', 'SAMPLE STAR')`, [s.ev, s.cls, s.entries[0]]);
  await as("authenticated", G.id);
  eq(await cnt(`select count(*) n from horsegpt.fantasy_board($1)`, [s.ev]), 2, "after the start: everyone");
  await mustFail(`select horsegpt.fantasy_save($1, $2::uuid[])`, [s.ev, [s.entries[2]]], /HG_LOCKED/);
  eq(await cnt(`select count(*) n from horsegpt.fantasy_results($1)`, [s.ev]), 1, "official results for scoring");
});

await check("fantasy: over the 100-point budget is refused", async () => {
  const s = await show(3);
  await as("authenticated", s.owner.id);
  const past = (await one(`insert into horsegpt.events (name, slug, starts_on, status) values ('Past', $1, current_date - 10, 'final') returning id`,
    [`past-${randomUUID().slice(0, 8)}`])).id;
  const pc = (await one(`insert into horsegpt.classes (event_id, name, show_on_horsegpt) values ($1, 'Past', true) returning id`, [past])).id;
  await asOwner();
  for (const h of ["SAMPLE STAR", "SAMPLE DOC", "SAMPLE JET"]) {
    for (let i = 0; i < 6; i++) await db.query(`insert into horsegpt.results (event_id, class_id, place, status, horse_name) values ($1, $2, 2, 'official', $3)`, [past, pc, h]);
  }
  const F = await member();
  await as("authenticated", F.id);
  await mustFail(`select horsegpt.fantasy_save($1, $2::uuid[])`, [s.ev, s.entries.slice(0, 3)], /HG_BUDGET/);
});

await check("games: draft events and their runs stay hidden from members", async () => {
  const s = await show(3);
  await asOwner();
  await db.query(`update horsegpt.events set status = 'draft' where id = $1`, [s.ev]);
  const F = await member();
  await as("authenticated", F.id);
  eq(await cnt(`select count(*) n from horsegpt.community_events() where id = $1`, [s.ev]), 0, "draft event listed");
  eq(await cnt(`select count(*) n from horsegpt.fan_judge_runs($1)`, [s.cls]), 0, "draft runs listed");
  eq(await cnt(`select count(*) n from horsegpt.fantasy_entries($1)`, [s.ev]), 0, "draft entries listed");
  await mustFail(`insert into horsegpt.community_fan_scores (class_id, entry_id, score) values ($1, $2, 70)`, [s.cls, s.entries[0]], /row-level security/);
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

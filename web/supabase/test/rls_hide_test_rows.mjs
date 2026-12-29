// Test accounts' rows never reach a real member or a signed-out visitor (migration 20261226152000). A test account and a real member each make
// the same things; then every table and every plain search is read as someone else, looking for the marked names.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_hide_test_rows.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();
const FAKE = "Zzmadeup", REAL = "Zzgenuine";
const KINDS = ["animals", "events", "posts", "profiles", "groups", "job_posts", "haul_posts", "booking_offers", "waiver_forms", "horsepages_listings", "corral_posts"];
const failures = [];
let passed = 0;
const check = (name, ok, more = "") => { if (ok) { passed++; console.log("ok   -", name); } else { failures.push(name); console.log("FAIL -", name, more); } };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [role ? JSON.stringify({ role, ...(uid ? { sub: uid } : {}) }) : ""]);
  if (role) await db.query(`set local role ${role}`);
}
async function member(last) {
  await as(null);
  const email = `${randomUUID()}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Pat", last_name: last, residence_state: "UT", is_18_plus: true }]);
  return id;
}
/** Runs one statement; a refusal counts as seeing nothing. */
async function tryRows(sql, p = []) {
  await db.query("savepoint s");
  try { const r = (await db.query(sql, p)).rows; await db.query("release savepoint s"); return r; } catch (e) { await db.query("rollback to savepoint s"); return e; }
}
async function make(owner, mark) {
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Org', 'approved')`, [owner]);
  const slug = () => `${mark.toLowerCase()}-${randomUUID().slice(0, 8)}`;
  const made = {
    animals: [`insert into horsegpt.animals (owner_id, name) values ($1, $2)`, [owner, `${mark} Horse`]],
    events: [`insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ($1, $2, $3, current_date, 'published')`, [owner, `${mark} Show`, slug()]],
    posts: [`insert into horsegpt.posts (author, body, audience) values ($1, $2, 'everyone')`, [owner, `${mark} post`]],
    profiles: [`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', $2, $3)`, [owner, `${mark} Farm`, slug()]],
    groups: [`insert into horsegpt.groups (owner_id, name, slug) values ($1, $2, $3)`, [owner, `${mark} Group`, slug()]],
    job_posts: [`insert into horsegpt.job_posts (poster_id, title, kind, state, description, expires_on) values ($1, $2, 'full_time', 'UT', $2 || ' needs a groom for the season', current_date + 30)`, [owner, `${mark} Job`]],
    haul_posts: [`insert into horsegpt.haul_posts (created_by, kind, from_city, from_state, to_city, to_state, leave_on, spaces, notes) values ($1, 'have_room', 'Lehi', 'UT', 'Reno', 'NV', current_date + 5, 2, $2)`, [owner, `${mark} haul`]],
    booking_offers: [`select horsegpt.booking_offer_save(null, 'lesson', $1, null, null, 60, 2, 5000, $2::jsonb, 'America/Denver', true, null)`, [`${mark} Lesson`, JSON.stringify([0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, start: "09:00", end: "12:00" })))]],
    waiver_forms: [`insert into horsegpt.waiver_forms (profile_id, title, body, created_by) select id, $2, 'Riding is risky and I accept that.', $1 from horsegpt.profiles where owner_id = $1 limit 1`, [owner, `${mark} Waiver`]],
  };
  // The app has no way left to make these two, so the database makes them itself.
  const old = {
    horsepages_listings: [`insert into horsegpt.horsepages_listings (owner_id, entity_uuid, title, claim_status) values ($1, gen_random_uuid(), $2, 'claimed')`, [owner, `${mark} HorsePage`]],
    corral_posts: [`insert into horsegpt.corral_posts (author_id, body, visibility) values ($1, $2, 'public')`, [owner, `${mark} corral post`]],
  };
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: owner, role: "authenticated" })]);
  const worked = [];
  for (const [table, [sql, p]] of Object.entries(made)) { const r = await tryRows(sql, p); if (Array.isArray(r)) worked.push(table); else console.log(`       (${table}: ${r.message})`); }
  await as(null);
  for (const [table, [sql, p]] of Object.entries(old)) { const r = await tryRows(sql, p); if (Array.isArray(r)) worked.push(table); else console.log(`       (${table}: ${r.message})`); }
  await db.query(`update horsegpt.animals set audience = 'public' where owner_id = $1`, [owner]);
  await db.query(`update horsegpt.profiles set audience = 'public' where owner_id = $1`, [owner]);
  return worked;
}
/** Every table (the columns this person may read), every search that takes one piece of text and every list that needs nothing, read by whoever is signed in now. */
async function seen(mark, tables, searches, lists = []) {
  const at = [];
  for (const t of tables) {
    const { cols } = await one(`select string_agg(quote_ident(attname) || '::text', ', ') cols from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped
      and has_column_privilege(attrelid, attnum, 'select')`, [`horsegpt.${t}`]);
    if (!cols) continue;
    const r = await tryRows(`select 1 from horsegpt.${t} where concat_ws(' ', ${cols}) ilike $1 limit 1`, [`%${mark}%`]); if (Array.isArray(r) && r.length) at.push(t);
  }
  for (const f of searches) { const r = await tryRows(`select 1 from horsegpt.${f}($1) x where x::text ilike $2 limit 1`, [mark, `%${mark}%`]); if (Array.isArray(r) && r.length) at.push(`${f}()`); }
  for (const f of lists) { const r = await tryRows(`select 1 from horsegpt.${f}() x where x::text ilike $1 limit 1`, [`%${mark}%`]); if (Array.isArray(r) && r.length) at.push(`${f}() list`); }
  return at;
}

await db.query("begin");
try {
  const [fake, real, viewer, tester, admin] = [await member(`${FAKE}person`), await member(`${REAL}person`), await member("Viewer"), await member("Tester"), await member("Boss")];
  await as(null);
  await db.query(`update horsegpt.accounts set is_test = true where user_id = any($1)`, [[fake, tester]]);
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [admin]);
  const made = await make(fake, FAKE);
  await make(real, REAL);
  check("the test account could make a horse, a show, a post, a page, a group, a job, a haul, a lesson, a waiver, a HorsePage and a corral post", made.length === 11, made.join());
  const tables = (await db.query(`select quote_ident(tablename) t from pg_tables where schemaname = 'horsegpt' and tablename not in ('audit_log') order by 1`)).rows.map((r) => r.t);
  const searches = (await db.query(`select quote_ident(p.proname) f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'horsegpt' and p.provolatile = 's' and p.pronargs - p.pronargdefaults <= 1 and p.proargtypes[0] = 'text'::regtype and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('authenticated', p.oid, 'execute') group by 1 order by 1`)).rows.map((r) => r.f);
  const lists = (await db.query(`select quote_ident(p.proname) f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'horsegpt' and p.provolatile = 's' and p.proretset and p.pronargs = p.pronargdefaults and has_function_privilege('authenticated', p.oid, 'execute') group by 1 order by 1`)).rows.map((r) => r.f);
  const offerOf = async (owner) => (await one(`select id from horsegpt.booking_offers where owner_id = $1`, [owner])).id;
  const [fakeOffer, realOffer] = [await offerOf(fake), await offerOf(real)];
  const corral = async (mark) => (await db.query(`select 1 from horsegpt.corral_feed(20) p where p.body ilike $1`, [`%${mark}%`])).rows.length;
  const pages = async (mark) => (await db.query(`select 1 from horsegpt.horsepages_search($1)`, [mark])).rows.length;
  await as("authenticated", viewer);
  check("a member's page search and corral list skip a test account and show a real member", (await pages(FAKE)) + (await corral(FAKE)) === 0 && (await pages(REAL)) === 1 && (await corral(REAL)) === 1);
  const [leaks, normal] = [await seen(FAKE, tables, searches, lists), await seen(REAL, tables, searches, lists)];
  check("a real member never meets a test account's rows, on any table or search", leaks.length === 0, leaks.join(", "));
  check(`a real member still sees another real member's rows (${normal.join(", ")})`, [...KINDS, "job_list() list", "booking_offers_open() list"].every((t) => normal.includes(t)), normal.join(", "));
  const slots = async (id) => (await db.query(`select * from horsegpt.booking_open_slots($1, current_date + 1, 7)`, [id])).rows.length;
  check("a test account's lesson shows no open times to a real member; a real one does", (await slots(fakeOffer)) === 0 && (await slots(realOffer)) > 0);
  await as("anon");
  check("so do they for someone signed out", (await pages(FAKE)) + (await corral(FAKE)) === 0 && (await pages(REAL)) === 1 && (await corral(REAL)) === 1);
  const out = await seen(FAKE, tables, []);
  check("someone signed out never meets them either", out.length === 0, out.join(", "));
  const pub = await seen(REAL, tables, []);
  check("someone signed out still sees real public pages and horses", pub.includes("animals") && pub.includes("profiles"), pub.join(", "));
  for (const [who, id] of [["another test account", tester], ["an admin", admin], ["the test account itself", fake]]) {
    await as("authenticated", id);
    const all = await seen(FAKE, KINDS, []);
    check(`${who} still sees them`, all.length === KINDS.length, all.join(", "));
  }

  // What real members share stays, even when a test account typed it first.
  const RACE = `insert into horsegpt.race_cards (track, race_date, race_no) values ('Shared Downs', current_date + 1, 5)`;
  await as("authenticated", fake);
  await db.query(RACE);
  await as(null);
  const card = (await one(`select id from horsegpt.race_cards where track = 'Shared Downs'`)).id;
  const horse = (await one(`insert into horsegpt.race_entries (card_id, program_no, horse_name) values ($1, '1', 'Runner') returning id`, [card])).id;
  await as("authenticated", viewer);
  const again = await tryRows(RACE), pick = await tryRows(`insert into horsegpt.race_picks (card_id, win_entry) values ($1, $2) returning id`, [card, horse]);
  check("a race a test account added first can be opened and picked by a member, who is told it is already there",
    (await tryRows(`select 1 from horsegpt.race_cards where id = $1`, [card])).length === 1 && again.constraint === "race_cards_unique_idx" && pick.length === 1, `${again.message} ${pick.message ?? ""}`);
  await as("authenticated", fake);
  await tryRows(`insert into horsegpt.race_picks (card_id, win_entry) values ($1, $2)`, [card, horse]);
  await as(null);
  await db.query(`update horsegpt.race_cards set status = 'official' where id = $1`, [card]);
  await as("authenticated", viewer);
  check("the member's own pick stays on the leaderboard", (await tryRows(`select 1 from horsegpt.race_leaderboard_rows(90) where card_id = $1 and is_me`, [card])).length === 1);
  check("the test account's pick in it stays hidden", (await tryRows(`select user_id from horsegpt.race_picks where card_id = $1`, [card])).every((r) => r.user_id === viewer));

  await as(null);
  const pageOf = async (owner) => (await one(`select id from horsegpt.profiles where owner_id = $1 limit 1`, [owner])).id;
  const waiver = async (page, by) => (await one(`insert into horsegpt.waiver_forms (profile_id, title, body, created_by) values ($1, 'Shared waiver', 'Riding is risky and I accept that.', $2) returning id`, [page, by])).id;
  const [realPage, fakePage] = [await pageOf(real), await pageOf(fake)];
  const [realBarn, fakeBarn] = [await waiver(realPage, fake), await waiver(fakePage, real)];
  // A page nobody else may open, so the rule can't lean on what this person sees of the page.
  await db.query(`update horsegpt.profiles set audience = 'owner' where id = any($1)`, [[realPage, fakePage]]);
  const opens = async (role, id, form) => { await as(role, id); const r = await tryRows(`select 1 from horsegpt.waiver_forms where id = $1`, [form]); return Array.isArray(r) ? r.length : 0; };
  check("a real barn's waiver written by a test account opens for the barn's owner and for a member", (await opens("authenticated", real, realBarn)) === 1 && (await opens("authenticated", viewer, realBarn)) === 1);
  check("a test account's barn waiver stays hidden, whoever wrote it, and opens for its owner", (await opens("authenticated", viewer, fakeBarn)) === 0 && (await opens("anon", null, fakeBarn)) === 0 && (await opens("authenticated", fake, fakeBarn)) === 1);

  // A real member's group with a test account in it, active and busy, and another one asking to join.
  await as(null);
  const g = await one(`select id, slug from horsegpt.groups where owner_id = $1`, [real]);
  await db.query(`update horsegpt.groups set visibility = 'members' where id = $1`, [g.id]);
  await db.query(`insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values ($1, $2, 'member', 'active', now()), ($1, $3, 'member', 'active', now()), ($1, $4, 'member', 'requested', null), ($1, $5, 'owner', 'active', now())`, [g.id, fake, viewer, tester, real]);
  const write = async (who, times) => {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: who, role: "authenticated" })]);
    for (let i = 0; i < times; i++) {
      const id = randomUUID();
      await db.query(`select horsegpt.post_write($1)`, [{ id, body: "Trail ride notes", audience: "group", ref: g.id }]);
      await db.query(`insert into horsegpt.post_comments (post_id, author, body) values ($1, $2, 'Good ride')`, [id, who]);
    }
    await as(null);
  };
  await write(fake, 6); await write(viewer, 3);
  await db.query(`insert into horsegpt.group_posts (group_id, author, body) values ($1, $2, 'Old board note')`, [g.id, fake]);
  await db.query(`update horsegpt.posts set state = 'live' where group_id = $1`, [g.id]);
  await db.query(`update horsegpt.system_settings set value = '1' where key = 'group_top_shown'`);
  const groupSeen = async (who) => {
    await as("authenticated", who);
    const { member_count: page, pending_requests: asking } = await one(`select * from horsegpt.group_page($1)`, [g.slug]);
    const found = (await one(`select member_count n from horsegpt.group_search($1) where id = $2`, [REAL, g.id])).n;
    const mine = (await one(`select member_count n from horsegpt.my_groups() where id = $1`, [g.id]))?.n;
    const badges = (await db.query(`select user_id, badge from horsegpt.group_badges($1)`, [g.id])).rows;
    const rows = (await db.query(`select user_id from horsegpt.group_members where group_id = $1`, [g.id])).rows.map((r) => r.user_id);
    const n = (await tryRows(`select horsegpt.group_numbers($1) n`, [g.id]))[0]?.n;
    return { page, asking, found, mine, top: badges.filter((b) => b.badge === "top").map((b) => b.user_id).join(), fakeBadges: badges.filter((b) => b.user_id === fake).length, fakeRows: rows.filter((u) => u === fake || u === tester).length, rows: rows.length, n };
  };
  const [boss, plain, inside] = [await groupSeen(real), await groupSeen(viewer), await groupSeen(fake)];
  check("a group's member count skips a test account on its page, in the search and in My groups", [boss, plain].every((s) => s.page === 2 && s.found === 2 && s.mine === 2), JSON.stringify([boss, plain]));
  check("a test account's wish to join isn't counted for the group's owner", boss.asking === 0, String(boss.asking));
  check("a test account has no badge and takes nobody's Posts a lot place", [boss, plain].every((s) => s.fakeBadges === 0 && s.top === viewer), JSON.stringify([boss, plain]));
  check("the owner's numbers leave out what a test account did", Object.entries({ members: 2, joined: 2, posts: 3, comments: 3, active: 1 }).every(([k, v]) => boss.n?.[k] === v), JSON.stringify(boss.n));
  check("the owner can't read a test account's membership from the table either, and still reads the real ones", boss.fakeRows === 0 && boss.rows === 2 && plain.fakeRows === 0 && plain.rows === 2, JSON.stringify([boss, plain]));
  check("the test account itself still sees itself counted", inside.page === 3 && inside.found === 3 && inside.mine === 3 && inside.top === fake && inside.rows === 3, JSON.stringify(inside));
  await as("authenticated", admin);
  const asAdmin = [(await one(`select member_count n from horsegpt.group_page($1)`, [g.slug]))?.n, (await db.query(`select 1 from horsegpt.group_members where group_id = $1`, [g.id])).rows.length];
  check("an admin still sees them all", asAdmin.join() === "3,4", asAdmin.join());
  await as(null);
  const other = (await one(`insert into horsegpt.groups (owner_id, name, slug) values ($1, $2, $3) returning id`, [real, `${REAL} Quiet Group`, `quiet-${randomUUID().slice(0, 8)}`])).id;
  await db.query(`update horsegpt.groups set visibility = 'members' where id = $1`, [other]);
  const crowd = []; for (let i = 0; i < 4; i++) crowd.push(await member("Crowd"));
  await as(null);
  await db.query(`update horsegpt.accounts set is_test = true where user_id = any($1)`, [crowd]);
  await db.query(`insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) select $1, u, 'member', 'active', now() from unnest($2::uuid[]) u`, [other, crowd]);
  await as("authenticated", viewer);
  const order = (await db.query(`select id from horsegpt.group_search($1)`, [REAL])).rows.map((r) => r.id);
  check("test accounts don't lift a group in the search", order.indexOf(g.id) === 0 && order.includes(other), order.join());
} catch (e) { failures.push("crashed"); console.log("FAIL -", e.message); } finally { await db.query("rollback"); }
await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);

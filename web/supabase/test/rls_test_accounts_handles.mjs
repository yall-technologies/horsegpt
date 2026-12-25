// Test accounts hidden from members, public member handles, wiki subject dedupe
// (migrations 20261217134000, 20261217135000, 20261217136000). Run AS the signed-in role, never as the owner.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_test_accounts_handles.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { readPhoto } from "./harness/read-photo.mjs";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); if (process.env.DEBUG) console.log(e.stack); }
  finally { await db.query("rollback"); }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() { await db.query("reset role"); await db.query(`select set_config('request.jwt.claims', '', true)`); }
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const birthDate = (age) => { const d = new Date(); d.setFullYear(d.getFullYear() - age); d.setDate(d.getDate() - 20); return d.toISOString().slice(0, 10); };
async function member(extra = {}, email = `${randomUUID()}@example.test`) {
  await asOwner();
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Pat", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra }]);
  return id;
}
const testMember = () => member({}, `admin+hgtest-barrel-${randomUUID().slice(0, 6)}@yallsai.com`);
async function admin() { const id = await member(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; }
async function follow(a, b) { await as("authenticated", a); await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [b]); }
async function ad(seller, title) {
  await asOwner();
  await readPhoto(db, `${seller}/x.jpg`);
  // Sellers in these tests have a confirmed cell, which a high-price ad needs.
  await db.query(`update auth.users set phone = $2, phone_confirmed_at = now() where id = $1`, [seller, `1801${String(Math.floor(Math.random() * 9_000_000) + 1_000_000)}`]);
  await as("authenticated", seller);
  const photos = JSON.stringify([{ path: `${seller}/x.jpg` }]);
  return (await one(`insert into horsegpt.listings (kind, status, title, price_cents, breed, photos) values ('horse_sale', 'active', $1, 1200000, 'Quarter Horse', $2) returning id`, [title, photos])).id;
}

// ---------------------------------------------------------------------------
// 1. test accounts
// ---------------------------------------------------------------------------
await check("an hgtest- email is flagged as a test account on sign-up; an ordinary one is not", async () => {
  const t = await testMember(); const m = await member();
  await asOwner();
  assert((await one(`select is_test from horsegpt.accounts where user_id = $1`, [t])).is_test === true, "hgtest not flagged");
  assert((await one(`select is_test from horsegpt.accounts where user_id = $1`, [m])).is_test === false, "real member flagged");
  await as("authenticated", m);
  await db.query("savepoint s");
  let failed = false;
  try { await db.query(`update horsegpt.accounts set is_test = true where user_id = $1`, [m]); } catch { failed = true; }
  assert(failed || (await one(`select is_test from horsegpt.accounts where user_id = $1`, [m])).is_test === false, "member could flag themselves");
});

await check("a test account's ad is hidden from members (search, direct read, by id) but shown to itself, admins and other test accounts", async () => {
  const t = await testMember(); const t2 = await testMember(); const buyer = await member(); const adm = await admin(); const seller = await member();
  const testAd = await ad(t, "TEST Proof Heel Horse");
  const realAd = await ad(seller, "Real sorrel mare");
  await as("authenticated", buyer);
  const found = (await rows(`select id from horsegpt.market_search(p_q := 'Proof Heel')`)).concat(await rows(`select id from horsegpt.market_search(p_q := 'Real sorrel')`)).map((r) => r.id);
  assert(found.includes(realAd) && !found.includes(testAd), `member search saw ${found.length} ads, test ad visible=${found.includes(testAd)}`);
  assert((await rows(`select id from horsegpt.listings where id = $1`, [testAd])).length === 0, "table read leaked the test ad");
  assert((await rows(`select * from horsegpt.market_listing($1)`, [testAd])).length === 0, "market_listing leaked the test ad");
  for (const who of [t, t2, adm]) {
    await as("authenticated", who);
    assert((await rows(`select id from horsegpt.market_search(p_q := 'Proof Heel')`)).some((r) => r.id === testAd), "test ad hidden from a viewer who should see it");
  }
  const lab = (await rows(`select seller_label from horsegpt.market_search(p_q := 'Proof Heel')`)).concat(await rows(`select seller_label from horsegpt.market_search(p_q := 'Real sorrel')`)).map((r) => r.seller_label);
  assert(lab.some((l) => l.startsWith("Test · ")), `test label missing: ${lab}`);
  await asOwner();
  for (const u of [t, seller]) {
    const { member_no, public_handle } = await one(`select member_no, public_handle from horsegpt.accounts where user_id = $1`, [u]);
    assert(lab.some((l) => l.endsWith(`Member ${public_handle.slice(0, 6).toUpperCase()}`)), `handle label missing for ${u}: ${lab}`);
    assert(!lab.includes(`Member ${member_no}`), `a member number is in a seller label: ${lab}`);
  }
});

// Online auctions (event_auction_lots) were cut from 20261216330000 (switched off until they ship): test them only when the table exists.
const HAS_AUCTIONS = (await one(`select to_regclass('horsegpt.event_auction_lots') is not null as x`)).x;
if (!HAS_AUCTIONS) console.log("skip - online auction lots are not in the migrations (switched off)");

await check("auctions, event auction lots, learn courses and notifications from test accounts are hidden from members", async () => {
  const t = await testMember(); const m = await member(); const adm = await admin();
  await as("authenticated", t);
  const a = (await one(`insert into horsegpt.auctions (title, starts_at, ends_at, status) values ('TEST Proof online sale', now(), now() + interval '2 days', 'live') returning id`)).id;
  const lot = HAS_AUCTIONS ? (await one(`insert into horsegpt.event_auction_lots (title, starting_cents, increment_cents, starts_at, ends_at) values ('TEST lot', 10000, 500, now(), now() + interval '2 days') returning id`)).id : null;
  await asOwner();
  const course = (await one(`insert into horsegpt.learn_courses (title, author_id, status, slug) values ('TEST paid course (not real)', $1, 'published', 'test-paid-course') returning id`, [t])).id;
  await db.query(`insert into horsegpt.notifications (user_id, category, kind, title, actor) values ($1, 'social', 'follow', 'Test P. joined', $2)`, [m, t]);
  await db.query(`insert into horsegpt.notifications (user_id, category, kind, title) values ($1, 'social', 'note', 'Plain note')`, [m]);
  await as("authenticated", m);
  assert((await rows(`select id from horsegpt.auctions where id = $1`, [a])).length === 0, "auction leaked");
  if (HAS_AUCTIONS) assert((await rows(`select id from horsegpt.event_auction_lots where id = $1`, [lot])).length === 0, "event auction lot leaked");
  assert((await rows(`select id from horsegpt.learn_courses where id = $1`, [course])).length === 0, "course leaked");
  assert((await rows(`select id from horsegpt.learn_courses_list()`)).every((r) => r.id !== course), "course list leaked");
  const n = (await rows(`select title from horsegpt.social_notifications()`)).map((r) => r.title);
  assert(n.includes("Plain note") && !n.includes("Test P. joined"), `notifications: ${n}`);
  await as("authenticated", adm);
  assert((await rows(`select id from horsegpt.auctions where id = $1`, [a])).length === 1, "admin lost the auction");
  assert((await rows(`select id from horsegpt.learn_courses where id = $1`, [course])).length === 1, "admin lost the course");
});

await check("test accounts are left out of member cards and member search", async () => {
  const t = await testMember(); const m = await member(); const adm = await admin();
  await as("authenticated", m);
  assert((await rows(`select * from horsegpt.member_card($1)`, [t])).length === 0, "member_card shows a test account");
  assert((await rows(`select * from horsegpt.member_handles($1)`, [[t]])).length === 0, "handle given for a test account");
  await as("authenticated", adm);
  assert((await rows(`select * from horsegpt.member_card($1)`, [t])).length === 1, "admin can't see the test account");
});

// ---------------------------------------------------------------------------
// 2. handles
// ---------------------------------------------------------------------------
await check("every member has a unique 12-character handle; members cannot change it", async () => {
  const a = await member(); const b = await member();
  await asOwner();
  const h = await rows(`select public_handle from horsegpt.accounts where user_id = any($1)`, [[a, b]]);
  assert(h.length === 2 && h[0].public_handle !== h[1].public_handle && h.every((r) => /^[a-z0-9]{12}$/.test(r.public_handle)), "bad handles");
  assert((await one(`select count(*)::int n from horsegpt.accounts where public_handle is null`)).n === 0, "null handle");
  await as("authenticated", a);
  await db.query("savepoint s");
  let failed = false;
  try { await db.query(`update horsegpt.accounts set public_handle = 'aaaaaaaaaaaa' where user_id = $1`, [a]); } catch { failed = true; }
  assert(failed, "member changed their own handle");
});

await check("a handle resolves to the member only for signed-in members; the member number does not resolve through the handle functions", async () => {
  const a = await member(); const b = await member();
  await asOwner();
  const { public_handle: ha, member_no: na } = await one(`select public_handle, member_no from horsegpt.accounts where user_id = $1`, [a]);
  await as("authenticated", b);
  assert((await one(`select horsegpt.member_by_handle($1) u`, [ha])).u === a, "handle did not resolve");
  assert((await one(`select horsegpt.member_by_handle($1) u`, [String(na)])).u === null, "member number resolved as a handle");
  assert((await one(`select horsegpt.member_by_handle($1) u`, [ha.toUpperCase()])).u === a, "handles are not case-folded");
  assert((await rows(`select * from horsegpt.member_handles($1)`, [[a, b]])).length === 2, "member_handles");
  await as("anon");
  await db.query("savepoint s");
  let denied = false;
  try { await db.query(`select horsegpt.member_by_handle($1)`, [ha]); } catch (e) { denied = /permission denied/.test(e.message); }
  assert(denied, "anon could call member_by_handle");
});

await check("coach member-number lookup still works for members (kept for now)", async () => {
  const a = await member(); const b = await member();
  await asOwner();
  const { member_no } = await one(`select member_no from horsegpt.accounts where user_id = $1`, [a]);
  await as("authenticated", b);
  assert((await one(`select horsegpt.member_lookup($1) u`, [member_no])).u === a, "member_lookup broke");
});

await check("MINORS-1: an under-18 member's card and handle are visible to other members like anyone else's", async () => {
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  const adult = await member();
  await as("authenticated", adult);
  assert((await rows(`select * from horsegpt.member_card($1)`, [teen])).length === 1, "minor card hidden from a member");
  assert((await rows(`select * from horsegpt.member_handles($1)`, [[teen]])).length === 1, "minor handle hidden");
  // Members can't read other people's accounts rows, so take the handle as the owner, then look it up as the adult.
  await asOwner();
  const { public_handle: teenHandle } = await one(`select public_handle from horsegpt.accounts where user_id = $1`, [teen]);
  await as("authenticated", adult);
  assert((await one(`select horsegpt.member_by_handle($1) u`, [teenHandle]))?.u === teen, "minor not found by handle");
});

if (HAS_AUCTIONS) await check("auction_contact gives the counterpart's handle, not only the number", async () => {
  const s = await member(); const w = await member();
  await as("authenticated", s);
  const lot = (await one(`insert into horsegpt.event_auction_lots (title, starting_cents, increment_cents, starts_at, ends_at) values ('Lot', 10000, 500, now(), now() + interval '2 days') returning id`)).id;
  await asOwner();
  await db.query(`select set_config('horsegpt.auction_internal', 'on', true)`);
  await db.query(`update horsegpt.event_auction_lots set result = 'sold', winner_id = $2, status = 'closed' where id = $1`, [lot, w]);
  const { public_handle } = await one(`select public_handle from horsegpt.accounts where user_id = $1`, [s]);
  await as("authenticated", w);
  const c = await one(`select * from horsegpt.auction_contact($1)`, [lot]);
  assert(c && c.handle === public_handle, `contact handle ${c && c.handle}`);
});

await check("old notification links /members/<number> are shown as the handle address, not the number", async () => {
  const m = await member(); const other = await member();
  await asOwner();
  const { member_no, public_handle } = await one(`select member_no, public_handle from horsegpt.accounts where user_id = $1`, [other]);
  await db.query(`insert into horsegpt.notifications (user_id, category, kind, title, link) values ($1, 'invites', 'invite_joined', 'Someone you invited joined HorseGPT', $2)`, [m, `/members/${member_no}`]);
  await as("authenticated", m);
  const n = (await rows(`select link, actor_member_no from horsegpt.social_notifications()`))[0];
  assert(n.link === `/members/${public_handle}`, `link ${n.link}`);
  assert(n.actor_member_no === null, "number still sent");
});

// ---------------------------------------------------------------------------
// 3. wiki: one spelling per subject
// ---------------------------------------------------------------------------
async function insertFact(ref, field, value, kind = "other") {
  await asOwner();
  return (await one(`insert into horsegpt.known_facts (subject_kind, subject_ref, field, value, trust_level, status, created_via)
                     values ($1, $2, $3, $4, 3, 'official', 'admin') returning id, subject_ref`, [kind, ref, field, value]));
}
await check("wiki: a second spelling (case or extra spaces) is stored under the existing spelling, so one page is listed", async () => {
  const m = await member();
  await insertFact("Cloverleaf barrel racing pattern", "description", "Three barrels in a triangle");
  const second = await insertFact("cloverleaf  Barrel racing  pattern", "origin", "Rodeo");
  assert(second.subject_ref === "Cloverleaf barrel racing pattern", `stored as ${second.subject_ref}`);
  await db.query(`select horsegpt.wiki_index_refresh()`);   // the /wiki list reads the index pg_cron refreshes every 10 min
  await as("authenticated", m);
  const list = await rows(`select * from horsegpt.wiki_subjects(null, 'cloverleaf')`);
  assert(list.length === 1 && list[0].facts === 2, `${list.length} pages, ${list[0] && list[0].facts} facts`);
});

await check("wiki: the merge moves old spellings onto the most used one and retires exact duplicates (never deletes)", async () => {
  const m = await member();
  await asOwner();
  await db.query(`select set_config('horsegpt.wiki_merge', 'on', true)`);   // let the test create the old twin spellings
  await insertFact("Cloverleaf barrel racing pattern", "description", "Three barrels");
  await insertFact("Cloverleaf barrel racing pattern", "origin", "Rodeo");
  // A third fact makes this spelling the clear "most used" one; with a 2-2 tie the winner depends on the
  // database's text sort (C locale vs en_US), so the test passed locally and failed in CI.
  await insertFact("Cloverleaf barrel racing pattern", "history", "Popular since the 1930s");
  const move = await insertFact("cloverleaf barrel racing pattern", "judging", "Fastest time wins");
  const dup = await insertFact("cloverleaf barrel racing pattern", "description", "three barrels");
  await db.query(`select set_config('horsegpt.wiki_merge', 'off', true)`);
  await db.query(`select horsegpt.wiki_index_refresh()`);   // the /wiki list reads the index pg_cron refreshes every 10 min
  await as("authenticated", m);
  assert((await rows(`select * from horsegpt.wiki_subjects(null, 'cloverleaf')`)).length === 1, "list should already show one page (grouped by normalised subject)");
  await asOwner();
  const sql = readFileSync(new URL("./fixtures/wiki_subject_dedupe_20261217.sql", import.meta.url), "utf8");
  await db.query(sql.match(/do \$\$[\s\S]*?end \$\$;/)[0]);
  const fm = await one(`select subject_ref from horsegpt.known_facts where id = $1`, [move.id]);
  assert(fm.subject_ref === "Cloverleaf barrel racing pattern", `moved fact is "${fm.subject_ref}"`);
  const fd = await one(`select status, subject_ref from horsegpt.known_facts where id = $1`, [dup.id]);
  assert(fd.status === "retired", `duplicate status ${fd.status}`);
  assert((await one(`select count(*)::int n from horsegpt.known_facts where lower(subject_ref) like 'cloverleaf%'`)).n === 5, "a fact was deleted");
  assert((await one(`select count(distinct subject_ref)::int n from horsegpt.known_facts where lower(subject_ref) like 'cloverleaf%' and status <> 'retired'`)).n === 1, "still two spellings");
  assert((await one(`select count(*)::int n from horsegpt.wiki_merge_log`)).n === 2, "merge log");
});

await db.end();
console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

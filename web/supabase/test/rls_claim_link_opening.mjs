// Opening a claim link: what the screen says, the open limit, and links a claim has used up (migration 20261223087800).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_claim_link_opening.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function as(uid) {
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ ...(uid && { sub: uid }), role: "authenticated" })]);
  await db.query("set local role authenticated");
}
async function refusal(sql, params) {
  await db.query("savepoint s");
  try { await db.query(sql, params); return null; }
  catch (e) { return e.message; }
  finally { await db.query("rollback to savepoint s"); }
}
async function member() {
  await asOwner();
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
const CLAIM = `select horsegpt.lane1_claim_bridge($1, null, 'friend_invite', null, $2) as id`;
const LINK = `select horsegpt.graph_claim_invite($1) as token`;
const owner = async (page) => (await one(`select owner_user_id as id from ident.things where thing_uuid = $1`, [page])).id;

async function page() {
  await asOwner();
  const id = randomUUID();
  await db.query(`insert into ident.things (thing_uuid, entity_type, home_table, home_key, claim_status, visibility) values ($1::uuid, 'organization', 'ident.things', $1::text, 'unclaimed', 'public')`, [id]);
  return id;
}
async function linkFrom(uid, target) {
  await as(uid);
  return (await one(LINK, [target])).token;
}
await check("the claim screen names the page, but never a private or a child's one", async () => {
  const [staff, rider, target] = [await admin(), await member(), await page()];
  await db.query("update ident.things set label = 'Sample Arena' where thing_uuid = $1", [target]);
  const token = await linkFrom(staff, target);
  const seen = async () => { await as(rider); return one("select page_name, state from horsegpt.claim_link_page($1)", [token]); };
  assert((await seen()).page_name === "Sample Arena", "no name");
  for (const change of ["visibility = 'private'", "visibility = 'public', is_minor = true"]) {
    await asOwner();
    await db.query(`update ident.things set ${change} where thing_uuid = $1`, [target]);
    const { page_name: name, state } = await seen();
    assert(name === null && state === "open", `${name}, ${state} with ${change}`);
  }
});

await check("after the claim the link says whose page it is: theirs, or closed for anyone else", async () => {
  const [staff, rider, other, target] = [await admin(), await member(), await member(), await page()];
  const token = await linkFrom(staff, target);
  const state = async (uid) => { await as(uid); return (await one("select state from horsegpt.claim_link_page($1)", [token])).state; };
  assert((await state(rider)) === "open", "not open at first");
  await db.query(CLAIM, [target, token]);
  assert((await state(rider)) === "mine", "still offered to the member who has it");
  assert((await state(other)) === "closed", "still offered to somebody else");
});

await check("a claim uses up the links made before it, so a page staff take back needs a new link", async () => {
  const [staff, rider, other, target] = [await admin(), await member(), await member(), await page()];
  const token = await linkFrom(staff, target);
  await asOwner();
  await db.query("update horsegpt.smart_links set created_at = now() - interval '1 hour' where target_entity_uuid = $1", [target]);
  await as(rider);
  await db.query(CLAIM, [target, token]);
  await asOwner();
  await db.query("update ident.things set owner_user_id = null, claim_status = 'unclaimed' where thing_uuid = $1", [target]);
  for (const uid of [rider, other]) {
    await as(uid);
    assert((await refusal(CLAIM, [target, token]))?.includes("HG_CLAIM_LINK"), "the old link still works");
    assert((await one("select state from horsegpt.claim_link_page($1)", [token])).state === "closed", "the old link is still offered");
  }
});

await check("a link the same member used the second time is used up too", async () => {
  const [staff, rider, target] = [await admin(), await member(), await page()];
  const takeBack = async () => {
    await asOwner();
    await db.query("update ident.things set owner_user_id = null, claim_status = 'unclaimed' where thing_uuid = $1", [target]);
  };
  for (const hours of [3, 1]) {
    const token = await linkFrom(staff, target);
    await asOwner();
    await db.query("update horsegpt.smart_links set created_at = now() - make_interval(hours => $1) where target_entity_uuid = $2", [hours, target]);
    await db.query("update horsegpt.profile_claim_binds set claimed_at = now() - interval '2 hours' where target_entity_uuid = $1", [target]);
    await as(rider);
    assert((await one(CLAIM, [target, token])).id, "a new link didn't work");
    await takeBack();
    await as(rider);
    assert((await refusal(CLAIM, [target, token]))?.includes("HG_CLAIM_LINK"), "the used link still works");
  }
});

await check("the open limit counts one opening once and each member alone", async () => {
  const [staff, rider, other, target] = [await admin(), await member(), await member(), await page()];
  const { n } = await one("select max_hits as n from horsegpt.rate_limit_rules where route_key = 'smart_link_open'");
  const token = await linkFrom(staff, target);
  // What the page does for one opening.
  const open = async () => {
    const { status } = await one("select status from horsegpt.resolve_smart_link($1)", [token]);
    if (status !== "ok") return status;
    await one("select horsegpt.smart_link_hint($1, $1, 'phone')", [token]);
    return (await one("select state from horsegpt.claim_link_page($1)", [token])).state;
  };
  await as(rider);
  for (let i = 0; i < n; i++) assert((await open()) === "open", `shut after ${i} openings`);
  assert((await open()) === "rate_limited", "no limit");
  await as(other);
  assert((await open()) === "open", "one member's openings shut out another");
});

await db.end();
console.log(`claim link opening: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

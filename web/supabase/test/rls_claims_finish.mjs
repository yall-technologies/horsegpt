// Claiming to the end: more than one page a member, and claims from the setup screen on the staff list (migration 20261223087900).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_claims_finish.mjs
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

const TAP = `select horsegpt.lane1_claim_horse($1, $2, $3) as answer`;
const tap = async (uid, horse, barn = null, token = null) => { await as(uid); return (await one(TAP, [horse, barn, token])).answer; };
const link = async (uid, target) => { await as(uid); return (await one(`select horsegpt.graph_claim_invite($1) as token`, [target])).token; };
const claimBy = async (uid, target, token) => { await as(uid); return (await one(`select horsegpt.lane1_claim_bridge($1, null, null, null, $2) as id`, [target, token])).id; };
const ownerOf = async (horse) => { await asOwner(); return (await one(`select owner_id as id from horsegpt.animals where id = $1`, [horse])).id; };
const decide = async (staff, claim, yes) => { await as(staff); await db.query(`select horsegpt.admin_decide_link_claim($1, $2, null)`, [claim, yes]); };

async function horse(keeper, sex = "mare", status = "unclaimed") {
  await asOwner();
  return (await one(`insert into horsegpt.animals (owner_id, name, sex, claim_status) values ($1, 'Test Horse', $2, $3) returning id`, [keeper, sex, status])).id;
}
async function waiting(target) {
  await asOwner();
  return (await db.query(`select id, claimant from horsegpt.link_claims where thing_uuid = $1 and status = 'pending'`, [target])).rows;
}

for (const sex of ["mare", "stallion"]) {
  await check(`a setup claim on a ${sex} we aren't sure of waits for staff, then can be finished`, async () => {
    const [rider, staff] = [await member(), await admin()];
    const id = await horse(staff, sex);
    assert((await tap(rider, id, "Dolly")) === "asked", "not asked");
    assert((await tap(rider, id, "Dolly")) === "asked", "a second tap failed");
    const [claim, ...more] = await waiting(id);
    assert(claim?.claimant === rider && !more.length, "staff don't have exactly one claim");
    assert((await ownerOf(id)) === staff, "it moved before staff looked");
    await decide(staff, claim.id, true);
    assert((await ownerOf(id)) === rider, "it isn't in their name");
    assert((await tap(rider, id)) === "claimed", "their own horse isn't theirs");
  });
}
await check("a member can finish claims on two horses and a page", async () => {
  const [rider, staff] = [await member(), await admin()];
  for (const id of [await horse(staff), await horse(staff)]) {
    const token = await link(staff, id);
    assert(await claimBy(rider, id, token), "no claim came back");
    assert(await claimBy(rider, id, token), "opening the link again failed");
    assert((await ownerOf(id)) === rider, "it isn't in their name");
  }
  const third = await horse(staff, "gelding");
  await tap(rider, third);
  await decide(staff, (await waiting(third))[0].id, true);
  assert((await ownerOf(third)) === rider, "the third isn't in their name");
  const joined = await one(`select count(*)::int n from horsegpt.profile_claim_binds where member_id = $1`, [rider]);
  const kept = await one(`select count(*)::int n from horsegpt.link_claims where claimant = $1 and status = 'approved'`, [rider]);
  assert(joined.n === 1 && kept.n === 2, "the claims aren't all kept");
});
await check("a staff link used on the setup screen claims at once, a stallion still waits", async () => {
  const [rider, staff] = [await member(), await admin()];
  const [mare, stud] = [await horse(staff), await horse(staff, "stallion")];
  assert((await tap(rider, mare, "Dolly", await link(staff, mare))) === "claimed", "not claimed");
  assert((await tap(rider, stud, null, await link(staff, stud))) === "asked", "a stallion was given");
  assert((await claimBy(rider, stud, await link(staff, stud))) === null && (await ownerOf(stud)) === staff, "a stallion was given by link");
});
await check("another member's horse is never offered to staff or handed on", async () => {
  const [rider, keeper] = [await member(), await member()];
  for (const status of ["claimed", "unclaimed"]) {
    const id = await horse(keeper, "mare", status);
    assert((await tap(rider, id)) === "held", `${status}: not held`);
    assert(!(await waiting(id)).length && (await ownerOf(id)) === keeper, `${status}: a claim was made`);
  }
});
await check("when two members ask for one horse, both hear what staff decided, once each", async () => {
  const [winner, other, staff] = [await member(), await member(), await admin()];
  const id = await horse(staff);
  await tap(winner, id);
  await tap(other, id);
  const claims = await waiting(id);
  await decide(staff, claims.find((c) => c.claimant === winner).id, true);
  await asOwner();
  const { rows } = await db.query(`select user_id, kind, body, ref_id from horsegpt.notifications where user_id = any($1) and ref_kind = 'link_claim'`, [[winner, other]]);
  const heard = (uid) => rows.filter((n) => n.user_id === uid);
  assert(heard(winner).length === 1 && heard(winner)[0].kind === "claim_approved", "the winner didn't get one yes");
  assert(heard(other).length === 1 && heard(other)[0].kind === "claim_rejected", "the other member didn't get one no");
  assert(heard(other)[0].body === "Another claim on this page was approved", "the no doesn't say why");
  assert(heard(other)[0].ref_id === claims.find((c) => c.claimant === other).id, "the no is about the wrong claim");
  assert(!(await waiting(id)).length && (await ownerOf(id)) === winner, "the horse isn't settled");
});
await check("a member sees only their own waiting claims", async () => {
  const [rider, other, staff] = [await member(), await member(), await admin()];
  const id = await horse(staff);
  await tap(rider, id);
  await as(other);
  assert((await one(`select count(*)::int n from horsegpt.link_claims`)).n === 0, "saw somebody else's");
});

await check("a horse staff take back isn't handed over again by one tap", async () => {
  const [rider, staff] = [await member(), await admin()];
  const id = await horse(staff);
  assert((await tap(rider, id, "Dolly", await link(staff, id))) === "claimed", "not claimed at first");
  await asOwner();
  await db.query("set local session_replication_role = replica");
  await db.query("update horsegpt.animals set owner_id = $2, claim_status = 'unclaimed' where id = $1", [id, staff]);
  await db.query("update ident.things set owner_user_id = $2, claim_status = 'unclaimed' where thing_uuid = $1", [id, staff]);
  await db.query("set local session_replication_role = origin");
  assert((await tap(rider, id, "Dolly")) === "asked", "it was handed over again");
  assert((await ownerOf(id)) === staff, "staff lost it");
});
await check("a member's own horse still marked unclaimed is theirs, not somebody else's", async () => {
  const rider = await member();
  const id = await horse(rider);
  assert((await tap(rider, id)) === "claimed", "not theirs");
  await asOwner();
  assert((await one("select claim_status s from horsegpt.animals where id = $1", [id])).s === "claimed", "still offered");
});
await check("pages given at once by staff links don't use up the day's claims, and the last one says why", async () => {
  const [rider, staff] = [await member(), await admin()];
  for (let i = 0; i < 6; i++) { const id = await horse(staff); await claimBy(rider, id, await link(staff, id)); }
  for (let i = 0; i < 5; i++) assert((await tap(rider, await horse(staff))) === "asked", `claim ${i + 1} refused`);
  const more = await horse(staff);
  await as(rider);
  assert((await refusal(TAP, [more, null, null]))?.includes("HG_LINK_CLAIMS_FULL"), "a sixth went through");
});

await db.end();
console.log(`claims finish: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

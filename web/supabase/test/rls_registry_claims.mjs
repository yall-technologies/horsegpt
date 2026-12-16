// Claim a horse or person page (registry_claims / registry_links, migration 20261217210000). Run AS the signed-in
// role ("authenticated" with a JWT subject), as anon, and as service_role. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_registry_claims.mjs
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
async function asService() {
  await as("service_role", null);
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
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
async function rows(sql, params = []) {
  return (await db.query(sql, params)).rows;
}
async function n(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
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
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  return signUp(await makeInvite(email), email);
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}

async function phoneOk(id) {
  await asOwner();
  await db.query(`update auth.users set phone = $2, phone_confirmed_at = now() where id = $1`, [id, "1801555" + String(Math.floor(Math.random() * 9000) + 1000)]);
}
const P = "aaaaaaaaaaaa", H = "bbbbbbbbbbbb";
async function claim(u, kind, slug, role, phone = false, email = false, onFile = 1, rec = null) {
  await asService();
  const r = await one(`select horsegpt.service_registry_claim($1, $2, $3, 'Test Name', $4, $5, $6, $7, $8, null) v`, [u, kind, slug, role, phone, email, onFile, rec]);
  return r.v;
}

await check("no confirmed phone: claim refused", async () => {
  const u = await member();
  await asService();
  await mustFail(`select horsegpt.service_registry_claim($1, 'person', $2, 'X', 'self', true, false, 1, null, null)`, [u, P], /PHONE_NOT_VERIFIED/);
});
await check("phone match with 1-3 contacts on file: person page linked at once", async () => {
  const u = await member(); await phoneOk(u);
  expect(await claim(u, "person", P, "self", true) === "approved", "should approve");
  await as("authenticated", u);
  const s = await one(`select * from horsegpt.registry_page_state('person', $1)`, [P]);
  expect(s.members.length === 1 && s.members[0].is_me, "member shows as linked");
  expect(!JSON.stringify(s).includes("1801555"), "no phone in page state");
});
await check("phone match but a shared line (5 contacts): waits for review", async () => {
  const u = await member(); await phoneOk(u);
  expect(await claim(u, "person", P, "self", true, false, 5) === "pending", "should wait");
});
await check("no match: waits; a second person claim on a held page waits too", async () => {
  const a = await member(); await phoneOk(a);
  const b = await member(); await phoneOk(b);
  expect(await claim(a, "person", P, "self", false) === "pending", "no match waits");
  const c = await member(); await phoneOk(c);
  expect(await claim(c, "person", "cccccccccccc", "self", true) === "approved", "c gets own page");
  expect(await claim(b, "person", "cccccccccccc", "self", true) === "pending", "held page waits even with a match");
});
await check("horse: records match (holds the owner's page) links at once; next owner needs the owner's yes", async () => {
  const a = await member(); await phoneOk(a);
  const b = await member(); await phoneOk(b);
  expect(await claim(a, "horse", H, "owner", false, false, 0, "owner") === "approved", "record match approves");
  expect(await claim(b, "horse", H, "owner", true) === "pending", "co-owner waits");
  await as("authenticated", a);
  const s = await one(`select * from horsegpt.registry_page_state('horse', $1)`, [H]);
  expect(s.can_decide && s.pending.length === 1, "owner sees the waiting claim");
  await db.query(`select horsegpt.registry_decide_claim($1, 'approve', null)`, [s.pending[0].id]);
  await asOwner();
  expect(await n(`select count(*) n from horsegpt.registry_links where kind='horse' and slug=$1 and status='active'`, [H]) === 2, "two owners");
});
await check("claimant can't approve their own claim; stranger can't decide; admin can", async () => {
  const a = await member(); await phoneOk(a);
  const x = await member();
  const ad = await admin();
  await claim(a, "horse", H, "rider", false);
  await asOwner();
  const id = (await one(`select id from horsegpt.registry_claims where claimant = $1`, [a])).id;
  await as("authenticated", a);
  await mustFail(`select horsegpt.registry_decide_claim($1, 'approve', null)`, [id], /admin or the horse/);
  await as("authenticated", x);
  await mustFail(`select horsegpt.registry_decide_claim($1, 'approve', null)`, [id], /admin or the horse/);
  await as("authenticated", ad);
  await db.query(`select horsegpt.registry_decide_claim($1, 'reject', 'not enough proof')`, [id]);
  await asOwner();
  expect((await one(`select status from horsegpt.registry_claims where id = $1`, [id])).status === "rejected", "rejected");
});
await check("members can't call the server door or write the tables; anon sees nothing", async () => {
  const a = await member(); await phoneOk(a);
  await as("authenticated", a);
  await mustFail(`select horsegpt.service_registry_claim($1, 'person', $2, 'X', 'self', true, false, 1, null, null)`, [a, P], /permission denied/);
  await mustFail(`insert into horsegpt.registry_links (kind, slug, page_name, user_id, role) values ('person', $2, 'X', $1, 'self')`, [a, P], /permission denied/);
  await as("anon", null);
  await mustFail(`select * from horsegpt.registry_page_state('person', $1)`, [P], /permission denied/);
});
await check("leave a page: link kept as removed, page frees up", async () => {
  const a = await member(); await phoneOk(a);
  await claim(a, "person", P, "self", true);
  await as("authenticated", a);
  const link = (await one(`select id from horsegpt.registry_my_links()`)).id;
  await db.query(`select horsegpt.registry_leave($1)`, [link]);
  await asOwner();
  expect((await one(`select status from horsegpt.registry_links where id = $1`, [link])).status === "removed", "kept as removed");
  const b = await member(); await phoneOk(b);
  expect(await claim(b, "person", P, "self", true) === "approved", "free again");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

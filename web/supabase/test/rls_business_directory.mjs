// Business directory: row-level security and function tests, run AS the signed-in role ("authenticated" with a JWT
// subject), as anon, and as service_role for the server-only functions. Each check is rolled back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_business_directory.mjs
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

async function phoneVerified(id, phone = "+15551234567") {
  await asOwner();
  await db.query(`update auth.users set phone = $2, phone_confirmed_at = now() where id = $1`, [id, phone]);
}
async function page(listing = "src-" + randomUUID().slice(0, 8)) {
  await asService();
  return (await one(`select horsegpt.service_directory_page($1, 'farm', 'Double M Stables', 'Dallas', 'TX', 'https://dm.example', array['Barrel racing']) id`, [listing])).id;
}

await check("page made from a listing is unclaimed, held by the admin, members can read it", async () => {
  const adm = await admin();
  const m = await member();
  const id = await page("L1");
  await asOwner();
  const p = await one(`select owner_id, claim_status, directory_ref, website, disciplines from horsegpt.profiles where id = $1`, [id]);
  expect(p.owner_id === adm && p.claim_status === "unclaimed" && p.directory_ref === "L1", JSON.stringify(p));
  await as("authenticated", m);
  expect((await n(`select count(*) n from horsegpt.profiles where id = $1`, [id])) === 1, "member cannot see page");
  const again = await page("L1");
  expect(again === id, "second call made a duplicate");
});

await check("members and anon cannot make directory pages or set directory_ref", async () => {
  await admin();
  const m = await member();
  await as("authenticated", m);
  await mustFail(`select horsegpt.service_directory_page('L2', 'farm', 'Fake Farm', null, null, null)`, [], /permission denied/);
  await mustFail(`insert into horsegpt.profiles (kind, slug, name, directory_ref) values ('farm', 'fake-farm-x', 'Fake', 'L2')`, [], /directory|permission|row-level/);
  await as("anon", null);
  await mustFail(`select horsegpt.service_directory_page('L2', 'farm', 'Fake Farm', null, null, null)`, [], /permission denied/);
});

await check("members cannot edit an unclaimed directory page", async () => {
  await admin();
  const m = await member();
  const id = await page();
  await as("authenticated", m);
  const r = await db.query(`update horsegpt.profiles set name = 'Hijacked' where id = $1`, [id]);
  expect(r.rowCount === 0, "update went through");
});

await check("claim with verified phone matching 1-3 listed numbers is approved at once", async () => {
  await admin();
  const m = await member();
  await phoneVerified(m);
  const id = await page();
  await asService();
  const r = await one(`select horsegpt.service_directory_claim($1, $2, true, 1) r`, [m, id]);
  expect(r.r === "approved", r.r);
  await asOwner();
  const p = await one(`select owner_id, claim_status from horsegpt.profiles where id = $1`, [id]);
  expect(p.owner_id === m && p.claim_status === "claimed", JSON.stringify(p));
});

await check("claim without a phone match, or with many listed numbers, waits for an admin", async () => {
  await admin();
  const m = await member(); await phoneVerified(m);
  const m2 = await member(); await phoneVerified(m2, "+15550000002");
  const a = await page(); const b = await page();
  await asService();
  expect((await one(`select horsegpt.service_directory_claim($1, $2, false, 2) r`, [m, a])).r === "pending", "no match approved");
  expect((await one(`select horsegpt.service_directory_claim($1, $2, true, 9) r`, [m2, b])).r === "pending", "9 numbers approved");
  await asOwner();
  expect((await one(`select claim_status from horsegpt.profiles where id = $1`, [a])).claim_status === "pending", "status");
});

await check("claim needs a confirmed phone", async () => {
  await admin();
  const m = await member();
  const id = await page();
  await asService();
  await mustFail(`select horsegpt.service_directory_claim($1, $2, true, 1)`, [m, id], /PHONE_NOT_VERIFIED/);
});

await check("members cannot call the claim function directly", async () => {
  await admin();
  const m = await member(); await phoneVerified(m);
  const id = await page();
  await as("authenticated", m);
  await mustFail(`select horsegpt.service_directory_claim($1, $2, true, 1)`, [m, id], /permission denied/);
});

await check("a claimed page cannot be claimed again", async () => {
  await admin();
  const m = await member(); await phoneVerified(m);
  const m2 = await member(); await phoneVerified(m2, "+15550000003");
  const id = await page();
  await asService();
  await one(`select horsegpt.service_directory_claim($1, $2, true, 1) r`, [m, id]);
  await mustFail(`select horsegpt.service_directory_claim($1, $2, true, 1)`, [m2, id], /ALREADY_CLAIMED/);
});

await check("claim invite: admin makes it, server reads listing, it is used once", async () => {
  const adm = await admin();
  const m = await member(); await phoneVerified(m);
  const id = await page("L9");
  await as("authenticated", adm);
  const code = (await one(`select horsegpt.admin_directory_invite('L9') c`)).c;
  expect(code && code.length === 36, "code");
  await asService();
  expect((await one(`select horsegpt.service_directory_invite_listing($1) l`, [code])).l === "L9", "listing");
  await one(`select horsegpt.service_directory_claim($1, $2, false, 0, $3) r`, [m, id, code]);
  expect((await one(`select horsegpt.service_directory_invite_listing($1) l`, [code])).l === null, "invite reusable");
  await as("authenticated", m);
  await mustFail(`select horsegpt.admin_directory_invite('L9')`, [], /Only an admin/);
  expect((await n(`select count(*) n from horsegpt.directory_claim_invites`)) === 0, "member reads invites");
});

await check("rider link waits for the business, owner says yes, page shows counts only", async () => {
  await admin();
  const owner = await member(); await phoneVerified(owner);
  const rider = await member();
  const other = await member();
  const id = await page();
  await as("authenticated", rider);
  const link = (await one(`select horsegpt.business_link_add($1, 'rides_for') id`, [id])).id;
  await as("authenticated", other);
  expect((await n(`select count(*) n from horsegpt.business_links`)) === 0, "other member sees links");
  await mustFail(`select horsegpt.business_link_respond($1, true)`, [link], /only the business/);
  await asService();
  await one(`select horsegpt.service_directory_claim($1, $2, true, 1)`, [owner, id]);
  await as("authenticated", owner);
  expect((await n(`select count(*) n from horsegpt.business_links where profile_id = $1`, [id])) === 1, "owner cannot see link");
  expect((await one(`select horsegpt.business_link_respond($1, true) r`, [link])).r === "active", "respond");
  await as("authenticated", other);
  const s = await rows(`select * from horsegpt.business_link_summary($1)`, [id]);
  const rides = s.find((r) => r.role === "rides_for");
  expect(Number(rides.confirmed) === 1 && rides.mine_status === null, JSON.stringify(rides));
  expect(Object.keys(rides).every((k) => ["role", "confirmed", "mine_status", "mine_id"].includes(k)), "summary leaks columns");
});

await check("rider can remove only their own link", async () => {
  await admin();
  const rider = await member(); const other = await member();
  const id = await page();
  await as("authenticated", rider);
  const link = (await one(`select horsegpt.business_link_add($1, 'boards_at') id`, [id])).id;
  await as("authenticated", other);
  await one(`select horsegpt.business_link_remove($1)`, [link]);
  await asOwner();
  expect((await n(`select count(*) n from horsegpt.business_links where id = $1`, [link])) === 1, "other removed it");
  await as("authenticated", rider);
  await one(`select horsegpt.business_link_remove($1)`, [link]);
  await asOwner();
  expect((await n(`select count(*) n from horsegpt.business_links where id = $1`, [link])) === 0, "not removed");
});

await check("horse tie to an unclaimed directory page stays pending", async () => {
  await admin();
  const m = await member();
  const id = await page();
  await as("authenticated", m);
  const a = (await one(`insert into horsegpt.animals (name) values ('Test Horse') returning id`)).id;
  const t = (await one(`select horsegpt.tie_add($1, 'lives_at', null, $2) id`, [a, id])).id;
  await asOwner();
  expect((await one(`select status from horsegpt.animal_ties where id = $1`, [t])).status === "pending", "tie not pending");
});

await check("directory_pages_for lists only member-visible pages, anon gets nothing", async () => {
  await admin();
  const m = await member();
  await page("LX");
  await as("authenticated", m);
  expect((await rows(`select * from horsegpt.directory_pages_for(array['LX','nope'])`)).length === 1, "lookup");
  await as("anon", null);
  await mustFail(`select * from horsegpt.directory_pages_for(array['LX'])`, [], /permission denied/);
});

await asOwner();
await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

// A seller can show buyers the horse page they proved they own (migration 20261224105000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ad_owner_proof.mjs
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
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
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

const SET = `select horsegpt.listing_owner_page_set($1, $2)`;
const PROOF = `select * from horsegpt.listing_owner_proof($1)`;
const slug = () => randomUUID().replaceAll("-", "").slice(0, 12);

async function ad(seller, kind = "horse_sale") {
  await asOwner();
  return (await one(`insert into horsegpt.listings (seller_id, kind, status, title, price_cents, photos) values ($1, $2, 'active', 'Bay gelding', 100, $3) returning id`,
    [seller, kind, JSON.stringify([{ path: `${seller}/1.jpg` }])])).id;
}
/** A claimed horse page, the way service_registry_claim and staff leave it. */
async function page(user, { role = "owner", proof = "review", note = "Looked at" } = {}) {
  await asOwner();
  const s = slug();
  const { id } = await one(`insert into horsegpt.registry_claims (kind, slug, page_name, claimant, role, proof_kind, proof_note, status) values ('horse', $1, 'Smart Test Horse', $2, $3, $4, $5, 'approved') returning id`,
    [s, user, role, proof, note]);
  await db.query(`insert into horsegpt.registry_links (kind, slug, page_name, user_id, role, claim_id) values ('horse', $1, 'Smart Test Horse', $2, $3, $4)`, [s, user, role, id]);
  return s;
}
const seen = async (uid, id) => { await as(uid); return one(PROOF, [id]); };

await check("a buyer sees the page the seller holds as owner and how it was checked, until the seller takes it off or loses it", async () => {
  const [seller, buyer] = [await member(), await member()];
  const [id, s] = [await ad(seller), await page(seller)];
  assert(!(await seen(buyer, id)), "nothing before the seller adds it");
  await as(seller);
  await db.query(SET, [id, s]);
  const p = await seen(buyer, id);
  assert(p.slug === s && p.page_name === "Smart Test Horse" && p.proof_kind === "review", JSON.stringify(p));
  await asOwner();
  await db.query(`update horsegpt.registry_links set status = 'removed' where slug = $1`, [s]);
  assert(!(await seen(buyer, id)), "gone once the page isn't theirs");
  await as(seller);
  await db.query(SET, [id, ""]);
  await asOwner();
  assert((await one(`select owner_page_slug p from horsegpt.listings where id = $1`, [id])).p === null, "taken off");
});

await check("nobody can show a page they don't hold as owner, or touch another member's ad, or write the field themselves", async () => {
  const [seller, other] = [await member(), await member()];
  const [id, theirs, trained] = [await ad(seller), await page(other), await page(seller, { role: "trainer" })];
  await as(seller);
  assert(/HG_NOT_OWNER/.test(await refusal(SET, [id, theirs])), "someone else's page");
  assert(/HG_NOT_OWNER/.test(await refusal(SET, [id, trained])), "a horse they only train");
  assert(/permission denied/.test(await refusal(`update horsegpt.listings set owner_page_slug = $2 where id = $1`, [id, theirs])), "direct write");
  await as(other);
  assert(/HG_NOT_FOUND/.test(await refusal(SET, [id, theirs])), "another member's ad");
  const saddle = await ad(seller, "tack");
  const mine = await page(seller);
  await as(seller);
  assert(/HG_NOT_FOUND/.test(await refusal(SET, [saddle, mine])), "not a horse");
});

await check("the proof doesn't move to another horse: a new title or horse takes it off, a new price doesn't", async () => {
  const [seller, buyer] = [await member(), await member()];
  const [id, s] = [await ad(seller), await page(seller)];
  await as(seller);
  await db.query(SET, [id, s]);
  await db.query(`update horsegpt.listings set price_cents = 200 where id = $1`, [id]);
  assert(await seen(buyer, id), "still there after a price change");
  await as(seller);
  await db.query(`update horsegpt.listings set title = 'Grey mare' where id = $1`, [id]);
  assert(!(await seen(buyer, id)), "gone after a new title");
});

await check("someone the records only name as breeder is told apart from an owner; signed-out visitors can't ask", async () => {
  const [seller, buyer] = [await member(), await member()];
  const NOTE = "Member holds the person page the records list as this horse's ";
  for (const [role, want] of [["breeder", "breeder_match"], ["owner", "record_match"], ["stallion owner", "record_match"]]) {
    const [id, s] = [await ad(seller), await page(seller, { proof: "record_match", note: NOTE + role })];
    await as(seller);
    await db.query(SET, [id, s]);
    assert((await seen(buyer, id)).proof_kind === want, `${role}: ${want}`);
  }
  await asOwner();
  await db.query("set local role anon");
  assert(/permission denied/.test(await refusal(PROOF, [randomUUID()])), "signed out");
});

await db.end();
console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

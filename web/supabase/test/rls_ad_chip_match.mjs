// A buyer checks a horse's microchip against its ad without ever seeing the number (migration 20261224143000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ad_chip_match.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";
import { readPhoto } from "./harness/read-photo.mjs";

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


async function horseAd(seller, chip, status = "active") {
  await asOwner();
  await readPhoto(db, `${seller}/1.jpg`);
  await as(seller);
  const animal = (await one(`insert into horsegpt.animals (owner_id, name) values ($1, 'Sample horse') returning id`, [seller])).id;
  if (chip) await db.query(`select horsegpt.animal_identifier_add($1, 'microchip', $2)`, [animal, chip]);
  return (await one(`insert into horsegpt.listings (kind, status, title, price_cents, animal_id, photos) values ('horse_sale', $1, 'Bay gelding', 100, $2, $3) returning id`,
    [status, animal, JSON.stringify([{ path: `${seller}/1.jpg` }])])).id;
}
const says = async (ad, chip) => (await one(`select horsegpt.listing_chip_check($1, $2) r`, [ad, chip])).r;
const has = async (ad) => (await one(`select horsegpt.listing_has_chip($1) r`, [ad])).r;

await check("a buyer learns match, another horse's chip, or no match, however the number is typed", async () => {
  const [seller, second, buyer] = [await member(), await member(), await member()];
  const ad = await horseAd(seller, "985 112 000 123 456");
  const bare = await horseAd(second, null);
  await horseAd(second, "985112000999999");
  await as(buyer);
  assert(await has(ad) === true && await has(bare) === false, "on file is wrong");
  assert(await says(ad, "985-112-000-123-456") === "match", "match");
  assert(await says(ad, "985112000999999") === "other", "another horse's chip");
  assert(await says(ad, "985112000000000") === "no_match" && await says(bare, "985112000000000") === "no_match", "no match");
});

await check("a part number is refused, a draft or signed-out visitor gets nothing, and the number can't be read", async () => {
  const [seller, buyer] = [await member(), await member()];
  const ad = await horseAd(seller, "985112000123456");
  const draft = await horseAd(seller, "985112000123457", "draft");
  await as(buyer);
  for (const part of ["", "3456", "98511200"]) assert(/HG_BAD_CHIP/.test(await refusal(`select horsegpt.listing_chip_check($1, $2)`, [ad, part]) ?? ""), `took "${part}"`);
  assert(await has(draft) === false && /HG_NOT_FOUND/.test(await refusal(`select horsegpt.listing_chip_check($1, '985112000123457')`, [draft]) ?? ""), "a draft answers");
  const animal = (await one(`select animal_id a from horsegpt.listings where id = $1`, [ad])).a;
  assert((await db.query(`select 1 from horsegpt.animal_identifiers($1) where kind = 'microchip'`, [animal])).rowCount === 0, "the number is readable");
  await asOwner();
  await db.query("set local role anon");
  assert(/permission denied/.test(await refusal(`select horsegpt.listing_has_chip($1)`, [ad]) ?? ""), "signed-out visitors get an answer");
});

await db.end();
console.log(`ad chip match: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

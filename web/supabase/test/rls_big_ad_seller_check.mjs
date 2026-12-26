// High-price ads: how many go live a day, and the confirmed cell Admin can ask for (migration 20261224134000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_big_ad_seller_check.mjs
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

const POST = `insert into horsegpt.listings (kind, status, title, price_cents, price_mode) values ('tack', $1, 'Show saddle', $2, $3) returning id`;
const LINE = 250000;
async function confirmCell(id) {
  await asOwner();
  const phone = `1801555${String(Math.floor(Math.random() * 9000) + 1000)}`;
  await db.query(`update auth.users set phone = $2, phone_confirmed_at = now() where id = $1`, [id, phone]);
}

const askForCell = async () => { await asOwner(); await db.query(`update horsegpt.system_settings set value = '"on"' where key = 'big_ad_needs_cell'`); };

await check("the cell check starts off: with no confirmed cell a high-price ad goes live, up to the day's limit", async () => {
  await as(await member());
  for (const [price, mode] of [[LINE * 18, "fixed"], [LINE + 1, "obo"], [null, "call"]]) await db.query(POST, ["active", price, mode]);
  assert(/HG_BIG_AD_LIMIT/.test(await refusal(POST, ["active", LINE + 1, "fixed"]) ?? ""), "a fourth went live");
});

await check("once Admin asks for a cell, with none confirmed: a draft or an ad at the line is fine, over it or call for price is refused", async () => {
  const seller = await member();
  await askForCell();
  await as(seller);
  await db.query(POST, ["active", LINE, "fixed"]);
  await db.query(POST, ["draft", LINE + 1, "fixed"]);
  assert(/HG_SELLER_CHECK/.test(await refusal(POST, ["active", LINE + 1, "fixed"]) ?? ""), "over the line went live");
  assert(/HG_SELLER_CHECK/.test(await refusal(POST, ["active", null, "call"]) ?? ""), "call for price went live");
  for (const mode of ["fixed", "obo", "auction", "adoption_fee"])
    assert(/HG_SELLER_CHECK/.test(await refusal(POST, ["active", null, mode]) ?? ""), `${mode} with no price went live`);
  await db.query(POST, ["active", null, "free"]);
});

await check("old drafts count on the day they go live, and a member can't clear or write that day", async () => {
  const seller = await member();
  await confirmCell(seller);
  await as(seller);
  const drafts = [];
  for (let i = 0; i < 5; i++) drafts.push((await one(POST, ["draft", LINE * 2, "fixed"])).id);
  await asOwner();
  await db.query(`update horsegpt.listings set created_at = now() - interval '3 days' where seller_id = $1`, [seller]);
  await as(seller);
  const publish = (id) => refusal(`update horsegpt.listings set status = 'active' where id = $1`, [id]);
  for (const id of drafts.slice(0, 3)) await db.query(`update horsegpt.listings set status = 'active' where id = $1`, [id]);
  assert(/HG_BIG_AD_LIMIT/.test(await publish(drafts[3]) ?? ""), "a fourth old draft went live");
  assert(/permission denied/.test(await refusal(`update horsegpt.listings set big_live_at = null`) ?? ""), "a member cleared the day");
  await db.query(`update horsegpt.listings set status = 'withdrawn' where id = $1`, [drafts[0]]);
  assert(/HG_BIG_AD_LIMIT/.test(await publish(drafts[3]) ?? ""), "taking one down made room");
});

await check("no way around it: publishing a draft or raising a live price is checked too", async () => {
  const seller = await member();
  await askForCell();
  await as(seller);
  const draft = (await one(POST, ["draft", LINE + 1, "fixed"])).id;
  const live = (await one(POST, ["active", LINE, "fixed"])).id;
  assert(/HG_SELLER_CHECK/.test(await refusal(`update horsegpt.listings set status = 'active' where id = $1`, [draft]) ?? ""), "the draft went live");
  assert(/HG_SELLER_CHECK/.test(await refusal(`update horsegpt.listings set price_cents = $2 where id = $1`, [live, LINE * 4]) ?? ""), "the price went up");
  assert(/permission denied/.test(await refusal(`select horsegpt.listing_is_big(1, 'fixed')`) ?? ""), "the helper is open");
});

await check("with a confirmed cell it goes live, up to the day's limit in Admin; an ad already live can still be edited", async () => {
  const seller = await member();
  await confirmCell(seller);
  await askForCell();
  await db.query(`update horsegpt.system_settings set value = '2' where key = 'big_ads_per_day'`);
  await as(seller);
  const first = (await one(POST, ["active", LINE * 2, "fixed"])).id;
  await db.query(POST, ["active", LINE * 2, "fixed"]);
  assert(/HG_BIG_AD_LIMIT/.test(await refusal(POST, ["active", LINE * 2, "fixed"]) ?? ""), "a third went live");
  await asOwner();
  await db.query(`update auth.users set phone_confirmed_at = null where id = $1`, [seller]);
  await as(seller);
  assert(await refusal(`update horsegpt.listings set title = 'Better words', price_cents = $2 where id = $1`, [first, LINE + 5]) === null, "a live ad couldn't be edited down");
});

await db.end();
console.log(`big ad seller check: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

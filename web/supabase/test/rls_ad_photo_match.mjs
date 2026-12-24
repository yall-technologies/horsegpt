// An ad with a photo from another member's live ad waits for staff (migration 20261224101000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_ad_photo_match.mjs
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


const PRINT = "0110".repeat(64);
const near = (n) => [...PRINT].map((c, i) => (i < n ? (c === "1" ? "0" : "1") : c)).join("");
const ad = (id, path, status = "active") => `insert into horsegpt.listings (id, kind, status, title, price_cents, price_mode, photos)
  values ('${id}', 'horse_sale', '${status}', 'Bay gelding', 100, 'fixed', '[{"path":"${path}"}]')`;
async function photo(uid, bits, plain = false) {
  await asOwner();
  const id = randomUUID();
  const path = `${uid}/${id}/1.jpg`;
  await db.query(`insert into horsegpt.listing_photo_hashes (path, listing_id, owner_id, phash, plain) values ($1, $2, $3, $4::text::bit(256), $5)`, [path, id, uid, bits, plain]);
  await as(uid);
  return { id, path };
}
async function post(uid, bits, { status, plain } = {}) {
  const p = await photo(uid, bits, plain);
  await db.query(ad(p.id, p.path, status));
  return p;
}
async function tryPost(uid, bits, plain) {
  const p = await photo(uid, bits, plain);
  return { ...p, no: await refusal(ad(p.id, p.path)) };
}

await check("a copy is refused, a draft of it is fine, and a different, own or blank photo goes live", async () => {
  const [a, b] = [await member(), await member()];
  await post(a, PRINT);
  await post(a, PRINT);
  assert(/HG_AD_MATCH/.test((await tryPost(b, near(40))).no ?? ""), "the copy went live");
  assert((await tryPost(b, near(41))).no === null, "a different photo was refused");
  const draft = await post(b, PRINT, { status: "draft" });
  assert(/HG_AD_MATCH/.test(await refusal(`update horsegpt.listings set status = 'active' where id = $1`, [draft.id]) ?? ""), "the draft was published");
  await post(a, "0".repeat(256), { plain: true });
  assert((await tryPost(b, "0".repeat(256), true)).no === null, "two blank photos were matched");
});

await check("no way around it: unread photos, swapping photos on a live ad, or 'sale pending'", async () => {
  const [a, b] = [await member(), await member()];
  await post(a, PRINT);
  const id = randomUUID();
  await as(b);
  assert(/HG_AD_CHECK/.test(await refusal(ad(id, `${b}/${id}/1.jpg`)) ?? ""), "an unread photo went live");
  const live = await post(b, near(90));
  const copy = await photo(b, PRINT);
  assert(/HG_AD_MATCH/.test(await refusal(`update horsegpt.listings set photos = jsonb_build_array(jsonb_build_object('path', $2::text)) where id = $1`, [live.id, copy.path]) ?? ""), "the photo was swapped in");
  assert(/HG_AD_MATCH/.test(await refusal(ad(copy.id, copy.path, "pending")) ?? ""), "it went up as pending");
  assert(await refusal(`update horsegpt.listings set title = 'New words' where id = $1`, [live.id]) === null, "a live ad couldn't be edited");
});

await check("a checked photo's file can't be swapped, and members can't read or write prints or run the helpers", async () => {
  const a = await member();
  const p = await photo(a, PRINT);
  const put = `insert into storage.objects (bucket_id, name) values ('listings', $1)`;
  assert(/row-level security/.test(await refusal(put, [p.path]) ?? ""), "the checked file was replaced");
  assert(await refusal(put, [`${a}/${p.id}/2.jpg`]) === null, "a new file was refused");
  assert((await db.query(`select 1 from horsegpt.listing_photo_hashes`)).rowCount === 0, "prints can be read");
  for (const sql of [`insert into horsegpt.listing_photo_hashes (path, listing_id, owner_id) values ('x', gen_random_uuid(), gen_random_uuid())`,
    `update horsegpt.listing_photo_hashes set review = 'allowed'`, `select horsegpt.ad_photo_hold(gen_random_uuid())`,
    `select horsegpt.ad_photo_match('x', gen_random_uuid(), null, null)`, `select horsegpt.ad_photos_unread(5)`])
    assert(/permission denied/.test(await refusal(sql) ?? ""), sql);
  assert(/Only an admin/.test(await refusal(`select horsegpt.admin_photo_match_decide(gen_random_uuid(), 'allow', 'because')`) ?? ""), "a member decided");
});

await check("staff can keep it down, allow it, or allow it and take the live one down; logged, and both sellers told", async () => {
  const [a, b, staff] = [await member(), await member(), await admin()];
  const decide = (id, action, why = "Owner sent the originals") => [`select horsegpt.admin_photo_match_decide($1, $2, $3)`, [id, action, why]];
  const publish = `update horsegpt.listings set status = 'active' where id = $1`;
  const first = await post(a, PRINT);
  const held = await post(b, near(5), { status: "draft" });
  await asOwner();
  assert((await one(`select horsegpt.ad_photo_hold($1) n`, [held.id])).n === 1, "it wasn't queued");
  await as(staff);
  assert(/HG_REASON/.test(await refusal(...decide(held.id, "allow", " ")) ?? ""), "no reason was needed");
  await db.query(...decide(held.id, "refuse"));
  assert(/HG_NOT_OPEN/.test(await refusal(...decide(held.id, "allow")) ?? ""), "it was decided twice");
  await as(b);
  assert(/HG_AD_MATCH/.test(await refusal(publish, [held.id]) ?? ""), "a refused ad went live");
  await asOwner();
  await db.query(`select horsegpt.ad_photo_hold($1)`, [held.id]);
  assert((await one(`select review from horsegpt.listing_photo_hashes where path = $1`, [held.path])).review === "refused", "staff's answer was reopened");
  await db.query(`update horsegpt.listing_photo_hashes set review = 'waiting' where path = $1`, [held.path]);
  await as(staff);
  await db.query(...decide(held.id, "allow_take_down"));
  await as(b);
  assert(await refusal(publish, [held.id]) === null, "the allowed ad was refused");
  await db.query(publish, [held.id]);
  await as(a);
  assert(/HG_AD_MATCH/.test(await refusal(publish, [first.id]) ?? ""), "the taken-down ad went straight back up");
  await asOwner();
  assert((await one(`select status from horsegpt.listings where id = $1`, [first.id])).status === "withdrawn", "the other ad stayed up");
  assert((await one(`select count(*)::int n from horsegpt.audit_log where target_id = $1 and reason is not null`, [held.id])).n === 2, "not logged");
  assert((await one(`select count(*)::int n from horsegpt.notifications where user_id = any($1) and kind like 'ad_photo%'`, [[a, b]])).n === 3, "sellers weren't told");
});

await check("Admin can turn it off, and a sold ad's photos can be used by the new owner", async () => {
  const [a, b] = [await member(), await member()];
  const first = await post(a, PRINT);
  await db.query(`update horsegpt.listings set status = 'sold' where id = $1`, [first.id]);
  assert((await tryPost(b, PRINT)).no === null, "the new owner was refused");
  await asOwner();
  await db.query(`update horsegpt.listings set status = 'active' where id = $1`, [first.id]);
  assert(/HG_AD_MATCH/.test((await tryPost(b, PRINT)).no ?? ""), "the copy went live");
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '"off"' where key = 'ad_photo_match'`);
  assert((await tryPost(b, PRINT)).no === null, "off still blocks");
});

await db.end();
console.log(`ad photo match: ${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);

import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";

const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Sample", last_name: "Member", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, phone, raw_user_meta_data) values ($1, $2, $3, $4)`, [id, email, "+1555" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0"), meta]);
  return id;
}
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
const asService = async () => { await as("service_role", null); await db.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`); };
const feed = async () => (await db.query(`select id from horsegpt.social_posts('following', null, 100, null)`)).rows.map((r) => r.id);
const sees = async (id) => (await one(`select count(*)::int n from horsegpt.posts where id = $1`, [id])).n === 1;

await check("Fan Club: free levels join, paid levels only through Billing, fans-only posts reach fans only", async () => {
  const A = await member(), B = await member(), C = await member(), D = await member();
  await as("authenticated", A);
  const free = await one(`insert into horsegpt.fan_club_tiers (name, perks) values ('Barn Crew', 'Early clips') returning id`);
  const paid = await one(`insert into horsegpt.fan_club_tiers (name, price_ref) values ('Front Row', 'price_test_123') returning id`);
  await mustFail(`insert into horsegpt.fan_members (tier_id) values ($1)`, [free.id], /HG_OWN_CLUB/);
  const p = await one(`insert into horsegpt.posts (body, fans_only) values ('For my fans', true) returning id, members_only`);
  expect(p.members_only === true, "fans-only post not members-only");
  for (const u of [B, C]) { await as("authenticated", u); await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [A]); }
  await as("authenticated", B);
  await db.query(`insert into horsegpt.fan_members (tier_id) values ($1)`, [free.id]);
  await mustFail(`insert into horsegpt.fan_members (tier_id) values ($1)`, [paid.id], /HG_PAID/);
  expect(await sees(p.id), "fan can't see fans-only post");
  expect((await feed()).includes(p.id), "fans-only post missing from fan's feed");
  expect((await one(`select horsegpt.can_see_post($1) ok`, [p.id])).ok, "can_see_post false for fan");
  await as("authenticated", C);
  expect(!(await sees(p.id)), "non-fan sees fans-only post");
  expect(!(await one(`select horsegpt.can_see_post($1) ok`, [p.id])).ok, "can_see_post true for non-fan");
  expect(!(await feed()).includes(p.id), "fans-only post in non-fan feed");
  await as("anon", null);
  expect((await one(`select count(*)::int n from horsegpt.public_posts_v where id = $1`, [p.id])).n === 0, "fans-only post on public door");
  await asService();
  await db.query(`insert into horsegpt.fan_members (tier_id, member, billing_ref) values ($1, $2, 'cs_test_paid_1')`, [paid.id, C]);
  await as("authenticated", C);
  expect(await sees(p.id), "paid fan can't see");
  await as("authenticated", D);
  await mustFail(`insert into horsegpt.posts (body, fans_only) values ('No club', true)`, [], /HG_NO_TIERS/);
  await as("authenticated", A);
  expect((await db.query(`select * from horsegpt.my_fan_counts()`)).rows.reduce((n, r) => n + r.fans, 0) === 2, "fan counts");
  await flag("social_fan_club", false);
  await as("authenticated", B);
  expect(!(await sees(p.id)), "fans-only post shown with Fan Club off");
  await flag("social_fan_club", true);
});

await check("hype: a few free a week (setting), not your own post, adds to For you, Admin switch", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const ids = [];
  for (const n of [1, 2, 3, 4]) ids.push((await one(`insert into horsegpt.posts (body) values ($1) returning id`, [`Hype me ${n}`])).id);
  await mustFail(`insert into horsegpt.hype_events (post_id) values ($1)`, [ids[0]], /HG_OWN_POST/);
  await as("authenticated", B);
  const limit = (await one(`select horsegpt.social_setting_int('social_hype_free_per_week') n`)).n;
  expect(limit === 3, `free hypes ${limit}`);
  for (const id of ids.slice(0, 3)) await db.query(`insert into horsegpt.hype_events (post_id) values ($1)`, [id]);
  await mustFail(`insert into horsegpt.hype_events (post_id) values ($1)`, [ids[3]], /HG_HYPE_LIMIT/);
  expect((await one(`select horsegpt.my_hypes_left() n`)).n === 0, "hypes left");
  const bits = await one(`select * from horsegpt.post_creator_bits($1) where post_id = $2`, [ids, ids[0]]);
  expect(bits.hypes === 1 && bits.i_hyped && bits.gifts_open, `bits ${JSON.stringify(bits)}`);
  expect(Number((await one(`select horsegpt.social_rank_extra($1, $2) n`, [ids[0], A])).n) > 0, "hype adds no rank");
  const bp = await one(`insert into horsegpt.posts (body) values ('From B') returning id`);
  await flag("social_hype", false);
  await as("authenticated", A);
  await mustFail(`insert into horsegpt.hype_events (post_id) values ($1)`, [bp.id], /HG_OFF/);
  await flag("social_hype", true);
});

await check("gifts hold only the Billing id and are written by the server; labels and links by the author", async () => {
  const A = await member(), B = await member(), C = await member();
  await as("authenticated", A);
  const p = await one(`insert into horsegpt.posts (body) values ('Thanks to my sponsor') returning id`);
  await db.query(`insert into horsegpt.partnership_labels (post_id, sponsor_name) values ($1, 'Sample Saddle Co')`, [p.id]);
  await db.query(`insert into horsegpt.post_affiliate_links (post_id, listing_ref, label) values ($1, 'listing-abc', 'The saddle')`, [p.id]);
  await as("authenticated", B);
  await mustFail(`insert into horsegpt.partnership_labels (post_id, sponsor_name) values ($1, 'Someone')`, [p.id], /row-level security|duplicate/);
  const bits = await one(`select * from horsegpt.post_creator_bits($1)`, [[p.id]]);
  expect(bits.sponsor_name === "Sample Saddle Co" && bits.links.length === 1, `bits ${JSON.stringify(bits)}`);
  await mustFail(`insert into horsegpt.creator_gifts (giver, creator, post_id, billing_ref) values ($1, $2, $3, 'cs_fake')`, [B, A, p.id], /permission denied/);
  await asService();
  await db.query(`insert into horsegpt.creator_gifts (giver, creator, post_id, billing_ref) values ($1, $2, $3, 'cs_test_gift_1')`, [B, A, p.id]);
  await mustFail(`insert into horsegpt.creator_gifts (giver, creator, billing_ref) values ($1, $1, 'cs_test_gift_2')`, [A], /HG_OWN_GIFT/);
  const cols = (await db.query(`select column_name from information_schema.columns where table_schema = 'horsegpt' and table_name = 'creator_gifts'`)).rows.map((r) => r.column_name);
  expect(!cols.some((c) => /amount|cents|price/.test(c)), `money column on gifts: ${cols}`);
  await as("authenticated", A);
  await db.query(`insert into horsegpt.creator_settings (gifts_on) values (false)`);
  await asService();
  await mustFail(`insert into horsegpt.creator_gifts (giver, creator, billing_ref) values ($1, $2, 'cs_test_gift_3')`, [B, A], /HG_OFF/);
  for (const [u, n] of [[A, 1], [B, 1], [C, 0]]) {
    await as("authenticated", u);
    const got = (await one(`select count(*)::int n from horsegpt.creator_gifts where creator = $1`, [A])).n;
    expect(got === n, `gift rows seen ${got} want ${n}`);
  }
});

await finish();

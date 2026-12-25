// Learn affiliate payouts (migration 20261217113000_horsegpt_learn_affiliates.sql): 20% of the 20% platform fee goes to
// the buyer's inviters over 4 tiers at 40/30/20/10; refunds take it back; events + Yalls Cash window. Run AS the signed-in role.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_learn_affiliates.mjs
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
async function asService() { await db.query("reset role"); await db.query(`select set_config('request.jwt.claims', '', true)`); await db.query("set local role service_role"); }
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try { await db.query(sql, params); } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true, ...extra }]);
  return id;
}
async function admin() { const id = await member(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; }
// a published course with 3 lessons by `author`
async function publishedCourse(author) {
  await as("authenticated", author);
  const c = await one(`insert into horsegpt.learn_courses (title) values ('Pay gate test course') returning id, slug`);
  for (const [i, t] of ["Free first lesson", "Paid lesson two", "Paid lesson three"].entries())
    await db.query(`insert into horsegpt.learn_lessons (course_id, title, body, position) values ($1, $2, $3, $4)`, [c.id, t, `Body of ${t}`, i + 1]);
  const a = await admin();
  await as("authenticated", a);
  await db.query(`select horsegpt.learn_admin_set('course', $1, 'publish')`, [c.id]);
  return c;
}
async function publishedVideo(author) {
  await as("authenticated", author);
  const v = await one(`insert into horsegpt.learn_videos (title, provider, video_key) values ('Pay gate video', 'youtube', 'abcdefghijk') returning id`);
  const a = await admin();
  await as("authenticated", a);
  await db.query(`select horsegpt.learn_admin_set('video', $1, 'publish')`, [v.id]);
  return v;
}
async function buy(buyer, kind, id, amount) {
  await as("authenticated", buyer);
  const p = await one(`select * from horsegpt.learn_purchase_start($1, $2)`, [kind, id]);
  await asService();
  const sess = `cs_test_${randomUUID().slice(0, 8)}`;
  await db.query(`select horsegpt.svc_learn_session_created('purchase', $1, $2)`, [p.purchase_id, sess]);
  const r = (await one(`select horsegpt.svc_learn_purchase_paid($1, $2, $3, 'usd', 'pi_test_1', false) r`, [p.purchase_id, sess, amount ?? p.amount_cents])).r;
  return { ...p, sess, r };
}

// chain: buyer <- t1 <- t2 <- ... (each invited by the next). Returns [t1, t2, ...].
async function upline(buyer, n, extra = []) {
  const ids = [];
  for (let i = 0; i < n; i++) ids.push(await member(extra[i] || {}));
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_inviter_change', 'on', true)`);
  let child = buyer;
  for (const id of ids) { await db.query(`update horsegpt.accounts set invited_by = $2 where user_id = $1`, [child, id]); child = id; }
  await db.query(`select set_config('horsegpt.allow_inviter_change', 'off', true)`);
  return ids;
}
async function pricedCourse(cents) {
  const author = await member();
  const c = await publishedCourse(author);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'paid', $2)`, [c.id, cents]);
  return { author, c };
}
const shares = async (earning) => (await rows(`select tier, affiliate_id, amount_cents, payout_route, affiliate_age_group from horsegpt.learn_affiliate_earnings where earning_id = $1 order by tier`, [earning]));

await check("$15 sale: $3 fee, $1.00 pool, tiers get 40/30/20/10; 5th inviter gets nothing; creator net unchanged", async () => {
  const { author, c } = await pricedCourse(1500);
  const buyer = await member();
  const up = await upline(buyer, 5);
  const b = await buy(buyer, "course", c.id);
  assert(b.r === "paid", b.r);
  await asOwner();
  const e = await one(`select * from horsegpt.creator_earnings where purchase_id = $1`, [b.purchase_id]);
  assert(e.platform_fee_cents === 300 && e.net_cents === 1200 && e.creator_id === author, "creator row");
  const s = await shares(e.id);
  assert(JSON.stringify(s.map((x) => x.amount_cents)) === "[40,30,20,10]", `amounts ${JSON.stringify(s.map((x) => x.amount_cents))}`);
  assert(s.every((x, i) => x.affiliate_id === up[i] && x.payout_route === "member"), "tier people");
  const ev = await one(`select kind, payload from horsegpt.outbound_events where dedupe_key = $1`, ["sale_paid:learn:" + e.stripe_ref]);
  assert(ev && ev.kind === "sale_paid" && ev.payload.source === "learn" && ev.payload.affiliate_pool_cents === 100
    && ev.payload.fee_cents === 300 && ev.payload.affiliate_tiers.length === 4 && ev.payload.inviter_yalls_id === up[0], "event");
  const w = await one(`select payload from yalls_id.events where dedupe_key = $1`, ["sale_paid:learn:" + e.stripe_ref]);
  assert(w.payload.affiliate_tiers[3].amount_cents === 10 && w.payload.source === "learn", "window event");
});

await check("short upline: only filled tiers are paid; no inviter = no rows but the event still goes out", async () => {
  const { c } = await pricedCourse(1500);
  const b1 = await member(), b2 = await member();
  await upline(b1, 2);
  const p1 = await buy(b1, "course", c.id), p2 = await buy(b2, "course", c.id);
  await asOwner();
  const e1 = await one(`select id from horsegpt.creator_earnings where purchase_id = $1`, [p1.purchase_id]);
  const e2 = await one(`select id, stripe_ref from horsegpt.creator_earnings where purchase_id = $1`, [p2.purchase_id]);
  assert((await shares(e1.id)).map((x) => x.amount_cents).join() === "40,30", "two tiers");
  assert((await shares(e2.id)).length === 0, "no inviter rows");
  assert((await one(`select count(*)::int n from horsegpt.outbound_events where dedupe_key = $1`, ["sale_paid:learn:" + e2.stripe_ref])).n === 1, "event");
});

await check("refund takes the shares back from the same people; partial refund rounds", async () => {
  const { c } = await pricedCourse(1500);
  const buyer = await member();
  const up = await upline(buyer, 4);
  const b = await buy(buyer, "course", c.id);
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_inviter_change', 'on', true)`);
  await db.query(`update horsegpt.accounts set invited_by = null where user_id = $1`, [buyer]); // upline changes later
  await asService();
  assert((await one(`select horsegpt.svc_learn_refund('refund', 're_part', 'pi_test_1', $1, 500) r`, [b.sess])).r === "refund", "partial");
  assert((await one(`select horsegpt.svc_learn_refund('refund', 're_rest', 'pi_test_1', $1, 1000) r`, [b.sess])).r === "refund", "rest");
  await asOwner();
  const tot = await rows(`select x.affiliate_id, sum(x.amount_cents)::int s from horsegpt.learn_affiliate_earnings x
    join horsegpt.creator_earnings e on e.id = x.earning_id where e.purchase_id = $1 group by 1`, [b.purchase_id]);
  assert(tot.length === 4 && tot.every((t) => up.includes(t.affiliate_id) && Math.abs(t.s) <= 1), `net after refund ${JSON.stringify(tot)}`);
  const neg = await rows(`select x.amount_cents from horsegpt.learn_affiliate_earnings x join horsegpt.creator_earnings e on e.id = x.earning_id
    where e.purchase_id = $1 and x.entry_kind = 'refund' and e.gross_cents = -500 order by x.tier`, [b.purchase_id]);
  assert(neg.map((x) => x.amount_cents).join() === "-13,-10,-7,-3", `partial ${neg.map((x) => x.amount_cents).join()}`);
  assert((await one(`select count(*)::int n from horsegpt.outbound_events where dedupe_key like 'refund:learn:%' and payload->>'earning_id' in
    (select id::text from horsegpt.creator_earnings where purchase_id = $1)`, [b.purchase_id])).n === 2, "refund events");
});

await check("refund inside the hold window is dated with the sale (not 'ready' today), for creator and affiliate rows", async () => {
  const { author, c } = await pricedCourse(1500);
  const buyer = await member();
  await upline(buyer, 1);
  const b = await buy(buyer, "course", c.id);
  await asService();
  assert((await one(`select horsegpt.svc_learn_refund('refund', 're_hold', 'pi_test_1', $1, 1500) r`, [b.sess])).r === "refund", "refund");
  await asOwner();
  const r = await rows(`select entry_kind, available_on::text d from horsegpt.creator_earnings where purchase_id = $1 order by entry_kind`, [b.purchase_id]);
  assert(r.length === 2 && r[0].d === r[1].d && r[0].d > new Date().toISOString().slice(0, 10), JSON.stringify(r));
  const x = await rows(`select distinct x.available_on::text d from horsegpt.learn_affiliate_earnings x join horsegpt.creator_earnings e on e.id = x.earning_id where e.purchase_id = $1`, [b.purchase_id]);
  assert(x.length === 1 && x[0].d === r[0].d, JSON.stringify(x));
  await as("authenticated", author);
  const s = await one(`select * from horsegpt.learn_my_earnings_summary()`);
  assert(Number(s.pending_cents) === 0 && Number(s.available_cents) === 0, JSON.stringify(s));
});

await check("membership invoices split too; teen inviter is paid directly (route member)", async () => {
  const author = await member(), fan = await member();
  const [teen] = await upline(fan, 1, [{ is_18_plus: false, age_group: "13_17" }]);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_creator_plan_set(900, 'Drills')`);
  await as("authenticated", fan);
  const m = await one(`select * from horsegpt.learn_membership_start($1)`, [author]);
  await asService();
  assert((await one(`select horsegpt.svc_learn_membership_paid($1, 'in_a1', 900, 'usd', 'sub_a', now() + interval '30 days', 'cs_a', false) r`, [m.membership_id])).r === "paid", "paid");
  await asOwner();
  const e = await one(`select id, item_title from horsegpt.creator_earnings where membership_id = $1`, [m.membership_id]);
  assert(e.item_title === "Membership: Test R.", `title ${e.item_title}`);
  const s = await shares(e.id);
  const ag = (await one(`select horsegpt.learn_age_group($1) g`, [teen])).g;
  // $9 -> fee 180 -> pool 60 -> tier 1 = 24 (40%)
  assert(s.length === 1 && s[0].amount_cents === 24 && s[0].affiliate_id === teen && s[0].payout_route === "member" && s[0].affiliate_age_group === ag, JSON.stringify(s));
});

await check("row security: affiliate sees own rows + summary; others and signed-out see nothing; members can't write or mark paid", async () => {
  const { c } = await pricedCourse(1500);
  const buyer = await member(), stranger = await member();
  const [t1, t2] = await upline(buyer, 2);
  await buy(buyer, "course", c.id);
  await as("authenticated", t1);
  const mine = await rows(`select amount_cents from horsegpt.learn_affiliate_earnings`);
  assert(mine.length === 1 && mine[0].amount_cents === 40, "own rows");
  const sum = await one(`select * from horsegpt.learn_my_affiliate_summary()`);
  assert(Number(sum.earned_cents) === 40 && Number(sum.pending_cents) === 40 && sum.pool_bps === 3333 && sum.test_only === true, JSON.stringify(sum));
  await mustFail(`insert into horsegpt.learn_affiliate_earnings (earning_id, tier, affiliate_id, entry_kind, source_kind, platform_fee_cents, pool_bps, pool_cents, tier_bps, amount_cents, affiliate_age_group, payout_route, available_on, test_mode, stripe_ref)
    select earning_id, 2, affiliate_id, entry_kind, source_kind, 1, 1, 1, 1, 999, '18_plus', 'member', current_date, false, 'x' from horsegpt.learn_affiliate_earnings limit 1`, [], /permission denied/);
  await mustFail(`select horsegpt.svc_learn_affiliate_mark_paid_out(array[gen_random_uuid()], 'ycash_1')`, [], /permission denied/);
  await mustFail(`select horsegpt.learn_affiliate_split()`, [], /permission denied|trigger/);
  await as("authenticated", stranger);
  assert((await rows(`select id from horsegpt.learn_affiliate_earnings`)).length === 0, "stranger sees rows");
  await as("authenticated", t2);
  assert((await rows(`select amount_cents from horsegpt.learn_affiliate_earnings`)).map((x) => x.amount_cents).join() === "30", "t2 rows");
  await as("anon", null);
  await mustFail(`select * from horsegpt.learn_affiliate_earnings`, [], /permission denied/);
  await mustFail(`select * from horsegpt.learn_my_affiliate_summary()`, [], /permission denied/);
});

await check("Yalls Cash window: ids + money only; mark paid out skips test rows", async () => {
  const { c } = await pricedCourse(1500);
  const buyer = await member();
  const [t1] = await upline(buyer, 1);
  await buy(buyer, "course", c.id);
  await asOwner();
  const v = await one(`select * from yalls_id.learn_affiliate_earnings where yalls_id = $1`, [t1]);
  assert(v.amount_cents === 40 && v.test_mode === true && !("item_title" in v) && !("buyer_id" in v), "view");
  await db.query(`update horsegpt.learn_affiliate_earnings set available_on = current_date - 1 where affiliate_id = $1`, [t1]);
  await asService();
  assert((await one(`select horsegpt.svc_learn_affiliate_mark_paid_out(array[$1::uuid], 'ycash_1') n`, [v.affiliate_earning_id])).n === 0, "test row paid");
  await asOwner();
  await db.query(`update horsegpt.learn_affiliate_earnings set test_mode = false where affiliate_id = $1`, [t1]);
  await asService();
  assert((await one(`select horsegpt.svc_learn_affiliate_mark_paid_out(array[$1::uuid], 'ycash_1') n`, [v.affiliate_earning_id])).n === 1, "live row not paid");
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);

// Paid Learn content (migration 20261217110000_horsegpt_learn_paid.sql): prices, pay gate, purchases, memberships,
// creator earnings ledger, refunds, Yalls Cash window. Run AS the signed-in role, never as the owner.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_learn_paid.mjs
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

await check("free content is unchanged: no price row = open to every member", async () => {
  const author = await member(), viewer = await member();
  const c = await publishedCourse(author);
  await as("authenticated", viewer);
  assert((await rows(`select id from horsegpt.learn_lessons where course_id = $1`, [c.id])).length === 3, "free course lessons hidden");
  const pw = await one(`select * from horsegpt.learn_paywall('course', $1)`, [c.id]);
  assert(pw.access === "free" && pw.unlocked, "free paywall");
});

await check("only the author (or an admin) can price an item; price limits enforced", async () => {
  const author = await member(), other = await member();
  const c = await publishedCourse(author);
  await as("authenticated", other);
  await mustFail(`select horsegpt.learn_price_set('course', $1, 'paid', 1500)`, [c.id], /HG_NOT_YOURS/);
  await mustFail(`insert into horsegpt.learn_prices (item_kind, item_id, creator_id, access, price_cents) values ('course', $1, $2, 'paid', 100)`, [c.id, other], /permission denied/);
  await as("authenticated", author);
  await mustFail(`select horsegpt.learn_price_set('course', $1, 'paid', 50)`, [c.id], /HG_PRICE/);
  await mustFail(`select horsegpt.learn_price_set('course', $1, 'members')`, [c.id], /HG_NO_PLAN/);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'paid', 1500)`, [c.id]);
  const pr = await one(`select * from horsegpt.learn_prices where item_id = $1`, [c.id]);
  assert(pr.price_cents === 1500 && pr.creator_id === author, "price row");
});

await check("pay gate: non-buyer sees the course, outline and free first lesson only", async () => {
  const author = await member(), viewer = await member();
  const c = await publishedCourse(author);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'paid', 1500)`, [c.id]);
  await as("authenticated", viewer);
  assert(await one(`select id from horsegpt.learn_courses where id = $1`, [c.id]), "course row hidden");
  const ls = await rows(`select title from horsegpt.learn_lessons where course_id = $1`, [c.id]);
  assert(ls.length === 1 && ls[0].title === "Free first lesson", `lesson rows: ${ls.map((l) => l.title)}`);
  const outline = await rows(`select * from horsegpt.learn_lessons_list($1)`, [c.id]);
  assert(outline.length === 3 && !outline[0].locked && outline[0].preview && outline[1].locked && outline[2].locked, "outline flags");
  const list = (await rows(`select * from horsegpt.learn_courses_list(null)`)).find((x) => x.id === c.id);
  assert(list.lesson_count === 3, "list count counts locked lessons");
  assert(!(await one(`select * from horsegpt.learn_lesson_get($1, $2)`, [c.slug, "paid-lesson-two"])), "locked lesson body readable");
  const pw = await one(`select * from horsegpt.learn_paywall('course', $1)`, [c.id]);
  assert(pw.access === "paid" && pw.price_cents === 1500 && !pw.unlocked && !pw.is_creator, "paywall");
  await as("authenticated", author);
  assert((await rows(`select id from horsegpt.learn_lessons where course_id = $1`, [c.id])).length === 3, "author locked out");
});

await check("purchase: Stripe-confirmed buy unlocks, writes 20% fee earnings row, is idempotent", async () => {
  const author = await member(), buyer = await member();
  const c = await publishedCourse(author);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'paid', 1500)`, [c.id]);
  await as("authenticated", buyer);
  await mustFail(`select horsegpt.svc_learn_purchase_paid(gen_random_uuid(), 'x', 1, 'usd', null, false)`, [], /permission denied/);
  const b = await buy(buyer, "course", c.id);
  assert(b.r === "paid", b.r);
  const again = (await one(`select horsegpt.svc_learn_purchase_paid($1, $2, 1500, 'usd', 'pi_test_1', false) r`, [b.purchase_id, b.sess])).r;
  assert(again === "duplicate", again);
  await as("authenticated", buyer);
  assert((await rows(`select id from horsegpt.learn_lessons where course_id = $1`, [c.id])).length === 3, "buyer still locked");
  await mustFail(`select * from horsegpt.learn_purchase_start('course', $1)`, [c.id], /HG_HAVE_IT/);
  await as("authenticated", author);
  const e = await rows(`select * from horsegpt.creator_earnings`);
  assert(e.length === 1 && e[0].gross_cents === 1500 && e[0].platform_fee_cents === 300 && e[0].net_cents === 1200 && e[0].test_mode, "ledger row");
  assert(e[0].creator_age_group === "18_plus" && e[0].payout_route === "member", "age/route");
  const s = await one(`select * from horsegpt.learn_my_earnings_summary()`);
  assert(Number(s.net_cents) === 1200 && Number(s.pending_cents) === 1200 && Number(s.available_cents) === 0 && s.sales === 1, "summary");
  await as("authenticated", buyer);
  assert((await rows(`select * from horsegpt.creator_earnings`)).length === 0, "buyer sees creator earnings");
});

await check("purchase refused: wrong amount, wrong session, own item, live mode", async () => {
  const author = await member(), buyer = await member();
  const c = await publishedCourse(author);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'paid', 1500)`, [c.id]);
  await mustFail(`select * from horsegpt.learn_purchase_start('course', $1)`, [c.id], /HG_OWN|HG_HAVE_IT/);
  await as("authenticated", buyer);
  const p = await one(`select * from horsegpt.learn_purchase_start('course', $1)`, [c.id]);
  await asService();
  await db.query(`select horsegpt.svc_learn_session_created('purchase', $1, 'cs_test_A')`, [p.purchase_id]);
  assert((await one(`select horsegpt.svc_learn_purchase_paid($1, 'cs_test_A', 100, 'usd', null, false) r`, [p.purchase_id])).r === "refused_amount", "amount");
  assert((await one(`select horsegpt.svc_learn_purchase_paid($1, 'cs_test_B', 1500, 'usd', null, false) r`, [p.purchase_id])).r === "refused_session", "session");
  assert((await one(`select horsegpt.svc_learn_purchase_paid($1, 'cs_test_A', 1500, 'usd', null, true) r`, [p.purchase_id])).r === "refused_live", "live");
  assert(Number((await one(`select count(*) n from horsegpt.creator_earnings`)).n) === 0, "earnings written on refusal");
});

await check("refund: negative ledger row, access removed, second refund event is a duplicate", async () => {
  const author = await member(), buyer = await member();
  const c = await publishedCourse(author);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'paid', 2000)`, [c.id]);
  const b = await buy(buyer, "course", c.id);
  await asService();
  assert((await one(`select horsegpt.svc_learn_refund('refund', 're_1', 'pi_test_1', $1, 2000) r`, [b.sess])).r === "refund", "refund");
  assert((await one(`select horsegpt.svc_learn_refund('refund', 're_1', 'pi_test_1', $1, 2000) r`, [b.sess])).r === "duplicate", "dup");
  const sum = await one(`select sum(gross_cents) g, sum(net_cents) n, sum(platform_fee_cents) f from horsegpt.creator_earnings where creator_id = $1`, [author]);
  assert(Number(sum.g) === 0 && Number(sum.n) === 0 && Number(sum.f) === 0, "ledger not zero after refund");
  await as("authenticated", buyer);
  assert((await rows(`select id from horsegpt.learn_lessons where course_id = $1`, [c.id])).length === 1, "access kept after refund");
});

await check("members-only: creator plan, membership unlocks 'members' items, cancel removes", async () => {
  const author = await member(), fan = await member(), other = await member();
  const c = await publishedCourse(author);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_creator_plan_set(900, 'Weekly drills')`);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'members')`, [c.id]);
  await as("authenticated", fan);
  await mustFail(`select * from horsegpt.learn_purchase_start('course', $1)`, [c.id], /HG_NOT_FOR_SALE/);
  const m = await one(`select * from horsegpt.learn_membership_start($1)`, [author]);
  assert(m.monthly_cents === 900, "plan price");
  await asService();
  const r1 = (await one(`select horsegpt.svc_learn_membership_paid($1, 'in_1', 900, 'usd', 'sub_1', now() + interval '30 days', 'cs_m', false) r`, [m.membership_id])).r;
  const r2 = (await one(`select horsegpt.svc_learn_membership_paid($1, 'in_1', 900, 'usd', 'sub_1', now() + interval '30 days', 'cs_m', false) r`, [m.membership_id])).r;
  const r3 = (await one(`select horsegpt.svc_learn_membership_paid($1, 'in_2', 900, 'usd', 'sub_1', now() + interval '60 days', null, false) r`, [m.membership_id])).r;
  assert(r1 === "paid" && r2 === "duplicate" && r3 === "paid", `${r1} ${r2} ${r3}`);
  await as("authenticated", fan);
  assert((await rows(`select id from horsegpt.learn_lessons where course_id = $1`, [c.id])).length === 3, "member locked out");
  await as("authenticated", other);
  assert((await rows(`select id from horsegpt.learn_lessons where course_id = $1`, [c.id])).length === 1, "non-member got in");
  await as("authenticated", author);
  const s = await one(`select * from horsegpt.learn_my_earnings_summary()`);
  assert(s.members === 1 && Number(s.gross_cents) === 1800 && Number(s.net_cents) === 1440, "membership earnings");
  await asService();
  assert((await one(`select horsegpt.svc_learn_membership_status('sub_1', 'canceled', now() - interval '10 days') r`)).r === "canceled", "cancel");
  await as("authenticated", fan);
  assert((await rows(`select id from horsegpt.learn_lessons where course_id = $1`, [c.id])).length === 1, "canceled member still in");
});

await check("videos: key hidden while locked, table column closed, buyer gets it", async () => {
  const author = await member(), buyer = await member();
  const v = await publishedVideo(author);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_price_set('video', $1, 'paid', 500)`, [v.id]);
  await as("authenticated", buyer);
  await mustFail(`select video_key from horsegpt.learn_videos where id = $1`, [v.id], /permission denied/);
  assert((await one(`select title from horsegpt.learn_videos where id = $1`, [v.id])).title === "Pay gate video", "title readable");
  assert((await one(`select * from horsegpt.learn_video_get($1)`, [v.id])).video_key === null, "key leaked in get");
  assert((await rows(`select * from horsegpt.learn_videos_list(null)`)).find((x) => x.id === v.id).video_key === null, "key leaked in list");
  await buy(buyer, "video", v.id);
  await as("authenticated", buyer);
  assert((await one(`select * from horsegpt.learn_video_get($1)`, [v.id])).video_key === "abcdefghijk", "buyer no key");
  await as("authenticated", author);
  assert((await one(`select * from horsegpt.learn_video_get($1)`, [v.id])).video_key === "abcdefghijk", "author no key");
});

await check("buyers keep the course when the creator edits it (sent back for review)", async () => {
  const author = await member(), buyer = await member(), stranger = await member();
  const c = await publishedCourse(author);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'paid', 1000)`, [c.id]);
  await buy(buyer, "course", c.id);
  await as("authenticated", author);
  await db.query(`insert into horsegpt.learn_lessons (course_id, title, body) values ($1, 'New lesson', 'x')`, [c.id]);
  await asOwner();
  assert((await one(`select status from horsegpt.learn_courses where id = $1`, [c.id])).status === "submitted", "not resubmitted");
  await as("authenticated", buyer);
  assert((await rows(`select id from horsegpt.learn_lessons where course_id = $1`, [c.id])).length === 4, "buyer lost course");
  await as("authenticated", stranger);
  assert(!(await one(`select id from horsegpt.learn_courses where id = $1`, [c.id])), "stranger sees unpublished");
});

await check("teen creator earns directly (13_17, route member); signed-out sees nothing", async () => {
  const teen = await member({ is_18_plus: false, age_group: "13_17" }), buyer = await member();
  await asOwner();
  const ag = (await one(`select horsegpt.learn_age_group($1) g`, [teen])).g;
  const c = await publishedCourse(teen);
  await as("authenticated", teen);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'paid', 1000)`, [c.id]);
  await buy(buyer, "course", c.id);
  await asOwner();
  const e = await one(`select * from horsegpt.creator_earnings where creator_id = $1`, [teen]);
  assert(e.creator_age_group === ag && e.payout_route === "member", `teen row ${e.creator_age_group}`);
  await as("anon", null);
  await mustFail(`select * from horsegpt.creator_earnings`, [], /permission denied/);
  await mustFail(`select * from horsegpt.learn_prices`, [], /permission denied/);
  await mustFail(`select * from horsegpt.learn_paywall('course', $1)`, [c.id], /permission denied/);
});

await check("Yalls Cash window: view shows ids + money; mark paid out skips test rows", async () => {
  const author = await member(), buyer = await member();
  const c = await publishedCourse(author);
  await as("authenticated", author);
  await db.query(`select horsegpt.learn_price_set('course', $1, 'paid', 1000)`, [c.id]);
  await buy(buyer, "course", c.id);
  await asOwner();
  const v = await one(`select * from yalls_id.learn_earnings where yalls_id = $1`, [author]);
  assert(v && v.net_cents === 800 && v.test_mode === true && !("item_title" in v) && !("buyer_id" in v), "view row");
  await db.query(`update horsegpt.creator_earnings set available_on = current_date - 1 where creator_id = $1`, [author]);
  await asService();
  assert((await one(`select horsegpt.svc_learn_mark_paid_out(array[$1::uuid], 'ycash_1') n`, [v.earning_id])).n === 0, "test row paid");
  await as("authenticated", author);
  await mustFail(`select horsegpt.svc_learn_mark_paid_out(array[$1::uuid], 'ycash_1')`, [v.earning_id], /permission denied/);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
await db.end();
process.exit(failures.length ? 1 : 0);

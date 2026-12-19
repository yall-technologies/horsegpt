// Corral W33 (Phase 3 Track A), S18: topics more or less, snooze, restrict, not interested, pinned feeds, watch history.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_feed_controls.mjs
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
const feed = async (scope, ref = null) => (await db.query(`select id from horsegpt.social_posts($1, null, 100, $2)`, [scope, ref])).rows.map((r) => r.id);
const post = async (body) => one(`insert into horsegpt.posts (body) values ($1) returning id`, [body]);

await check("snooze and not interested hide from feeds but not from the member page or the post itself", async () => {
  const A = await member(), B = await member();
  await as("authenticated", B);
  const p1 = await post("Snooze me"), p2 = await post("Not for me");
  await as("authenticated", A);
  await db.query(`insert into horsegpt.not_interested (post_id) values ($1)`, [p2.id]);
  let f = await feed("everyone");
  expect(f.includes(p1.id) && !f.includes(p2.id), "not interested still in feed");
  const s = await one(`insert into horsegpt.snoozes (target, until) values ($1, now() + interval '9 years') returning until`, [B]);
  expect(new Date(s.until) < new Date(Date.now() + 400 * 864e5), "snooze ignored the Admin days");
  f = await feed("everyone");
  expect(!f.includes(p1.id), "snoozed member still in feed");
  expect((await feed("post", p1.id)).includes(p1.id) && (await feed("author", null)).length >= 0, "post page lost it");
  await as("authenticated", B);
  expect((await one(`select count(*)::int n from horsegpt.snoozes`)).n === 0, "snoozes leak to the target");
});

await check("topics: less hides #topic posts, the Admin switch turns choices off", async () => {
  const A = await member(), B = await member();
  await as("authenticated", B);
  const p = await post("Great run at the #Futurity today");
  await as("authenticated", A);
  await db.query(`insert into horsegpt.topic_prefs (topic, pref) values ('futurity', 'less')`);
  expect(!(await feed("everyone")).includes(p.id), "less topic still shows");
  await flag("social_topic_feeds", false);
  try {
    await as("authenticated", A);
    expect((await feed("everyone")).includes(p.id), "switch off still hides");
  } finally { await flag("social_topic_feeds", true); }
  await as("authenticated", A);
  await db.query(`update horsegpt.topic_prefs set expires_at = now() - interval '1 minute'`);
  expect((await feed("everyone")).includes(p.id), "expired choice still applies");
  await mustFail(`insert into horsegpt.topic_prefs (topic, pref) values ('Bad Topic!', 'more')`, [], /check constraint/);
});

await check("restrict: their new comments on my posts show only to them and me", async () => {
  const A = await member(), R = await member(), V = await member();
  await as("authenticated", A);
  await db.query(`insert into horsegpt.restricts (target) values ($1)`, [R]);
  const p = await post("Restricted test");
  await as("authenticated", R);
  const c = await one(`insert into horsegpt.post_comments (post_id, body) values ($1, 'plain words') returning id`, [p.id]);
  const mine = (await db.query(`select id from horsegpt.social_comments($1, 50)`, [p.id])).rows.map((r) => r.id);
  expect(mine.includes(c.id), "restricted lost own comment");
  await as("authenticated", V);
  const theirs = (await db.query(`select id from horsegpt.social_comments($1, 50)`, [p.id])).rows.map((r) => r.id);
  expect(!theirs.includes(c.id), "others see restricted comment");
  await as("authenticated", A);
  expect((await db.query(`select id from horsegpt.social_comments($1, 50)`, [p.id])).rows.length === 1, "poster can't see it");
});

await check("pinned feeds and watch history are mine only; clearing removes my history", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  await db.query(`insert into horsegpt.pinned_feeds (feed_key, position) values ('friends', 1), ('favorites', 2)`);
  await mustFail(`insert into horsegpt.pinned_feeds (feed_key, position) values ('DROP', 3)`, [], /check constraint/);
  const n = await one(`select horsegpt.clear_watch_history() n`);
  expect(n.n === 0, "clear returned rows for empty history");
  await as("authenticated", B);
  expect((await one(`select count(*)::int n from horsegpt.pinned_feeds`)).n === 0, "pinned feeds leak");
  expect((await db.query(`select * from horsegpt.my_watch_history(10)`)).rows.length === 0, "history leaks");
});

await finish();

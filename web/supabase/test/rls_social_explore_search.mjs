// Corral W35 (Phase 3 Track A): post search, popular posts, recent searches; only posts the caller may see.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_explore_search.mjs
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
const search = async (q) => (await db.query(`select * from horsegpt.social_search_posts($1, 50)`, [q])).rows;

await check("search finds matching posts with a snippet, and leaves out drafts, deleted, friends-only and blocked", async () => {
  const A = await member(), V = await member();
  const word = `zebrafence${Date.now()}`;
  await as("authenticated", A);
  const live = await one(`insert into horsegpt.posts (body) values ($1) returning id`, [`Built a new ${word} today`]);
  await db.query(`insert into horsegpt.posts (body, status) values ($1, 'draft')`, [`Draft ${word}`]);
  await db.query(`insert into horsegpt.posts (body, friends_only) values ($1, true)`, [`Secret ${word}`]);
  const gone = await one(`insert into horsegpt.posts (body) values ($1) returning id`, [`Gone ${word}`]);
  await db.query(`update horsegpt.posts set deleted_at = now() where id = $1`, [gone.id]);
  await as("authenticated", V);
  const r = await search(word);
  expect(r.length === 1 && r[0].id === live.id && r[0].snippet.includes(`<<${word}>>`), `results ${JSON.stringify(r)}`);
  expect((await search("")).length === 0, "empty search returned rows");
  await asOwner();
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [V, A]).catch(() => null);
  await as("authenticated", V);
  const after = await search(word);
  expect(after.length === 0 || after.every((x) => x.author !== A), "blocked author still found");
});

await check("popular ranks by reactions and comments, only listable posts, and the Explore switch turns it off", async () => {
  const A = await member(), B = await member(), V = await member();
  await as("authenticated", A);
  const hot = await one(`insert into horsegpt.posts (body) values ('Hot post') returning id`);
  const hid = await one(`insert into horsegpt.posts (body, friends_only) values ('Hidden hot', true) returning id`);
  await as("authenticated", B);
  await db.query(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'love')`, [hot.id]);
  await db.query(`insert into horsegpt.post_comments (post_id, body) values ($1, 'Wow')`, [hot.id]);
  await as("authenticated", V);
  const pop = (await db.query(`select * from horsegpt.social_popular(7, 50)`)).rows;
  expect(pop.some((p) => p.id === hot.id && p.score >= 2) && !pop.some((p) => p.id === hid.id), `popular ${JSON.stringify(pop.slice(0, 3))}`);
  await flag("social_explore", false);
  try { await as("authenticated", V); expect((await db.query(`select * from horsegpt.social_popular(7, 50)`)).rows.length === 0, "popular on while off"); }
  finally { await flag("social_explore", true); }
});

await check("recent searches are mine only and can be cleared", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  await db.query(`insert into horsegpt.post_searches (q) values ('reining'), ('saddles')`);
  await as("authenticated", B);
  expect((await one(`select count(*)::int n from horsegpt.post_searches`)).n === 0, "searches leak");
  await as("authenticated", A);
  await db.query(`delete from horsegpt.post_searches`);
  expect((await one(`select count(*)::int n from horsegpt.post_searches`)).n === 0, "clear failed");
});

await finish();

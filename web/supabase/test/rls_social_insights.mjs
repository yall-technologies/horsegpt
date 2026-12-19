// Corral W39 (Phase 3 Track A), S23: insight roll-ups match the source rows; only authors, page managers and admins read them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_insights.mjs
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

await check("post numbers match the source rows; running the roll-up again gives the same numbers", async () => {
  const A = await member(), B = await member(), C = await member();
  await as("authenticated", A);
  const p = await one(`insert into horsegpt.posts (body) values ('Count me') returning id`);
  for (const u of [B, C]) {
    await as("authenticated", u);
    await db.query(`insert into horsegpt.post_views (post_id) values ($1)`, [p.id]);
    await db.query(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'like')`, [p.id]);
  }
  await db.query(`insert into horsegpt.post_comments (post_id, body) values ($1, 'one'), ($1, 'two')`, [p.id]);
  await db.query(`insert into horsegpt.posts (body, quote_of) values ('Quoting', $1)`, [p.id]);
  await mustFail(`insert into horsegpt.post_views (post_id) values ($1)`, [p.id], /duplicate key/);
  await mustFail(`select horsegpt.social_rollup_insights(current_date)`, [], /HG_NOT_YOURS/);
  await asOwner();
  const src = await one(`select (select count(*) from horsegpt.post_views where post_id = $1)::int v, (select count(*) from horsegpt.post_reactions where post_id = $1)::int r,
    (select count(*) from horsegpt.post_comments where post_id = $1)::int c, (select count(*) from horsegpt.posts where quote_of = $1)::int q`, [p.id]);
  await db.query(`select horsegpt.social_rollup_insights(current_date)`);
  await db.query(`select horsegpt.social_rollup_insights(current_date)`);
  const s = await one(`select * from horsegpt.post_daily_stats where post_id = $1 and day = current_date`, [p.id]);
  expect(s.views === src.v && s.reactions === src.r && s.comments === src.c && s.reposts === src.q && src.v === 2 && src.c === 2, `stats ${JSON.stringify(s)} src ${JSON.stringify(src)}`);
  await as("authenticated", A);
  const mine = await one(`select * from horsegpt.my_post_insights(28) where post_id = $1`, [p.id]);
  expect(mine.views === 2 && mine.reactions === 2, `my insights ${JSON.stringify(mine)}`);
  await as("authenticated", B);
  expect((await one(`select count(*)::int n from horsegpt.post_daily_stats where post_id = $1`, [p.id])).n === 0, "stats leak to others");
});

await check("page numbers: views, new followers and posts as the page; only managers read them", async () => {
  const O = await member(), F = await member();
  await as("authenticated", O);
  const pg = await one(`insert into horsegpt.profiles (kind, slug, name, audience) values ('farm', $1, 'Sample Ranch', 'public') returning id`, [`sample-ranch-${randomUUID().slice(0, 8)}`]);
  await db.query(`insert into horsegpt.posts (body, actor_page_id) values ('From the ranch', $1)`, [pg.id]);
  await as("authenticated", F);
  await db.query(`insert into horsegpt.page_views (profile_id) values ($1)`, [pg.id]);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [pg.id]);
  await asOwner();
  await db.query(`select horsegpt.social_rollup_insights(current_date)`);
  const followsNow = (await one(`select count(*)::int n from horsegpt.follows where target_kind = 'profile' and target_id = $1`, [pg.id])).n;
  await as("authenticated", O);
  const s = await one(`select * from horsegpt.page_daily_stats where profile_id = $1 and day = current_date`, [pg.id]);
  expect(s.views === 1 && s.posts === 1 && s.new_followers === 1 && followsNow === 1 && s.followers === 1, `page stats ${JSON.stringify(s)}`);
  await as("authenticated", F);
  expect((await one(`select count(*)::int n from horsegpt.page_daily_stats where profile_id = $1`, [pg.id])).n === 0, "page stats leak");
});

await finish();

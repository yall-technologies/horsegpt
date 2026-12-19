// Corral W38 (Phase 3 Track A), S22 + S28 actor: page buttons, recommendations, bulletins, posting as a page.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_pages_plus.mjs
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
async function page(owner) {
  await as("authenticated", owner);
  return one(`insert into horsegpt.profiles (kind, slug, name, audience) values ('farm', $1, 'Sample Farm', 'public') returning id`, [`sample-farm-${randomUUID().slice(0, 8)}`]);
}

await check("buttons and bulletins: managers write, everyone who sees the page reads; ended bulletins leave", async () => {
  const O = await member(), V = await member();
  const p = await page(O);
  await db.query(`insert into horsegpt.page_buttons (profile_id, kind, label, target) values ($1, 'call', 'Call us', '+15550100')`, [p.id]);
  await db.query(`insert into horsegpt.bulletin_posts (profile_id, title) values ($1, 'Open house Saturday')`, [p.id]);
  await db.query(`insert into horsegpt.bulletin_posts (profile_id, title, expires_at) values ($1, 'Old news', now() - interval '1 day')`, [p.id]);
  await as("authenticated", V);
  expect((await one(`select count(*)::int n from horsegpt.page_buttons where profile_id = $1`, [p.id])).n === 1, "button hidden");
  expect((await one(`select count(*)::int n from horsegpt.bulletin_posts where profile_id = $1`, [p.id])).n === 1, "ended bulletin shows");
  await mustFail(`insert into horsegpt.page_buttons (profile_id, kind, label) values ($1, 'website', 'Mine')`, [p.id], /row-level security/);
});

await check("recommendations: one per member, not by the page's managers; managers hide but can't rewrite; score counts shown ones", async () => {
  const O = await member(), A = await member(), B = await member();
  const p = await page(O);
  await mustFail(`insert into horsegpt.recommendations (profile_id, recommends) values ($1, true)`, [p.id], /row-level security/);
  await as("authenticated", A);
  const r = await one(`insert into horsegpt.recommendations (profile_id, recommends, body) values ($1, true, 'Great barn') returning id`, [p.id]);
  await mustFail(`insert into horsegpt.recommendations (profile_id, recommends) values ($1, false)`, [p.id], /duplicate key/);
  await as("authenticated", B);
  await db.query(`insert into horsegpt.recommendations (profile_id, recommends) values ($1, false)`, [p.id]);
  let s = await one(`select * from horsegpt.page_recommend_score($1)`, [p.id]);
  expect(s.yes === 1 && s.total === 2, `score ${JSON.stringify(s)}`);
  await as("authenticated", O);
  await mustFail(`update horsegpt.recommendations set body = 'Edited by owner' where id = $1`, [r.id], /HG_NOT_YOURS/);
  await db.query(`update horsegpt.recommendations set hidden_at = now() where id = $1`, [r.id]);
  await as("authenticated", B);
  s = await one(`select * from horsegpt.page_recommend_score($1)`, [p.id]);
  expect(s.yes === 0 && s.total === 1, `after hide ${JSON.stringify(s)}`);
});

await check("posting and commenting as a page: only its managers; others see which page spoke", async () => {
  const O = await member(), X = await member(), V = await member();
  const p = await page(O);
  await as("authenticated", X);
  await mustFail(`insert into horsegpt.posts (body, actor_page_id) values ('fake', $1)`, [p.id], /HG_NOT_YOURS/);
  await as("authenticated", O);
  const post = await one(`insert into horsegpt.posts (body, actor_page_id) values ('From the farm', $1) returning id`, [p.id]);
  await db.query(`insert into horsegpt.post_comments (post_id, body, actor_page_id) values ($1, 'Thanks all', $2)`, [post.id, p.id]);
  expect((await db.query(`select * from horsegpt.my_managed_pages()`)).rows.some((r) => r.id === p.id), "managed pages missing");
  await as("authenticated", V);
  const a = await one(`select * from horsegpt.post_actors($1)`, [[post.id]]);
  expect(a.page_id === p.id && a.page_name === "Sample Farm", `actor ${JSON.stringify(a)}`);
  expect((await db.query(`select * from horsegpt.comment_actors($1)`, [post.id])).rows.length === 1, "comment actor missing");
  expect((await db.query(`select * from horsegpt.my_managed_pages()`)).rows.length === 0, "viewer manages pages");
});

await finish();

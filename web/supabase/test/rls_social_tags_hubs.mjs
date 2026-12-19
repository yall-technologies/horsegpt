// Corral W34 (Phase 3 Track A), S19: hashtags from post text, tag and hub feeds, follows, the per-post limit.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_tags_hubs.mjs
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
const post = async (body, extra = "") => one(`insert into horsegpt.posts (body${extra ? ", friends_only" : ""}) values ($1${extra ? ", true" : ""}) returning id`, [body]);
const tagId = async (t) => (await one(`select id from horsegpt.hashtags where tag = $1`, [t]))?.id;

await check("tags come from the post text, edits update them, and the tag feed shows only posts the viewer may see", async () => {
  const A = await member(), V = await member();
  await as("authenticated", A);
  const p = await post("Clean run #BarrelRacing #Futurity and email a#b");
  const hidden = await post("Friends only #barrelracing", "friends");
  const t = await tagId("barrelracing");
  expect(t && (await tagId("futurity")) && !(await tagId("b")), "tags not read right");
  await db.query(`update horsegpt.posts set body = 'Now #reining only' where id = $1`, [p.id]);
  expect((await one(`select count(*)::int n from horsegpt.post_hashtags where post_id = $1`, [p.id])).n === 1, "edit kept old tags");
  await as("authenticated", V);
  const f = await feed("hashtag", t);
  expect(!f.includes(hidden.id) && !f.includes(p.id), `tag feed ${f}`);
  expect((await one(`select count(*)::int n from horsegpt.post_hashtags where post_id = $1`, [hidden.id])).n === 0, "links leak friends-only post");
});

await check("following a tag fills the tags feed; hubs gather their tags; switches turn them off", async () => {
  const A = await member(), V = await member();
  await as("authenticated", A);
  const p = await post("Sliding stop #reining");
  await as("authenticated", V);
  await db.query(`insert into horsegpt.tag_follows (hashtag_id) values ($1)`, [await tagId("reining")]);
  expect((await feed("tags")).includes(p.id), "followed tag missing");
  const hub = await one(`select id from horsegpt.hubs where slug = 'reining'`);
  expect((await feed("hub", hub.id)).includes(p.id), "hub missing its tag post");
  await db.query(`delete from horsegpt.tag_follows`);
  await db.query(`insert into horsegpt.hub_follows (hub_id) values ($1)`, [hub.id]);
  expect((await feed("tags")).includes(p.id), "followed hub missing from tags feed");
  await flag("social_hubs", false);
  try { await as("authenticated", V); expect(!(await feed("hub", hub.id)).includes(p.id), "hub on while off"); } finally { await flag("social_hubs", true); }
  await flag("social_hashtags", false);
  try { await as("authenticated", V); expect(!(await feed("tags")).includes(p.id), "tags on while off"); } finally { await flag("social_hashtags", true); }
  await as("authenticated", V);
  await mustFail(`insert into horsegpt.hubs (slug, name) values ('mine', 'Mine')`, [], /row-level security/);
});

await check("the Admin's per-post tag limit; 0 means no limit", async () => {
  const A = await member();
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '2'::jsonb where key = 'social_hashtags_per_post'`);
  try {
    await as("authenticated", A);
    await mustFail(`insert into horsegpt.posts (body) values ('#a1 #a2 #a3')`, [], /HG_TOO_MANY/);
    await post("#a1 #a2");
  } finally {
    await asOwner();
    await db.query(`update horsegpt.system_settings set value = '0'::jsonb where key = 'social_hashtags_per_post'`);
  }
  await as("authenticated", A);
  await post("#b1 #b2 #b3 #b4 #b5");
});

await check("trending counts only posts the caller can see", async () => {
  const A = await member(), V = await member();
  await as("authenticated", A);
  const tag = `zz${Date.now()}`;
  await post(`Secret #${tag}`, "friends");
  await as("authenticated", V);
  const tr = (await db.query(`select * from horsegpt.tag_trending(7, 100)`)).rows;
  expect(!tr.some((r) => r.tag === tag), "trending leaks friends-only tag");
});

await finish();

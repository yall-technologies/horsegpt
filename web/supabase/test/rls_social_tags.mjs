// Corral W13 (Phase 3 Track A), SO-13 tags: event tags show on posts, a tagged horse's page lists the post and its
// owner can hide it there, recent tags come first, and the feed honors "hide from my circle".
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_tags.mjs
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
const slug = () => "sample-" + randomUUID().slice(0, 8);
const newPage = () => one(`insert into horsegpt.profiles (kind, slug, name) values ('farm', $1, 'Sample Farm') returning id`, [slug()]);
const follow = (page) => db.query(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [page]);

const newHorse = () => one(`insert into horsegpt.animals (name) values ('Sample Horse') returning id`);
const newEvent = (owner) => one(`insert into horsegpt.events (owner_id, name, slug, kind, starts_on, status) values ($2, 'Sample Show', $1, 'show', current_date, 'draft') returning id`, ["sample-show-" + randomUUID().slice(0, 8), owner]);
const post = (body, audience = "everyone") => one(`insert into horsegpt.posts (body, audience) values ($1, $2) returning id`, [body, audience]);
const tag = (p, kind, id) => db.query(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, $2, $3)`, [p, kind, id]);

await check("an event tag shows on the post next to the other tags", async () => {
  const A = await member();
  await asOwner();
  const ev = await newEvent(A);
  await as("authenticated", A);
  const p = await post("At the show");
  await tag(p.id, "event", ev.id);
  const r = await one(`select tags from horsegpt.social_posts('post', null, 1, $1, null)`, [p.id]);
  expect(r.tags.some((t) => t.kind === "event" && t.id === ev.id && t.name === "Sample Show"), JSON.stringify(r.tags));
});

await check("a tagged horse lists the post; only its owner hides it there; the post stays in the feed", async () => {
  const O = await member(), A = await member();
  await as("authenticated", O);
  const h = await newHorse();
  await as("authenticated", A);
  const p = await post("Great ride on this one");
  await tag(p.id, "animal", h.id);
  let rows = (await db.query(`select id from horsegpt.social_animal_posts($1)`, [h.id])).rows;
  expect(rows.length === 1 && rows[0].id === p.id, `horse page had ${rows.length}`);
  await mustFail(`insert into horsegpt.post_tag_hides (post_id, animal_id) values ($1, $2)`, [p.id, h.id], /row-level security|violates/);
  await as("authenticated", O);
  await db.query(`insert into horsegpt.post_tag_hides (post_id, animal_id) values ($1, $2)`, [p.id, h.id]);
  rows = (await db.query(`select id from horsegpt.social_animal_posts($1)`, [h.id])).rows;
  expect(rows.length === 0, "hidden post still on the horse page");
  await as("authenticated", A);
  const still = (await db.query(`select id from horsegpt.social_posts('post', null, 1, $1, null)`, [p.id])).rows;
  expect(still.length === 1, "hiding from the horse page removed the post");
  const seen = (await db.query(`select * from horsegpt.post_tag_hides`)).rows;
  expect(seen.length === 0, "the post's author read the owner's hide list");
});

await check("recent tags: newest first, as many as the admin setting says", async () => {
  const A = await member();
  await asOwner();
  const ev = await newEvent(A);
  await as("authenticated", A);
  const h = await newHorse();
  const p1 = await post("one");
  await tag(p1.id, "animal", h.id);
  await asOwner();
  await db.query(`update horsegpt.posts set created_at = now() - interval '1 hour' where id = $1`, [p1.id]);
  await as("authenticated", A);
  const p2 = await post("two");
  await tag(p2.id, "event", ev.id);
  let rows = (await db.query(`select tag_kind, tag_id from horsegpt.my_recent_tags()`)).rows;
  expect(rows.length === 2 && rows[0].tag_id === ev.id && rows[1].tag_id === h.id, JSON.stringify(rows));
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '1'::jsonb where key = 'social_recent_tags'`);
  try {
    await as("authenticated", A);
    rows = (await db.query(`select tag_id from horsegpt.my_recent_tags()`)).rows;
    expect(rows.length === 1, `setting 1 gave ${rows.length}`);
  } finally {
    await asOwner();
    await db.query(`update horsegpt.system_settings set value = '8'::jsonb where key = 'social_recent_tags'`);
  }
});

await check("the feed honors hide from my circle: Followers-only posts leave the hidden person's feed", async () => {
  const A = await member(), B = await member();
  await as("authenticated", B);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [A]);
  await as("authenticated", A);
  const f = await post("For followers", "followers");
  const e = await post("For everyone");
  await db.query(`insert into horsegpt.circle_hides (hidden_user_id) values ($1)`, [B]);
  await as("authenticated", B);
  const ids = (await db.query(`select id from horsegpt.social_posts('author', null, 20, null, $1)`, [A])).rows.map((x) => x.id);
  expect(ids.includes(e.id) && !ids.includes(f.id), `author page gave ${ids.length}`);
  const feed = (await db.query(`select id from horsegpt.social_posts('following', null, 50, null, null)`)).rows.map((x) => x.id);
  expect(!feed.includes(f.id), "followers post still in the hidden person's feed");
  await as("authenticated", A);
  const own = (await db.query(`select id from horsegpt.social_posts('author', null, 20, null, $1)`, [A])).rows.map((x) => x.id);
  expect(own.includes(f.id), "author lost their own post");
});

await finish();

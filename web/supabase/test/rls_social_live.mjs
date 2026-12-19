// Corral W20 + W21 (Phase 3 Track A), SO-24 / SO-25: live streams, podcasts, communities and the content console.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_live.mjs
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
const slug = () => "c-" + randomUUID().slice(0, 8);

await check("streams start Public; Followers-only hides from non-followers; the switch stops new streams", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const pub = await one(`insert into horsegpt.streams (title, playback_url) values ('Sample live', 'https://example.com/live.m3u8') returning id, audience`);
  expect(pub.audience === "public", `default ${pub.audience}`);
  const fol = await one(`insert into horsegpt.streams (title, audience) values ('Followers live', 'followers') returning id`);
  await as("authenticated", B);
  const seen = (await db.query(`select id from horsegpt.streams where id = any($1)`, [[pub.id, fol.id]])).rows.map((x) => x.id);
  expect(seen.includes(pub.id) && !seen.includes(fol.id), "visibility wrong");
  await db.query(`update horsegpt.streams set title = 'taken over' where id = $1`, [pub.id]);
  const still = await one(`select title from horsegpt.streams where id = $1`, [pub.id]);
  expect(still.title === "Sample live", "another member changed the stream");
  await flag("social_live", false);
  try {
    await as("authenticated", A);
    await mustFail(`insert into horsegpt.streams (title) values ('Blocked live')`, [], /row-level security/);
  } finally { await flag("social_live", true); }
});

await check("streams and podcasts keep only https addresses", async () => {
  const A = await member();
  await as("authenticated", A);
  await mustFail(`insert into horsegpt.streams (title, playback_url) values ('x live', 'http://example.com/a')`, [], /check/);
  await mustFail(`insert into horsegpt.podcast_episodes (show_title, title, audio_url) values ('Show', 'Ep 1', 'ftp://example.com/a.mp3')`, [], /check/);
  const ep = await one(`insert into horsegpt.podcast_episodes (show_title, title, audio_url) values ('Sample Show', 'Episode one', 'https://example.com/1.mp3') returning audience`);
  expect(ep.audience === "public", "podcast not Public by default");
});

await check("communities: owner is first member; free join shares contact like a follow; paid needs checkout", async () => {
  const O = await member(), A = await member(), N = await member();
  await as("authenticated", O);
  const free = await one(`insert into horsegpt.communities (slug, name) values ($1, 'Sample Riders') returning id`, [slug()]);
  const paid = await one(`insert into horsegpt.communities (slug, name, price_ref) values ($1, 'Sample Pro Club', 'price_sample') returning id`, [slug()]);
  const own = await one(`select role from horsegpt.community_members where community_id = $1 and user_id = $2`, [free.id, O]);
  expect(own.role === "owner", "owner is not a member");
  await as("authenticated", A);
  await db.query(`select horsegpt.community_join($1)`, [free.id]);
  const m = await one(`select share_contact from horsegpt.community_members where community_id = $1 and user_id = $2`, [free.id, A]);
  expect(m.share_contact === true, "joining did not share contact by default");
  await mustFail(`select horsegpt.community_join($1)`, [paid.id], /HG_PAID/);
  const list = (await db.query(`select id, joined, paid, members from horsegpt.community_list()`)).rows.filter((r) => r.id === free.id || r.id === paid.id);
  expect(list.some((r) => r.id === free.id && r.joined && r.members === 2) && list.some((r) => r.id === paid.id && r.paid), JSON.stringify(list));
  await as("authenticated", N);
  await db.query(`select horsegpt.contact_optout_set(true)`);
  await db.query(`select horsegpt.community_join($1)`, [free.id]);
  const n = await one(`select share_contact from horsegpt.community_members where community_id = $1 and user_id = $2`, [free.id, N]);
  expect(n.share_contact === false, "do-not-contact did not win");
  await as("authenticated", A);
  await db.query(`delete from horsegpt.community_members where community_id = $1 and user_id = $2`, [free.id, O]);
  await asOwner();
  const stillOwner = await one(`select count(*)::int c from horsegpt.community_members where community_id = $1 and user_id = $2`, [free.id, O]);
  expect(stillOwner.c === 1, "a member removed the owner");
});

await check("content console: scheduled posts are private to the author and publish only when due", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const due = await one(`insert into horsegpt.scheduled_posts (body, post_at) values ('Due sample post', now() - interval '1 minute') returning id`);
  const later = await one(`insert into horsegpt.scheduled_posts (body, post_at) values ('Later sample post', now() + interval '1 day') returning id`);
  await as("authenticated", B);
  expect((await db.query(`select id from horsegpt.scheduled_posts where author = $1`, [A])).rows.length === 0, "another member read the schedule");
  await mustFail(`select horsegpt.social_publish_due()`, [], /permission denied/);
  await as("service_role");
  await db.query(`select horsegpt.social_publish_due()`);
  await asOwner();
  const s1 = await one(`select status, post_id from horsegpt.scheduled_posts where id = $1`, [due.id]);
  const s2 = await one(`select status from horsegpt.scheduled_posts where id = $1`, [later.id]);
  expect(s1.status === "posted" && s1.post_id && s2.status === "scheduled", `${s1.status}/${s2.status}`);
  const p = await one(`select author, body from horsegpt.posts where id = $1`, [s1.post_id]);
  expect(p.author === A && p.body === "Due sample post", "published post wrong");
});

await finish();

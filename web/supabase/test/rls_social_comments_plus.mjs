// Corral W31 (Phase 3 Track A), S16: replies, pins, comment photos, edits, reactions, word filters, comments off.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_comments_plus.mjs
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
const post = async (body) => one(`insert into horsegpt.posts (body) values ($1) returning id`, [body]);
const comment = async (p, body, parent = null) => one(`insert into horsegpt.post_comments (post_id, body, parent_id) values ($1, $2, $3) returning id`, [p, body, parent]);
const list = async (p) => (await db.query(`select id from horsegpt.social_comments($1, 100)`, [p])).rows.map((r) => r.id);

await check("replies stay on their post; the poster pins and pinned comes first; only the writer edits", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const p = await post("Show day"), q = await post("Other day");
  await as("authenticated", B);
  const c1 = await comment(p.id, "First"), c2 = await comment(p.id, "Second");
  const r = await comment(p.id, "A reply", c1.id);
  await mustFail(`insert into horsegpt.post_comments (post_id, body, parent_id) values ($1, 'x', $2)`, [q.id, c1.id], /HG_BAD_PARENT/);
  await mustFail(`update horsegpt.post_comments set pinned_at = now() where id = $1`, [c2.id], /HG_NOT_YOURS/);
  await db.query(`update horsegpt.post_comments set body = 'Second, fixed' where id = $1`, [c2.id]);
  await as("authenticated", A);
  await db.query(`update horsegpt.post_comments set pinned_at = now() where id = $1`, [c2.id]);
  await mustFail(`update horsegpt.post_comments set body = 'hijack' where id = $1`, [c1.id], /HG_NOT_YOURS/);
  const ids = await list(p.id);
  expect(ids[0] === c2.id && ids.includes(r.id), `order ${JSON.stringify(ids)}`);
  const x = (await db.query(`select * from horsegpt.comment_extras($1)`, [p.id])).rows;
  const e2 = x.find((e) => e.id === c2.id), er = x.find((e) => e.id === r.id);
  expect(e2.pinned && e2.edited && e2.can_pin && er.parent_id === c1.id, `extras ${JSON.stringify(x)}`);
});

await check("edit window from the Admin setting; photos only from the writer's own folder", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const p = await post("Window");
  await as("authenticated", B);
  const c = await comment(p.id, "Old words");
  await mustFail(`insert into horsegpt.post_comments (post_id, body, media_ref) values ($1, 'pic', $2)`, [p.id, `${A}/x.jpg`], /HG_BAD_MEDIA/);
  await db.query(`insert into horsegpt.post_comments (post_id, body, media_ref) values ($1, 'pic', $2)`, [p.id, `${B}/x.jpg`]);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '5'::jsonb where key = 'social_comment_edit_minutes'`);
  await db.query(`update horsegpt.post_comments set created_at = now() - interval '1 hour' where id = $1`, [c.id]);
  await as("authenticated", B);
  try {
    await mustFail(`update horsegpt.post_comments set body = 'late' where id = $1`, [c.id], /HG_TOO_LATE/);
  } finally {
    await asOwner();
    await db.query(`update horsegpt.system_settings set value = '0'::jsonb where key = 'social_comment_edit_minutes'`);
  }
});

await check("the poster's hidden words: filtered comments show only to the writer and the poster", async () => {
  const A = await member(), B = await member(), V = await member();
  await as("authenticated", A);
  await db.query(`insert into horsegpt.comment_filters (word) values ('Spamword')`);
  const p = await post("Filter me");
  await as("authenticated", B);
  const bad = await comment(p.id, "buy spamword now"), ok = await comment(p.id, "Nice run");
  expect((await list(p.id)).includes(bad.id), "writer lost own filtered comment");
  await as("authenticated", V);
  const seen = await list(p.id);
  expect(!seen.includes(bad.id) && seen.includes(ok.id), `viewer list ${JSON.stringify(seen)}`);
  expect((await one(`select count(*)::int n from horsegpt.post_comments where id = $1`, [bad.id])).n === 0, "table read leaks it");
  expect((await one(`select count(*)::int n from horsegpt.comment_filters`)).n === 0, "filters leak");
  await as("authenticated", A);
  expect((await list(p.id)).includes(bad.id), "poster can't see filtered comment");
});

await check("comments off stops others but not the poster; comment reactions are one per member", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const p = await post("Quiet post");
  const c = await comment(p.id, "Mine");
  await db.query(`update horsegpt.posts set comments_off = true where id = $1`, [p.id]);
  await comment(p.id, "Still me");
  await as("authenticated", B);
  await mustFail(`insert into horsegpt.post_comments (post_id, body) values ($1, 'hi')`, [p.id], /HG_COMMENTS_OFF/);
  await db.query(`insert into horsegpt.comment_reactions (comment_id, kind) values ($1, 'love')`, [c.id]);
  await mustFail(`insert into horsegpt.comment_reactions (comment_id, kind) values ($1, 'like')`, [c.id], /duplicate key/);
  const e = (await db.query(`select * from horsegpt.comment_extras($1)`, [p.id])).rows.find((r) => r.id === c.id);
  expect(e.reactions.love === 1 && e.my_reaction === "love" && !e.can_pin, `extras ${JSON.stringify(e)}`);
});

await finish();

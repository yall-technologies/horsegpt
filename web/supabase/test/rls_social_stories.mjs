// Corral W26 (Phase 3 Track A), S13: stories, stickers, views and highlights.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_stories.mjs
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
const story = async (uid, extra = "") => one(`insert into horsegpt.stories (media_path${extra ? ", audience" : ""}) values ($1${extra ? ", $2" : ""}) returning id, audience, expires_at`, extra ? [`${uid}/stories/a.jpg`, extra] : [`${uid}/stories/a.jpg`]);

await check("a story starts Public, shows in the tray, and the owner sees who viewed it", async () => {
  const O = await member(), V = await member();
  await as("authenticated", O);
  const s = await story(O);
  expect(s.audience === "public" && new Date(s.expires_at) > new Date(), `story ${JSON.stringify(s)}`);
  await as("authenticated", V);
  const tray = (await db.query(`select * from horsegpt.stories_tray(50) where owner_id = $1`, [O])).rows[0];
  expect(tray && tray.unseen === 1, `tray ${JSON.stringify(tray)}`);
  await db.query(`insert into horsegpt.story_views (story_id) values ($1)`, [s.id]);
  const after = (await db.query(`select unseen from horsegpt.stories_tray(50) where owner_id = $1`, [O])).rows[0];
  expect(after.unseen === 0, "still unseen");
  await as("authenticated", O);
  const views = (await one(`select count(*)::int n from horsegpt.story_views where story_id = $1`, [s.id])).n;
  expect(views === 1, `views ${views}`);
});

await check("an expired story leaves the tray but stays in a highlight", async () => {
  const O = await member(), V = await member();
  await as("authenticated", O);
  const s = await story(O);
  const h = await one(`insert into horsegpt.highlights (title) values ('Futurity') returning id`);
  await db.query(`insert into horsegpt.highlight_items (highlight_id, story_id) values ($1, $2)`, [h.id, s.id]);
  const gone = await story(O);
  await asOwner();
  await db.query(`update horsegpt.stories set expires_at = now() - interval '1 minute' where id = any($1)`, [[s.id, gone.id]]);
  await as("authenticated", V);
  const seen = (await db.query(`select id from horsegpt.stories where id = any($1)`, [[s.id, gone.id]])).rows.map((r) => r.id);
  expect(seen.includes(s.id) && !seen.includes(gone.id), `seen ${seen}`);
  const tray = (await db.query(`select * from horsegpt.stories_tray(50) where owner_id = $1`, [O])).rows.length;
  expect(tray === 0, "expired story still in tray");
});

await check("Followers-only stories hide from others; stickers answers go to the owner only", async () => {
  const O = await member(), F = await member(), X = await member();
  await as("authenticated", F);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [O]);
  await as("authenticated", O);
  const s = await story(O, "followers");
  const k = await one(`insert into horsegpt.story_stickers (story_id, kind, payload) values ($1, 'poll', '{"q":"Barrels or poles?"}') returning id`, [s.id]);
  await as("authenticated", X);
  const xs = (await one(`select count(*)::int n from horsegpt.stories where id = $1`, [s.id])).n;
  expect(xs === 0, "non-follower sees it");
  await mustFail(`insert into horsegpt.story_answers (sticker_id, answer) values ($1, '"barrels"')`, [k.id], /row-level security/);
  await as("authenticated", F);
  await db.query(`insert into horsegpt.story_answers (sticker_id, answer) values ($1, '"barrels"')`, [k.id]);
  await as("authenticated", X);
  const xa = (await one(`select count(*)::int n from horsegpt.story_answers where sticker_id = $1`, [k.id])).n;
  await as("authenticated", O);
  const oa = (await one(`select count(*)::int n from horsegpt.story_answers where sticker_id = $1`, [k.id])).n;
  expect(xa === 0 && oa === 1, `answers x ${xa} owner ${oa}`);
});

await check("media must sit in the owner's folder; the switch stops new stories", async () => {
  const O = await member(), Z = await member();
  await as("authenticated", O);
  await mustFail(`insert into horsegpt.stories (media_path) values ($1)`, [`${Z}/stories/b.jpg`], /check/);
  await flag("social_stories", false);
  try {
    await as("authenticated", O);
    await mustFail(`insert into horsegpt.stories (media_path) values ($1)`, [`${O}/stories/c.jpg`], /row-level security/);
  } finally { await flag("social_stories", true); }
});

await finish();

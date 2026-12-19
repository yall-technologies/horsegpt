// Corral W27-W29 (Phase 3 Track A), S14: videos, editor data, remix, watch events and the Videos tab order.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_video.mjs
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
const vid = async (uid, secs = 60, extra = {}) => one(
  `insert into horsegpt.videos (media_path, duration_seconds, remix_of, speed, trim_start, trim_end) values ($1, $2, $3, $4, $5, $6) returning id, audience`,
  [`${uid}/videos/${randomUUID()}.mp4`, secs, extra.remix ?? null, extra.speed ?? 1, extra.trimStart ?? 0, extra.trimEnd ?? null]);

await check("a video starts Public; edits are kept as settings, not a new file; bad edits are refused", async () => {
  const O = await member();
  await as("authenticated", O);
  const v = await vid(O, 45, { speed: 2, trimStart: 1.5, trimEnd: 30 });
  expect(v.audience === "public", `audience ${v.audience}`);
  await mustFail(`insert into horsegpt.videos (media_path, duration_seconds, speed) values ($1, 10, 9)`, [`${O}/videos/x.mp4`], /check/);
  await mustFail(`insert into horsegpt.videos (media_path, duration_seconds, trim_start, trim_end) values ($1, 10, 5, 2)`, [`${O}/videos/y.mp4`], /check/);
  await mustFail(`insert into horsegpt.videos (media_path, duration_seconds, captions_vtt) values ($1, 10, 'not captions')`, [`${O}/videos/z.mp4`], /check/);
});

await check("the longest-video setting is enforced; remix stops when Admin switches it off", async () => {
  const O = await member();
  await as("authenticated", O);
  await mustFail(`insert into horsegpt.videos (media_path, duration_seconds) values ($1, 999999 / 100)`, [`${O}/videos/long.mp4`], /HG_TOO_LONG/);
  const base = await vid(O);
  await flag("social_remix", false);
  try {
    await as("authenticated", O);
    await mustFail(`insert into horsegpt.videos (media_path, duration_seconds, remix_of) values ($1, 20, $2)`, [`${O}/videos/r.mp4`, base.id], /HG_OFF/);
  } finally { await flag("social_remix", true); }
});

await check("Videos tab: a video people finish outranks one they skip; weights come from settings", async () => {
  const O = await member(), V = await member();
  await as("authenticated", O);
  const good = await vid(O, 60), skip = await vid(O, 60);
  await as("authenticated", V);
  await db.query(`insert into horsegpt.watch_events (video_id, watched_seconds, finished) values ($1, 60, true), ($2, 3, false)`, [good.id, skip.id]);
  const rows = (await db.query(`select id from horsegpt.videos_feed(null, 100) where id = any($1)`, [[good.id, skip.id]])).rows.map((r) => r.id);
  expect(rows[0] === good.id && rows[1] === skip.id, `order ${rows}`);
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '0' where key in ('social_rank_watch_time', 'social_rank_finish_rate')`);
  await as("authenticated", V);
  const flat = (await db.query(`select score from horsegpt.videos_feed(null, 100) where id = any($1)`, [[good.id, skip.id]])).rows.map((r) => Number(r.score));
  expect(Math.abs(flat[0] - flat[1]) < 0.01, `weights not applied ${flat}`);
});

await check("watch events: only for videos I can see; only the owner reads the numbers", async () => {
  const O = await member(), F = await member(), X = await member();
  await as("authenticated", O);
  const v = await one(`insert into horsegpt.videos (media_path, duration_seconds, audience) values ($1, 30, 'followers') returning id`, [`${O}/videos/f.mp4`]);
  await as("authenticated", X);
  await mustFail(`insert into horsegpt.watch_events (video_id, watched_seconds) values ($1, 10)`, [v.id], /row-level security/);
  const st = (await db.query(`select * from horsegpt.video_stats($1)`, [v.id])).rows.length;
  expect(st === 0, "stranger read the numbers");
  await as("authenticated", F);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [O]);
  await db.query(`insert into horsegpt.watch_events (video_id, watched_seconds, finished) values ($1, 30, true)`, [v.id]);
  await as("authenticated", O);
  const s = await one(`select * from horsegpt.video_stats($1)`, [v.id]);
  expect(s.views === 1 && Number(s.finish_rate) === 1, `stats ${JSON.stringify(s)}`);
});

await finish();

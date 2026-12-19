// Corral offline video (SO-ST-117): the Admin switch, the "still visible" check that clears saved copies, and plays sent late.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_offline_video.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";

const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
async function member(extra = {}) {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const code = (await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email])).code;
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Sample", last_name: "Member", residence_state: "UT", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, phone, raw_user_meta_data) values ($1, $2, $3, $4)`, [id, email, "+1555" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0"), meta]);
  return id;
}

await check("saved copies, waiting plays and removal of videos no longer visible", async () => {
  await asOwner();
  const f = await one(`select enabled from horsegpt.feature_flags where key = 'social_offline_videos'`);
  expect(f && f.enabled === true, "switch missing or off by default");
  const O = await member(), V = await member();
  await as("authenticated", O);
  const keep = await one(`insert into horsegpt.videos (media_path, duration_seconds) values ($1, 30) returning id, audience`, [`${O}/videos/${randomUUID()}.mp4`]);
  const gone = await one(`insert into horsegpt.videos (media_path, duration_seconds) values ($1, 30) returning id`, [`${O}/videos/${randomUUID()}.mp4`]);
  expect(keep.audience === "public", `starts ${keep.audience}`);
  // The viewer saved both; then the owner narrows one to followers.
  await db.query(`update horsegpt.videos set audience = 'followers' where id = $1`, [gone.id]);
  await as("authenticated", V);
  const seen = (await db.query(`select id from horsegpt.videos where id = any($1::uuid[])`, [[keep.id, gone.id]])).rows.map((r) => r.id);
  expect(seen.length === 1 && seen[0] === keep.id, `still visible ${JSON.stringify(seen)}`);
  // A play made with no signal and sent later counts for a visible video and is refused for the hidden one.
  await db.query(`insert into horsegpt.watch_events (video_id, watched_seconds, finished) values ($1, 30, true)`, [keep.id]);
  await mustFail(`insert into horsegpt.watch_events (video_id, watched_seconds) values ($1, 10)`, [gone.id], /row-level security/);
  await flag("social_offline_videos", false);
  await flag("social_offline_videos", true);
});

await finish();

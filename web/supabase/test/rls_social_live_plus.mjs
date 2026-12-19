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
const setting = async (key, v) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(v)]); };
const stream = async (audience = "public") => (await one(`insert into horsegpt.streams (title, status, audience) values ('Sample draw party', 'scheduled', $1) returning id`, [audience])).id;

await check("co-hosts say yes, moderators hide questions, the asker still sees theirs", async () => {
  const A = await member(), B = await member(), C = await member(), D = await member(), M = await member();
  await as("authenticated", A);
  const s = await stream();
  await db.query(`insert into horsegpt.live_cohosts (stream_id, member) values ($1, $2)`, [s, B]);
  await as("authenticated", C);
  await mustFail(`insert into horsegpt.live_cohosts (stream_id, member) values ($1, $2)`, [s, D], /row-level security/);
  await as("authenticated", B);
  await mustFail(`update horsegpt.live_cohosts set role = 'guest' where stream_id = $1 and member = $2`, [s, B], /HG_NOT_YOURS/);
  await db.query(`update horsegpt.live_cohosts set status = 'accepted' where stream_id = $1 and member = $2`, [s, B]);
  expect((await one(`select horsegpt.stream_can_host($1) ok`, [s])).ok, "accepted co-host can't host");
  await db.query(`insert into horsegpt.live_moderators (stream_id, member) values ($1, $2)`, [s, M]);
  await as("authenticated", C);
  const q = await one(`insert into horsegpt.live_questions (stream_id, body) values ($1, 'What time is the draw?') returning id`, [s]);
  await as("authenticated", M);
  await db.query(`update horsegpt.live_questions set hidden_at = now() where id = $1`, [q.id]);
  await as("authenticated", C);
  expect((await one(`select count(*)::int n from horsegpt.live_questions where id = $1`, [q.id])).n === 1, "asker lost their hidden question");
  const pinned = await db.query(`update horsegpt.live_questions set pinned_at = now() where id = $1 returning id`, [q.id]);
  expect(pinned.rowCount === 0, "asker pinned their own question");
  await as("authenticated", D);
  expect((await one(`select count(*)::int n from horsegpt.live_questions where id = $1`, [q.id])).n === 0, "hidden question shown to others");
});

await check("Remind me and the schedule; followers-only lives stay with followers", async () => {
  const A = await member(), D = await member(), E = await member();
  await as("authenticated", A);
  const s = await stream(), f = await stream("followers");
  await as("authenticated", D);
  await db.query(`insert into horsegpt.live_reminders (stream_id) values ($1)`, [s]);
  const row = await one(`select reminders, reminded from horsegpt.live_schedule where id = $1`, [s]);
  expect(row.reminders === 1 && row.reminded, `schedule ${JSON.stringify(row)}`);
  await as("authenticated", E);
  await mustFail(`insert into horsegpt.live_reminders (stream_id) values ($1)`, [f], /row-level security/);
  expect((await one(`select count(*)::int n from horsegpt.live_schedule where id = $1`, [f])).n === 0, "followers-only live in schedule");
});

await check("no follower minimum by default; Admin can set one", async () => {
  const A = await member();
  await as("authenticated", A);
  await stream();
  await setting("social_live_min_followers", 1);
  await as("authenticated", A);
  await mustFail(`insert into horsegpt.streams (title) values ('Need fans')`, [], /HG_MIN_FOLLOWERS/);
  await setting("social_live_min_followers", 0);
});

await check("audio rooms: listeners raise hands, only hosts make speakers; Admin switch", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const r = await one(`insert into horsegpt.audio_rooms (title) values ('Colt starting talk') returning id`);
  await db.query(`insert into horsegpt.audio_room_people (room_id) values ($1)`, [r.id]);
  await as("authenticated", B);
  await db.query(`insert into horsegpt.audio_room_people (room_id, role) values ($1, 'speaker')`, [r.id]);
  expect((await one(`select role from horsegpt.audio_room_people where room_id = $1 and member = $2`, [r.id, B])).role === "listener", "joined as speaker");
  await db.query(`update horsegpt.audio_room_people set hand_up = true where room_id = $1 and member = $2`, [r.id, B]);
  await mustFail(`update horsegpt.audio_room_people set role = 'speaker' where room_id = $1 and member = $2`, [r.id, B], /HG_NOT_YOURS/);
  await as("authenticated", A);
  await db.query(`update horsegpt.audio_room_people set role = 'speaker', hand_up = false where room_id = $1 and member = $2`, [r.id, B]);
  await flag("social_audio_rooms", false);
  await as("authenticated", B);
  expect((await one(`select count(*)::int n from horsegpt.audio_rooms where id = $1`, [r.id])).n === 0, "room shown with switch off");
  await mustFail(`insert into horsegpt.audio_rooms (title) values ('Off')`, [], /HG_OFF/);
  await flag("social_audio_rooms", true);
});

await check("watch together: shared comments, Admin switch", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const s = await stream();
  const p = await one(`insert into horsegpt.watch_parties (title, stream_id) values ('Watch the finals', $1) returning id`, [s]);
  await as("authenticated", B);
  await db.query(`insert into horsegpt.watch_party_comments (party_id, body) values ($1, 'Here we go')`, [p.id]);
  await as("authenticated", A);
  expect((await one(`select count(*)::int n from horsegpt.watch_party_comments where party_id = $1`, [p.id])).n === 1, "host can't see comment");
  await flag("social_watch_party", false);
  await as("authenticated", B);
  await mustFail(`insert into horsegpt.watch_party_comments (party_id, body) values ($1, 'off')`, [p.id], /row-level security/);
  await flag("social_watch_party", true);
});

await finish();

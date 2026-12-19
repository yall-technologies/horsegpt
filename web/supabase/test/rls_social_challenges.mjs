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
const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const slug = (p) => `${p}-${randomUUID().slice(0, 8)}`;
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
async function challenge(kind, goal, from = -1, to = 30) {
  const A = await admin();
  await as("authenticated", A);
  const b = await one(`insert into horsegpt.badges (slug, name) values ($1, 'Sample badge') returning id`, [slug("b")]);
  return one(`insert into horsegpt.challenges (slug, title, kind, goal, starts_on, ends_on, badge_id) values ($1, 'Sample challenge', $2, $3, $4, $5, $6) returning id, badge_id`, [slug("c"), kind, goal, day(from), day(to), b.id]);
}

await check("progress counts real posts; the goal gives the badge; badges are public unless hidden", async () => {
  const c = await challenge("posts", 2);
  const M = await member(), V = await member();
  await as("authenticated", M);
  await mustFail(`insert into horsegpt.challenges (slug, title, kind, goal, starts_on, ends_on) values ($1, 'x', 'posts', 1, current_date, current_date)`, [slug("x")], /row-level security/);
  await db.query(`insert into horsegpt.challenge_entries (challenge_id) values ($1)`, [c.id]);
  await db.query(`insert into horsegpt.posts (body) values ('Ride one'), ('Ride two')`);
  expect((await one(`select horsegpt.challenge_check($1) n`, [c.id])).n === 2, "progress");
  const mine = await one(`select * from horsegpt.my_challenges() where id = $1`, [c.id]);
  expect(mine.joined && mine.progress === 2 && mine.completed_at, `mine ${JSON.stringify(mine)}`);
  await as("authenticated", V);
  expect((await one(`select count(*)::int n from horsegpt.member_badges where member = $1`, [M])).n === 1, "badge not public");
  await as("authenticated", M);
  await db.query(`update horsegpt.member_badges set shown = false where member = $1`, [M]);
  await as("authenticated", V);
  expect((await one(`select count(*)::int n from horsegpt.member_badges where member = $1`, [M])).n === 0, "hidden badge shown");
  const board = (await db.query(`select * from horsegpt.challenge_board($1, 'all', null, 10)`, [c.id])).rows;
  expect(board[0]?.member === M && board[0].progress === 2, `board ${JSON.stringify(board)}`);
  expect((await db.query(`select * from horsegpt.challenge_board($1, 'friends', null, 10)`, [c.id])).rowCount === 0, "friends board shows a stranger");
});

await check("day logs only inside the dates and after joining; ended challenges refuse joins", async () => {
  const c = await challenge("days", 3, 0, 10), old = await challenge("days", 1, -20, -2);
  const M = await member();
  await as("authenticated", M);
  await mustFail(`insert into horsegpt.challenge_logs (challenge_id) values ($1)`, [c.id], /HG_NOT_FOUND/);
  await db.query(`insert into horsegpt.challenge_entries (challenge_id) values ($1)`, [c.id]);
  await db.query(`insert into horsegpt.challenge_logs (challenge_id) values ($1)`, [c.id]);
  await mustFail(`insert into horsegpt.challenge_logs (challenge_id, day) values ($1, $2)`, [c.id, day(-3)], /HG_BAD_DAY/);
  await mustFail(`insert into horsegpt.challenge_entries (challenge_id) values ($1)`, [old.id], /HG_TOO_LATE/);
  expect((await one(`select horsegpt.challenge_check($1) n`, [c.id])).n === 1, "day count");
});

await check("streaks: both sides answer inside the window; turning streaks off hides them", async () => {
  const A = await member(), B = await member();
  await as("authenticated", A);
  const pa = await one(`insert into horsegpt.posts (body) values ('A rides') returning id`);
  await as("authenticated", B);
  const pb = await one(`insert into horsegpt.posts (body) values ('B rides') returning id`);
  await db.query(`insert into horsegpt.post_reactions (post_id, kind) values ($1, 'like')`, [pa.id]);
  await as("authenticated", A);
  await db.query(`insert into horsegpt.post_comments (post_id, body) values ($1, 'Nice')`, [pb.id]);
  const s = await one(`select * from horsegpt.my_streaks()`);
  expect(s?.friend === B && s.days === 1, `streak ${JSON.stringify(s)}`);
  await db.query(`insert into horsegpt.social_member_prefs (user_id, streaks_on) values ($1, false) on conflict (user_id) do update set streaks_on = false`, [A]);
  await as("authenticated", B);
  expect((await db.query(`select * from horsegpt.my_streaks()`)).rowCount === 0, "streak shown after the other turned streaks off");
});

await check("club totals and the season recap", async () => {
  const O = await member(), M = await member();
  await asOwner();
  const g = await one(`insert into horsegpt.groups (owner_id, slug, name) values ($1, $2, 'Sample Club') returning id`, [O, slug("g")]);
  await db.query(`insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values ($1, $2, 'owner', 'active', now()), ($1, $3, 'member', 'active', now())`, [g.id, O, M]);
  await as("authenticated", M);
  await db.query(`insert into horsegpt.checkins (place_kind, place_name, lat, lng, audience) values ('spot', 'Sample arena', 39.5, -111.5, 'everyone')`);
  await as("authenticated", O);
  const t = await one(`select * from horsegpt.club_totals where group_id = $1`, [g.id]);
  expect(t && t.posts === 0 && t.checkins === 1, `club ${JSON.stringify(t)}`);
  await as("authenticated", M);
  await db.query(`insert into horsegpt.posts (body) values ('Season post')`);
  const r = await one(`select * from horsegpt.my_season_recap(extract(year from now())::int)`);
  expect(r.posts >= 1, `recap ${JSON.stringify(r)}`);
});

await finish();

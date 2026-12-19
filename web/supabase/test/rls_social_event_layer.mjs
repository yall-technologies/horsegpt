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
async function event() {
  const P = await member();
  await asOwner();
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Productions', 'approved')`, [P]);
  await as("authenticated", P);
  return (await one(`insert into horsegpt.events (name, slug, starts_on, status, city, state) values ('Sample Fall Classic', $1, current_date + 7, 'published', 'Sample Town', 'UT') returning id`, [`e-${randomUUID().slice(0, 8)}`])).id;
}

await check("going and interested go through one door; friends going and counts; Events' allowed values untouched", async () => {
  const e = await event();
  const A = await member(), B = await member(), C = await member();
  await as("authenticated", B);
  await db.query(`select horsegpt.social_rsvp($1, 'going')`, [e]);
  await as("authenticated", C);
  await db.query(`select horsegpt.social_rsvp($1, 'interested')`, [e]);
  await mustFail(`select horsegpt.social_rsvp($1, 'not_going')`, [e], /HG_BAD_STATUS/);
  await as("authenticated", A);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [B]);
  const s = await one(`select * from horsegpt.event_rsvp_summary($1)`, [e]);
  expect(s.going === 1 && s.interested === 1 && s.friends_going.length === 1 && s.friends_going[0] === B && s.mine === null, `summary ${JSON.stringify(s)}`);
  expect((await db.query(`select * from horsegpt.event_attendees($1, 10)`, [e])).rowCount === 2, "attendees");
  await db.query(`select horsegpt.social_rsvp($1, 'going')`, [e]);
  await db.query(`select horsegpt.social_rsvp($1, null)`, [e]);
  expect((await one(`select mine from horsegpt.event_rsvp_summary($1)`, [e])).mine === null, "clear");
  await asOwner();
  expect((await one(`select status from horsegpt.event_rsvps where event_id = $1 and user_id = $2`, [e, C])).status === "maybe", "interested stored as maybe");
});

await check("invites notify the invitee; the event feed shows posts tagged with it", async () => {
  const e = await event();
  const A = await member(), B = await member();
  await as("authenticated", A);
  await db.query(`insert into horsegpt.event_invites (event_id, invitee) values ($1, $2)`, [e, B]);
  const p = await one(`insert into horsegpt.posts (body) values ('See you there') returning id`);
  await db.query(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'event', $2)`, [p.id, e]);
  const feed = (await db.query(`select id from horsegpt.social_posts('event', null, 20, $1)`, [e])).rows.map((r) => r.id);
  expect(feed.includes(p.id), "event feed missing the tagged post");
  await asOwner();
  expect((await one(`select count(*)::int n from horsegpt.notifications where user_id = $1 and kind = 'event_invite'`, [B])).n === 1, "invite notification");
  await as("authenticated", B);
  expect((await one(`select count(*)::int n from horsegpt.event_invites where event_id = $1`, [e])).n === 1, "invitee can't see invite");
});

await finish();

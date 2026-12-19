// Messages change file M2 (20261219110000_horsegpt_messages_minor_rule.sql), part 2: the private-message rule does not
// spread to coach voice notes or shared ride videos. A coach on the minor's team (or one the minor follows) can still
// send notes and receive videos, and the minor's linked parent always sees both in the parent view.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_minors_coach.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, birthDate, page } from "./harness/profiles_social-helpers.mjs";
import { memberNo, rideWithVideo } from "./harness/wave5_content-helpers.mjs";
import { putFile } from "./harness/wave5_learn-helpers.mjs";

const TEEN_AGE = 15;
const NOTE_SECONDS = 9;
const teen = () => member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) });
async function linkParent(parent, child) {
  await asOwner();
  await db.query(
    `insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
     select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c
     where p.user_id = $1 and c.user_id = $2`, [parent, child]);
}
async function teamCoach(kid) {
  const coach = await member();
  const pid = await page(coach);
  await asOwner();
  const kno = (await one(`select member_no from horsegpt.accounts where user_id = $1`, [kid])).member_no;
  await as("authenticated", coach);
  await db.query(`select horsegpt.team_add_member($1, $2, 'staff')`, [pid, kno]);
  await as("authenticated", kid);
  await db.query(`select horsegpt.team_accept($1)`, [pid]);
  await asOwner();
  assert((await one(`select horsegpt.share_team($1, $2) t`, [kid, coach])).t, "team not joined");
  return coach;
}
async function kinds(parent, kid) {
  await as("authenticated", parent);
  return (await db.query(`select kind from horsegpt.guardian_teen_activity($1)`, [kid])).rows.map((r) => r.kind);
}

await check("coach on the minor's team sends a voice note; private messages stay closed", async () => {
  await asOwner();
  await db.query(`insert into storage.buckets (id, name) values ('learn-media', 'learn-media') on conflict do nothing`);
  const kid = await teen();
  const coach = await teamCoach(kid);
  const file = `${coach}/voice/team-note.webm`;
  await putFile(coach, file);
  const kno = String(await memberNo(kid));
  await as("authenticated", coach);
  await db.query(`select horsegpt.learn_voice_send($1, 'Eyes up on the turn', $2, $3)`, [kno, file, NOTE_SECONDS]);
  await as("authenticated", coach);
  await mustFail(`select horsegpt.dm_open($1)`, [kid], /youth_rule/);
});

await check("minor shares a ride video with a coach on their team", async () => {
  await asOwner();
  await db.query(`insert into storage.buckets (id, name) values ('care-files', 'care-files') on conflict do nothing`);
  const kid = await teen();
  const coach = await teamCoach(kid);
  const ride = await rideWithVideo(kid);
  const cno = await memberNo(coach);
  await as("authenticated", kid);
  await db.query(`select horsegpt.coaching_share($1, $2)`, [ride.log, cno]);
});

await check("a stranger coach is still refused for notes and videos", async () => {
  await asOwner();
  const kid = await teen();
  const stranger = await member();
  const ride = await rideWithVideo(kid);
  const sno = await memberNo(stranger);
  await as("authenticated", kid);
  await mustFail(`select horsegpt.coaching_share($1, $2)`, [ride.log, sno], /youth_rule/);
});

await check("the linked parent sees every coach note and shared video in the parent view; others cannot", async () => {
  await asOwner();
  const parent = await member();
  const outsider = await member();
  const kid = await teen();
  await linkParent(parent, kid);
  const coach = await teamCoach(kid);
  const file = `${coach}/voice/parent-sees.webm`;
  await putFile(coach, file);
  const [kno, cno] = [String(await memberNo(kid)), await memberNo(coach)];
  await as("authenticated", coach);
  await db.query(`select horsegpt.learn_voice_send($1, 'Good stop', $2, $3)`, [kno, file, NOTE_SECONDS]);
  const ride = await rideWithVideo(kid);
  await as("authenticated", kid);
  await db.query(`select horsegpt.coaching_share($1, $2)`, [ride.log, cno]);
  const seen = await kinds(parent, kid);
  assert(seen.includes("coach_voice_note"), "parent can't see the coach's voice note");
  assert(seen.includes("coach_video_share"), "parent can't see the shared ride video");
  await as("authenticated", outsider);
  await mustFail(`select * from horsegpt.guardian_teen_activity($1)`, [kid], /HG_|not/i);
});

await finish();

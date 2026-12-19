// Messages change file M2 (20261219110000_horsegpt_messages_minor_rule.sql): no adult-to-minor private messages, both
// ways, even when the minor follows the adult or shares a team; the minor's own linked parent may message them; the
// parent's "messages off" switch; minor to minor and adult to adult stay open. Run AS the signed-in role.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_minors.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, birthDate, page } from "./harness/profiles_social-helpers.mjs";

const TEEN_AGE = 16;
const teen = () => member({ is_18_plus: false, birth_date: birthDate(TEEN_AGE) });
const can = async (who, other) => {
  await as("authenticated", who);
  return (await one(`select horsegpt.dm_can_message($1) w`, [other])).w;
};
async function linkParent(parent, child, approved = true, ended = false) {
  await asOwner();
  await db.query(
    `insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at, ended_at)
     select p.link_id, c.link_id, case when $3 then now() end, case when $4 then now() end
     from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`,
    [parent, child, approved, ended]);
}
async function follow(who, target) {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [target]);
}

await check("adult to minor refused both ways, even when the minor follows the adult", async () => {
  await asOwner();
  const adult = await member();
  const kid = await teen();
  await follow(kid, adult);
  await follow(adult, kid);
  assert((await can(adult, kid)) === "youth_rule", "adult can message a minor who follows them");
  assert((await can(kid, adult)) === "youth_rule", "minor can message an adult they follow");
  await as("authenticated", adult);
  await mustFail(`select horsegpt.dm_open($1)`, [kid], /youth_rule/);
  await as("authenticated", kid);
  await mustFail(`select horsegpt.dm_open($1)`, [adult], /youth_rule/);
});

await check("adult to minor refused even when they share a farm team", async () => {
  await asOwner();
  const adult = await member();
  const kid = await teen();
  const pid = await page(adult);
  await asOwner();
  const kno = (await one(`select member_no from horsegpt.accounts where user_id = $1`, [kid])).member_no;
  await as("authenticated", adult);
  await db.query(`select horsegpt.team_add_member($1, $2, 'staff')`, [pid, kno]);
  await as("authenticated", kid);
  await db.query(`select horsegpt.team_accept($1)`, [pid]);
  await asOwner();
  assert((await one(`select horsegpt.share_team($1, $2) t`, [kid, adult])).t, "team not joined");
  assert((await can(adult, kid)) === "youth_rule", "team loosens the minor rule");
  assert((await can(kid, adult)) === "youth_rule", "team loosens the minor rule (minor side)");
});

await check("a thread opened before the rule cannot be used: send is refused both ways", async () => {
  await asOwner();
  const adult = await member();
  const kid = await teen();
  const t = (await one(
    `with th as (insert into horsegpt_lockbox.dm_threads default values returning id)
     insert into horsegpt_lockbox.dm_members (thread_id, link_id)
     select th.id, l.link_id from th, horsegpt_lockbox.links l where l.user_id in ($1, $2) returning thread_id t`,
    [adult, kid])).t;
  await as("authenticated", adult);
  await mustFail(`select horsegpt.dm_send($1, 'hello', '[]', null)`, [t], /youth_rule/);
  await as("authenticated", kid);
  await mustFail(`select horsegpt.dm_send($1, 'hello', '[]', null)`, [t], /youth_rule/);
});

await check("the minor's own approved linked parent may message them, both ways", async () => {
  await asOwner();
  const parent = await member();
  const kid = await teen();
  await linkParent(parent, kid);
  assert((await can(parent, kid)) === "ok", "linked parent refused");
  assert((await can(kid, parent)) === "ok", "minor refused to their linked parent");
  await as("authenticated", parent);
  const t = (await one(`select horsegpt.dm_open($1) t`, [kid])).t;
  await db.query(`select horsegpt.dm_send($1, 'dinner at six', '[]', null)`, [t]);
  await as("authenticated", kid);
  await db.query(`select horsegpt.dm_send($1, 'ok', '[]', null)`, [t]);
});

await check("an unapproved or ended parent link does not open the door", async () => {
  await asOwner();
  const waiting = await member();
  const ended = await member();
  const kid = await teen();
  await linkParent(waiting, kid, false);
  await linkParent(ended, kid, true, true);
  assert((await can(waiting, kid)) === "youth_rule", "unapproved link let a message through");
  assert((await can(ended, kid)) === "youth_rule", "ended link let a message through");
});

await check("another minor's parent is still refused", async () => {
  await asOwner();
  const parentOfA = await member();
  const kidA = await teen();
  const kidB = await teen();
  await linkParent(parentOfA, kidA);
  assert((await can(parentOfA, kidB)) === "youth_rule", "parent of one minor can message another minor");
});

await check("minor to minor and adult to adult stay open (no limit he did not ask for)", async () => {
  await asOwner();
  const a = await member();
  const b = await member();
  const k1 = await teen();
  const k2 = await teen();
  assert((await can(a, b)) === "ok", "adult to adult refused");
  assert((await can(k1, k2)) === "ok", "minor to minor refused");
});

await check("parent turns messages off: minor's sends and new messages to the minor are refused; parent still talks", async () => {
  await asOwner();
  const parent = await member();
  const kid = await teen();
  const friend = await teen();
  await linkParent(parent, kid);
  assert((await can(friend, kid)) === "ok", "friend refused before the switch");
  await as("authenticated", parent);
  await db.query(`select horsegpt.guardian_message_controls_set($1, false, true)`, [kid]);
  const c = await one(`select * from horsegpt.guardian_message_controls($1)`, [kid]);
  assert(c.messages_on === false && c.child_can_read === true, "switch not stored");
  assert((await can(friend, kid)) === "messages_off", "friend can still message a minor with messages off");
  assert((await can(kid, friend)) === "messages_off", "minor can still send with messages off");
  assert((await can(parent, kid)) === "ok", "parent cut off by their own switch");
  assert((await can(kid, parent)) === "ok", "minor cannot answer their parent");
  await asOwner();
  const logged = await one(`select count(*)::int n from horsegpt.audit_log where action = 'messages.parent_control' and actor = $1`, [parent]);
  assert(logged.n === 1, "parent switch not logged");
  await as("authenticated", parent);
  await db.query(`select horsegpt.guardian_message_controls_set($1, true, true)`, [kid]);
  assert((await can(friend, kid)) === "ok", "turning messages back on did not work");
});

await check("only the linked parent can read or change the switch; the controls table has no member access", async () => {
  await asOwner();
  const parent = await member();
  const stranger = await member();
  const kid = await teen();
  await linkParent(parent, kid);
  await as("authenticated", stranger);
  await mustFail(`select horsegpt.guardian_message_controls_set($1, false, true)`, [kid], /HG_NOT_PARENT/);
  await mustFail(`select * from horsegpt.guardian_message_controls($1)`, [kid], /HG_NOT_PARENT/);
  await as("authenticated", kid);
  await mustFail(`select horsegpt.guardian_message_controls_set($1, true, true)`, [kid], /HG_NOT_PARENT/);
  await mustFail(`select 1 from horsegpt_lockbox.minor_message_controls limit 1`, [], /permission denied/);
  await as("anon");
  await mustFail(`select horsegpt.dm_is_minor($1)`, [kid], /permission denied/);
});

await check("blocks still refuse, and a block wins over the parent link", async () => {
  await asOwner();
  const parent = await member();
  const kid = await teen();
  await linkParent(parent, kid);
  await as("authenticated", kid);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [parent]);
  assert((await can(parent, kid)) === "unavailable", "block ignored");
});

await finish();

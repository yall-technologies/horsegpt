// Messages change file M6 (20261219115000_horsegpt_messages_parent_door.sql): the linked parent sees every chat the teen
// can read (1:1, group, team, page), opens each one with sender names, and every look is logged. Nobody else can.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_parent_door.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member as newMember, birthDate, page } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const member = async (extra) => { await asOwner(); return newMember(extra); };
const teen = () => member({ is_18_plus: false, birth_date: birthDate(15) });
async function linkParent(parent, kid) {
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, approved_at)
    select p.link_id, c.link_id, now() from horsegpt_lockbox.links p, horsegpt_lockbox.links c where p.user_id = $1 and c.user_id = $2`, [parent, kid]);
}

await check("parent sees the teen's group chat, page updates and 1:1 chats, with names; every look logged", async () => {
  const [parent, coachOwner] = [await member(), await member()];
  const kid = await teen();
  await linkParent(parent, kid);
  const g = await makeGroup(coachOwner, "Youth Barrel Club", "open");
  await joinActive(g.id, kid);
  await as("authenticated", coachOwner);
  const gt = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  await db.query(`select horsegpt.dm_send_ex($1, 'Practice at four')`, [gt]);
  const pid = await page(coachOwner);
  await as("authenticated", kid);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('profile', $1)`, [pid]);
  await as("authenticated", coachOwner);
  await db.query(`select * from horsegpt.page_update_send($1, 'Clinic moved to Sunday')`, [pid]);
  const friendTeen = await teen();
  await as("authenticated", kid);
  const dt = (await one(`select horsegpt.dm_open($1) t`, [friendTeen])).t;
  await db.query(`select horsegpt.dm_send_ex($1, 'see you there')`, [dt]);
  await as("authenticated", parent);
  const list = await rows(`select * from horsegpt.guardian_teen_dm_threads($1)`, [kid]);
  const names = list.map((r) => r.other_name).join(" | ");
  assert(list.length === 3 && names.includes("Group chat: Youth Barrel Club") && names.includes("Page updates:"), `parent list wrong: ${names}`);
  const msgs = await rows(`select * from horsegpt.guardian_teen_dm_messages_ex($1, $2)`, [kid, gt]);
  assert(msgs.length === 1 && msgs[0].sender_name && !msgs[0].from_teen, "group messages wrong");
  assert((await rows(`select * from horsegpt.guardian_teen_dm_messages($1, $2)`, [kid, dt])).length === 1, "1:1 messages wrong");
  await asOwner();
  const views = await one(`select count(*)::int n from horsegpt_lockbox.guardian_views v join horsegpt_lockbox.links l on l.link_id = v.guardian_link where l.user_id = $1`, [parent]);
  assert(views.n === 3, `looks not logged: ${views.n}`);
});

await check("nobody but the linked parent gets in; a chat the teen can't read stays closed", async () => {
  const [parent, stranger, owner] = [await member(), await member(), await member()];
  const kid = await teen();
  await linkParent(parent, kid);
  const g = await makeGroup(owner, "Adults Only Talk", "open");
  await as("authenticated", owner);
  const gt = (await one(`select horsegpt.dm_group_open($1) t`, [g.id])).t;
  await as("authenticated", stranger);
  await mustFail(`select * from horsegpt.guardian_teen_dm_threads($1)`, [kid], /HG_NOT_PARENT/);
  await mustFail(`select * from horsegpt.guardian_teen_dm_messages_ex($1, $2)`, [kid, gt], /HG_NOT_PARENT/);
  await as("authenticated", parent);
  await mustFail(`select * from horsegpt.guardian_teen_dm_messages_ex($1, $2)`, [kid, gt], /HG_NOT_PARENT/);
  await mustFail(`select horsegpt.dm_thread_access_for($1, $2)`, [kid, gt], /permission denied/);
});

await finish();

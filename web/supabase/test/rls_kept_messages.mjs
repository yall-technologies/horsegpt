// Database tests: a deleted message stays readable for a linked parent and, once reported, for staff, whichever way it was deleted.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_kept_messages.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, linkParent, page, birthDate } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const COPIES = `select count(*)::int as n from horsegpt_lockbox.msg_removed where message_id = $1`;
const rows = async (who, sql, params = []) => { await as("authenticated", who); return (await db.query(sql, params)).rows; };
const idOf = async (who, sql, params) => (await rows(who, `select ${sql} as id`, params))[0].id;
const activity = async (parent, teen, words) => (await rows(parent, `select * from horsegpt.guardian_teen_activity($1)`, [teen])).filter((r) => r.detail?.includes(words));
const inChat = async (parent, teen, chat, words) => (await rows(parent, `select * from horsegpt.guardian_teen_dm_messages($1, $2)`, [teen, chat])).filter((r) => r.body?.includes(words));
/** The parent reads a deleted group message in the activity list, or in the chat itself once parents can open every chat. */
async function groupKept(parent, teen, group, words) {
  if ((await activity(parent, teen, words)).length === 1) return true;
  await asOwner();
  if (!(await one(`select to_regprocedure('horsegpt.guardian_msg_list(uuid,uuid,timestamptz,int)') is not null as here`)).here) return false;
  return (await rows(parent, `select * from horsegpt.guardian_msg_list($1, $2)`, [teen, group])).some((r) => r.body === words && r.removed);
}
const copies = async (id) => { await asOwner(); return count(COPIES, [id]); };
const report = (who, kind, id) => rows(who, `select horsegpt.report_item($1, $2, 'harassment')`, [kind, id]);
const follow = (who, whom) => rows(who, `insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [whom]);

async function family() {
  await asOwner();
  const [adult, parent, other] = [await member(), await member(), await member()];
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  await follow(teen, adult);
  await asOwner();
  await linkParent(parent, teen);
  return { adult, parent, other, teen };
}
async function barnOf(owner, ...team) {
  await asOwner();
  const barn = await page(owner);
  await asOwner();
  for (const p of team) await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, p, owner]);
  return barn;
}
async function groupOf(owner, ...people) {
  await asOwner();
  const { id } = await makeGroup(owner);
  for (const p of people) { await asOwner(); await joinActive(id, p); }
  return id;
}
async function staffReads(fn, target) {
  await asOwner();
  const admin = await member();
  await db.query(`insert into horsegpt.admins (user_id, role) values ($1, 'owner') on conflict do nothing`, [admin]);
  const { id } = await one(`select id from horsegpt.reports where target_id = $1`, [target]);
  return (await rows(admin, `select * from horsegpt.${fn}($1)`, [id]))[0];
}

await check("a private message either side deletes stays in the parent's view, and is gone for the two of them", async () => {
  const { adult, parent, teen } = await family();
  const chat = await idOf(teen, "horsegpt.dm_open($1)", [adult]);
  const theirs = await idOf(adult, "horsegpt.dm_send($1, 'adult words')", [chat]);
  const mine = await idOf(teen, "horsegpt.dm_send($1, 'teen words')", [chat]);
  await rows(adult, `select horsegpt.dm_delete_message($1)`, [theirs]);
  await rows(teen, `select horsegpt.dm_delete_message($1)`, [mine]);
  assert((await inChat(parent, teen, chat, "adult words")).length === 1, "the adult's words are gone for the parent");
  assert((await inChat(parent, teen, chat, "teen words")).length === 1, "the teen's words are gone for the parent");
  assert((await activity(parent, teen, "teen words")).length === 1, "the teen's words left the activity list");
  assert(Number((await rows(parent, `select * from horsegpt.guardian_teen_dm_threads($1)`, [teen]))[0].messages) === 2, "the count is wrong");
  for (const who of [adult, teen]) assert((await rows(who, `select * from horsegpt.dm_messages($1)`, [chat])).length === 0, "a member still sees it");
});

await check("a group message deleted by its sender stays in the parent's view", async () => {
  const { adult, parent, other, teen } = await family();
  const group = await groupOf(adult, teen, other);
  const id = await idOf(adult, "horsegpt.group_chat_send($1, 'group words')", [group]);
  await rows(adult, `select horsegpt.group_chat_delete($1)`, [id]);
  assert((await rows(other, `select * from horsegpt.group_chat_messages($1)`, [group])).length === 0, "members still see it");
  assert(await groupKept(parent, teen, group, "group words"), "the parent can't read it any more");
});

await check("a barn message to the team or to the teen alone stays in the parent's view", async () => {
  const { adult, parent, other, teen } = await family();
  const barn = await barnOf(adult, teen, other);
  const team = await idOf(adult, "horsegpt.barn_message_send($1, 'team words')", [barn]);
  const alone = await idOf(adult, "horsegpt.barn_message_send($1, 'alone words', $2)", [barn, teen]);
  await rows(adult, `delete from horsegpt.barn_messages where id = any ($1)`, [[team, alone]]);
  const [a] = await activity(parent, teen, "team words");
  const [b] = await activity(parent, teen, "alone words");
  assert(a?.kind === "group_message_received" && b?.kind === "direct_message_received", `lost or misplaced: ${a?.kind} ${b?.kind}`);
  assert((await rows(teen, `select id from horsegpt.barn_messages where barn_id = $1`, [barn])).length === 0, "members still see them");
});

await check("deleting the whole group or barn page keeps what the teen was part of", async () => {
  const { adult, parent, other, teen } = await family();
  const group = await groupOf(adult, teen, other);
  const barn = await barnOf(adult, teen, other);
  await idOf(adult, "horsegpt.group_chat_send($1, 'group words')", [group]);
  await idOf(adult, "horsegpt.barn_message_send($1, 'team words')", [barn]);
  await idOf(adult, "horsegpt.barn_message_send($1, 'alone words', $2)", [barn, teen]);
  const private_ = await idOf(adult, "horsegpt.barn_message_send($1, 'grown up words', $2)", [barn, other]);
  await rows(adult, `delete from horsegpt.groups where id = $1`, [group]);
  await rows(adult, `delete from horsegpt.profiles where id = $1`, [barn]);
  await asOwner();
  assert(await count(`select count(*) as n from horsegpt.profiles where id = $1`, [barn]) === 0, "the page is still there");
  for (const words of ["group words", "team words", "alone words"]) assert((await activity(parent, teen, words)).length === 1, `lost: ${words}`);
  assert((await activity(parent, teen, "grown up words")).length === 0, "the parent reads a note between two adults");
  assert(await copies(private_) === 0, "a note between two adults was kept");
});

await check("staff still read a reported message after its sender deletes it, or deletes the group", async () => {
  await asOwner();
  const [a, b] = [await member(), await member()];
  await follow(b, a);
  const chat = await idOf(b, "horsegpt.dm_open($1)", [a]);
  const dm = await idOf(a, "horsegpt.dm_send($1, 'rude words')", [chat]);
  await report(b, "message", dm);
  await rows(a, `select horsegpt.dm_delete_message($1)`, [dm]);
  assert((await staffReads("admin_reported_message", dm))?.body.includes("rude words"), "the private message is lost to staff");
  const group = await groupOf(a, b);
  const [one_, two] = [await idOf(a, "horsegpt.group_chat_send($1, 'first rude')", [group]), await idOf(a, "horsegpt.group_chat_send($1, 'second rude')", [group])];
  for (const id of [one_, two]) await report(b, "group_message", id);
  await rows(a, `select horsegpt.group_chat_delete($1)`, [one_]);
  await rows(a, `delete from horsegpt.groups where id = $1`, [group]);
  assert((await staffReads("admin_reported_group_item", two)).body.includes("second rude"), "the group's message is lost to staff");
  const first = await staffReads("admin_reported_group_item", one_);
  await asOwner();
  assert((await one(`select by_sender from horsegpt_lockbox.msg_removed where message_id = $1`, [one_])).by_sender, "it isn't noted that the sender took it away");
  assert(first.body.includes("first rude") && first.author === a && first.hidden, "the deleted message is lost to staff");
});

await check("between adults, with no report, a deleted message is gone for good", async () => {
  await asOwner();
  const [a, b] = [await member(), await member()];
  await follow(b, a);
  const chat = await idOf(b, "horsegpt.dm_open($1)", [a]);
  const dm = await idOf(a, "horsegpt.dm_send($1, 'plain')", [chat]);
  await rows(a, `select horsegpt.dm_delete_message($1)`, [dm]);
  const group = await groupOf(a, b);
  const msg = await idOf(a, "horsegpt.group_chat_send($1, 'plain')", [group]);
  await rows(a, `delete from horsegpt.groups where id = $1`, [group]);
  assert(await copies(dm) === 0 && await copies(msg) === 0, "a copy was kept");
});

await check("no member and no other parent can read the copies", async () => {
  const { adult, other, teen } = await family();
  const chat = await idOf(teen, "horsegpt.dm_open($1)", [adult]);
  for (const who of [adult, other, teen]) {
    await as("authenticated", who);
    await mustFail(`select * from horsegpt_lockbox.msg_removed`, [], /permission denied/);
    await mustFail(`select horsegpt._kept_for('dm', $1, '{}')`, [chat], /permission denied/);
    await mustFail(`select * from horsegpt.guardian_teen_dm_messages($1, $2)`, [teen, chat], /HG_NOT_PARENT/);
  }
});

await check("an account that is removed for good takes its own copies along, and nothing stops the removal", async () => {
  const { adult, parent, other, teen } = await family();
  const group = await groupOf(adult, teen, other);
  await idOf(adult, "horsegpt.group_chat_send($1, 'owner words')", [group]);
  await idOf(other, "horsegpt.group_chat_send($1, 'member words')", [group]);
  await asOwner();
  await db.query(`delete from auth.users where id = $1`, [adult]);
  assert((await activity(parent, teen, "owner words")).length === 0, "a removed account's words were kept");
  assert((await activity(parent, teen, "member words")).length === 1, "another member's words went with the owner's account");
});

await finish();

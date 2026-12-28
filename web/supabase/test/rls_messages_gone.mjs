// Database tests for the Messages app, part 6: what stays readable after a child leaves a chat, sent files, and removing a closed account.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_gone.mjs
import { check, db, as, asOwner, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, linkParent, page } from "./harness/profiles_social-helpers.mjs";
import { follow, groupOf, rows, send, teenAccount } from "./harness/messages-helpers.mjs";

const TABLE = { group: "horsegpt_lockbox.group_messages", barn: "horsegpt.barn_messages" };
async function barnOf(owner, ...team) {
  await asOwner();
  const barn = await page(owner);
  await asOwner();
  for (const p of team) await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, p, owner]);
  return barn;
}
async function family() {
  await asOwner();
  const [adult, parent, other, stranger] = [await member(), await member(), await member(), await member()];
  const teen = await teenAccount();
  await follow(teen, adult);
  await asOwner();
  await linkParent(parent, teen);
  return { adult, parent, other, stranger, teen };
}
const OUT = {
  group: async (adult, teen, chat) => { await asOwner(); await db.query(`delete from horsegpt.group_members where group_id = $1 and user_id = $2`, [chat, teen]); },
  barn: async (adult, teen, chat) => {
    await asOwner();
    const { id } = await one(`select id from horsegpt.barn_members where barn_id = $1 and user_id = $2`, [chat, teen]);
    await rows(adult, `select horsegpt.barn_member_remove($1)`, [id]);
  },
};
const later = async (kind, id) => { await asOwner(); await db.query(`update ${TABLE[kind]} set created_at = clock_timestamp() + interval '1 minute' where id = $1`, [id]); };
const listed = async (parent, teen, chat) => (await rows(parent, `select * from horsegpt.guardian_msg_chats($1)`, [teen])).find((c) => c.chat === chat);
const read = async (parent, teen, chat) => (await rows(parent, `select body from horsegpt.guardian_msg_list($1, $2)`, [teen, chat])).map((r) => r.body);
const activity = async (parent, teen) => JSON.stringify(await rows(parent, `select * from horsegpt.guardian_teen_activity($1)`, [teen]));

for (const kind of ["group", "barn"]) {
  await check(`a parent keeps reading a ${kind} chat up to the moment the child is taken out, and nothing after it`, async () => {
    const { adult, parent, other, teen } = await family();
    const chat = await (kind === "group" ? groupOf : barnOf)(adult, teen, other);
    await send(adult, chat, "said before");
    const taken = await send(adult, chat, "taken back afterwards");
    await OUT[kind](adult, teen, chat);
    await rows(adult, `select horsegpt.msg_delete($1)`, [taken]);
    await later(kind, await send(adult, chat, "said afterwards"));
    const seen = await listed(parent, teen, chat);
    assert(seen?.left_at && seen.messages >= 1, `the chat left the parent's list: ${JSON.stringify(seen)}`);
    const words = await read(parent, teen, chat);
    assert(words.includes("said before") && words.includes("taken back afterwards"), `lost: ${words}`);
    assert(!words.includes("said afterwards"), "the parent reads what came after");
    const all = await activity(parent, teen);
    assert(all.includes("said before") && !all.includes("said afterwards"), "the activity list is wrong");
    assert((await rows(teen, `select horsegpt.msg_kind($1) as k`, [chat]))[0].k === null, "the child is still in the chat");
  });
}

await check("a child who comes back is in the chat again, and one the barn's owner blocks is cut off from that moment", async () => {
  const { adult, parent, other, teen } = await family();
  const group = await groupOf(adult, teen, other);
  await OUT.group(adult, teen, group);
  await asOwner();
  await db.query(`insert into horsegpt.group_members (group_id, user_id, status) values ($1, $2, 'active')`, [group, teen]);
  assert((await listed(parent, teen, group)).left_at === null, "the parent sees the chat as left");
  const barn = await barnOf(adult, teen, other);
  await send(adult, barn, "said before");
  await rows(adult, `insert into horsegpt.blocks (blocked) values ($1)`, [teen]);
  await later("barn", await send(adult, barn, "said afterwards"));
  const words = await read(parent, teen, barn);
  assert(words.includes("said before") && !words.includes("said afterwards"), `wrong: ${words}`);
});

await check("only a linked parent reads a chat the child left, and grown-ups leaving are not noted", async () => {
  const { adult, other, stranger, teen } = await family();
  const chat = await groupOf(adult, teen, other);
  for (const p of [teen, other]) await OUT.group(adult, p, chat);
  await asOwner();
  assert((await one(`select count(*)::int as n from horsegpt_lockbox.minor_chats_left where chat = $1`, [chat])).n === 1, "a grown-up was noted");
  for (const who of [adult, stranger, teen]) {
    await as("authenticated", who);
    for (const sql of [`select * from horsegpt.guardian_msg_list($1, $2)`, `select horsegpt._parent_chats($1), $2::uuid`, `select * from horsegpt_lockbox.minor_chats_left where $1::uuid is not null and chat = $2`]) {
      await db.query("savepoint t");
      let open = true;
      try { await db.query(sql, [teen, chat]); } catch { open = false; }
      await db.query("rollback to savepoint t");
      assert(!open, `someone else could run ${sql}`);
    }
  }
});

await check("a sent photo can't be deleted under its message; an unsent one can, and a parent still opens it after the child left", async () => {
  const { adult, parent, other, teen } = await family();
  const friends = (await rows(teen, `select horsegpt.dm_open($1) as id`, [adult]))[0].id;
  const group = await groupOf(adult, teen, other);
  const put = async (chat, name) => { const path = `${chat}/${adult}/${name}`; await rows(adult, `insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [path]); return path; };
  const there = async (path) => { await asOwner(); return (await one(`select count(*)::int as n from storage.objects where name = $1`, [path])).n === 1; };
  const sees = async (path) => (await rows(parent, `select 1 from storage.objects where name = $1`, [path])).length === 1;
  const sent = [];
  for (const chat of [friends, group]) {
    const [path, draft] = [await put(chat, "sent.jpg"), await put(chat, "draft.jpg")];
    await send(adult, chat, "look", { attachments: [{ kind: "photo", path, name: "sent.jpg" }] });
    await rows(adult, `delete from storage.objects where name = any ($1)`, [[path, draft]]);
    assert(await there(path), "a sent photo was deleted");
    assert(!(await there(draft)), "an unsent photo can't be deleted");
    sent.push(path);
  }
  await OUT.group(adult, teen, group);
  const after = await put(group, "after.jpg");
  await later("group", await send(adult, group, "more", { attachments: [{ kind: "photo", path: after, name: "after.jpg" }] }));
  assert(await sees(sent[1]), "the parent can't open the photo any more");
  assert(!(await sees(after)), "the parent opens a photo sent after the child left");
});

await check("removing a closed account for good works for the owner of a horse, a group and a barn with a team", async () => {
  await asOwner();
  const [owner, hand] = [await member(), await member()];
  await barnOf(owner, hand);
  const group = await groupOf(owner, hand);
  await asOwner();
  await db.query(`update horsegpt.group_members set invited_by = $2 where group_id = $1`, [group, owner]);
  const horse = (await rows(owner, `insert into horsegpt.animals (name) values ('Sample Dusty Echo') returning id`))[0].id;
  await asOwner();
  await db.query("set local session_replication_role = replica"); // its guard writes in whoever is signed in
  await db.query(`insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, created_by) values ($1, current_date, 'other', 'First win', $2)`, [horse, owner]);
  await db.query("set local session_replication_role = origin");
  await db.query(`select set_config('horsegpt.allow_status_change', 'on', true)`);
  await db.query(`update horsegpt.accounts set status = 'closed', closed_at = now() - interval '91 days', reactivate_until = now() - interval '1 day' where user_id = $1`, [owner]);
  const purge = async () => (await one(`select horsegpt.service_purge_closed_accounts() as n`)).n;
  assert((await purge()) === 0, "it removed someone while the setting is off");
  await db.query(`update horsegpt.system_settings set value = 'true'::jsonb where key = 'delete_closed_accounts'`);
  assert((await purge()) === 1, "it removed the wrong number");
  assert((await one(`select count(*)::int as n from auth.users where id = any ($1)`, [[owner, hand]])).n === 1, "the owner is still there, or the team member went too");
});

await finish();

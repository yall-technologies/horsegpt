// Database tests for the parent rule in shared chats (D-44, migration 20261224121000): group chat, group posts and the
// barn team chat. With only two people in one it is a private chat, so the same rule holds.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_minor_group_chats.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, member, birthDate, linkParent, page } from "./harness/profiles_social-helpers.mjs";
import { makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";

const RULE = /youth_rule/;
const CHAT = `select horsegpt.group_chat_send($1, $2)`;
const POST = `select horsegpt.group_post_add($1, $2)`;
const BARN = `select horsegpt.barn_message_send($1, $2)`;
const teenAccount = () => member({ is_18_plus: false, birth_date: birthDate(15) });
const follow = async (who, whom) => {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [whom]);
};
async function pair() {
  await asOwner();
  const [adult, teen] = [await member(), await teenAccount()];
  await follow(teen, adult);
  const group = (await makeGroup(adult)).id;
  await joinActive(group, teen);
  return { adult, teen, group };
}

await check("a two-person group: adult and teen can't chat or post without a parent, both directions", async () => {
  const { adult, teen, group } = await pair();
  for (const who of [adult, teen]) {
    await as("authenticated", who);
    await mustFail(CHAT, [group, "hi"], RULE);
    await mustFail(POST, [group, "hi"], RULE);
  }
});

await check("a linked parent opens it, and ending the link closes it again", async () => {
  const { adult, teen, group } = await pair();
  await asOwner();
  await linkParent(await member(), teen);
  await as("authenticated", adult);
  await db.query(CHAT, [group, "gate opens at 7"]);
  await db.query(POST, [group, "bring boots"]);
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now()`);
  await as("authenticated", adult);
  await mustFail(CHAT, [group, "hi"], RULE);
});

await check("three people chat as before; a closed account doesn't count as the third", async () => {
  const { adult, group } = await pair();
  await asOwner();
  const third = await member();
  await joinActive(group, third);
  await as("authenticated", adult);
  await db.query(CHAT, [group, "all welcome"]);
  await asOwner();
  // only an admin action can suspend, so the test sets the status directly
  await db.query(`set local session_replication_role = replica`);
  await db.query(`update horsegpt.accounts set status = 'closed' where user_id = $1`, [third]);
  await db.query(`set local session_replication_role = origin`);
  await as("authenticated", adult);
  await mustFail(CHAT, [group, "just us"], RULE);
});

await check("two adults, a parent with their teen, and someone alone in a group all chat freely", async () => {
  await asOwner();
  const [adult, friend, parent, teen] = [await member(), await member(), await member(), await teenAccount()];
  const alone = (await makeGroup(adult)).id;
  await db.query(CHAT, [alone, "first post"]);
  await joinActive(alone, friend);
  await as("authenticated", friend);
  await db.query(CHAT, [alone, "hello"]);
  const family = (await makeGroup(parent)).id;
  await joinActive(family, teen);
  await linkParent(parent, teen);
  await as("authenticated", teen);
  await db.query(CHAT, [family, "home by 6"]);
});

await check("barn team chat with only two people follows the same rule", async () => {
  await asOwner();
  const [adult, teen] = [await member(), await teenAccount()];
  const barn = await page(adult);
  await asOwner();
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, teen, adult]);
  for (const who of [adult, teen]) {
    await as("authenticated", who);
    await mustFail(BARN, [barn, "hi"], RULE);
  }
  await asOwner();
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, await member(), adult]);
  await as("authenticated", adult);
  await db.query(BARN, [barn, "feed at 6"]);
});

await check("the linked parent sees group chat, group posts and barn team messages the teen gets; others can't", async () => {
  const { adult, teen, group } = await pair();
  await asOwner();
  const parent = await member();
  await linkParent(parent, teen);
  const barn = await page(adult);
  await asOwner();
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, teen, adult]);
  await as("authenticated", adult);
  await db.query(CHAT, [group, "chat words"]);
  await db.query(POST, [group, "post words"]);
  await db.query(BARN, [barn, "barn words"]);
  await as("authenticated", parent);
  const seen = (await db.query(`select kind, detail from horsegpt.guardian_teen_activity($1, 50)`, [teen])).rows;
  for (const words of ["chat words", "post words", "barn words"]) {
    assert(seen.some((r) => r.kind === "group_message_received" && r.detail.includes(words)), `${words} missing`);
  }
  await as("authenticated", adult);
  await mustFail(`select * from horsegpt.guardian_teen_activity($1, 50)`, [teen], /.+/);
  await mustFail(`select horsegpt.pair_chat_rule(array[$1::uuid])`, [teen], /permission denied/);
});

// Everything in one test shares one clock, so the words are dated an hour back, before the teen joined.
const hourBack = async (table, column, words) => {
  await asOwner();
  await db.query(`set local session_replication_role = replica`);
  await db.query(`update ${table} set created_at = now() - interval '1 hour' where ${column} = $1`, [words]);
  await db.query(`set local session_replication_role = origin`);
};

await check("in a two-person group neither reads the other's words, in the lists or straight from the table, until a parent is linked", async () => {
  await asOwner();
  const [adult, teen] = [await member(), await teenAccount()];
  const group = (await makeGroup(adult)).id;
  await as("authenticated", adult);
  await db.query(CHAT, [group, "alone chat"]);
  await db.query(POST, [group, "alone post"]);
  await hourBack("horsegpt_lockbox.group_messages", "body", "alone chat");
  await hourBack("horsegpt.group_posts", "body", "alone post");
  await joinActive(group, teen);
  const seen = async (who) => {
    await as("authenticated", who);
    const table = await db.query(`select body from horsegpt.group_posts where group_id = $1`, [group]);
    const [chat, posts, mine] = [await db.query(`select body from horsegpt.group_chat_messages($1)`, [group]), await db.query(`select body from horsegpt.group_post_list($1)`, [group]),
      await one(`select unread from horsegpt.my_groups() where id = $1`, [group])];
    return { chat: chat.rows.length, posts: posts.rows.length, table: table.rows.length, unread: mine.unread };
  };
  const before = await seen(teen);
  assert(before.chat === 0 && before.posts === 0 && before.table === 0 && before.unread === 0, `the teen saw ${JSON.stringify(before)}`);
  const own = await seen(adult);
  assert(own.chat === 1 && own.posts === 1 && own.table === 1, "the writer lost their own words");
  await asOwner();
  const parent = await member();
  await linkParent(parent, teen);
  await follow(teen, adult);
  const after = await seen(teen);
  assert(after.chat === 1 && after.posts === 1 && after.table === 1, `with a parent: ${JSON.stringify(after)}`);
});

await check("the same in a barn team chat; an adult who joins sees the old words", async () => {
  for (const [who, expected] of [[teenAccount, 0], [member, 1]]) {
    await asOwner();
    const [adult, joins] = [await member(), await who()];
    const barn = await page(adult);
    await as("authenticated", adult);
    await db.query(BARN, [barn, "alone barn"]);
    await hourBack("horsegpt.barn_messages", "body", "alone barn");
    await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, joins, adult]);
    await as("authenticated", joins);
    const got = (await db.query(`select body from horsegpt.barn_messages where barn_id = $1`, [barn])).rows.length;
    assert(got === expected, `${got} seen, ${expected} expected`);
  }
});

await check("no road into a barn team opens what was written before: made staff later, unblocked, or the writer has left", async () => {
  const words = async (who, barn) => { await as("authenticated", who); return (await db.query(`select body from horsegpt.barn_messages where barn_id = $1`, [barn])).rows.length; };
  await asOwner();
  const [adult, teen] = [await member(), await teenAccount()];
  const barn = await page(adult);
  await asOwner();
  const row = await one(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'client', $3, now()) returning id`, [barn, teen, adult]);
  await as("authenticated", adult);
  await db.query(BARN, [barn, "just between us"]);
  await db.query(`select horsegpt.barn_member_update($1, 'staff')`, [row.id]);
  assert(await words(teen, barn) === 0, "a client made staff read it");
  await as("authenticated", adult);
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [adult, teen]);
  await db.query(BARN, [barn, "while blocked"]);
  await db.query(`delete from horsegpt.blocks where blocker = $1`, [adult]);
  assert(await words(teen, barn) === 0, "an unblocked teen read it");
  await asOwner();
  const helper = await member();
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, helper, adult]);
  assert(await words(teen, barn) === 2, "with three on the team it is a team chat again");
  await asOwner();
  await linkParent(await member(), teen);
  await follow(teen, adult);
  await asOwner();
  await db.query(`update horsegpt.barn_members set removed_at = now() where user_id = $1`, [helper]);
  assert(await words(teen, barn) === 2, "with a parent linked the two may read each other");
});

await check("words left behind by an adult who is gone from the group stay unseen by the one teen in it", async () => {
  const { adult, teen, group } = await pair();
  await asOwner();
  const third = await member();
  await joinActive(group, third);
  await as("authenticated", third);
  await db.query(POST, [group, "bye all"]);
  await asOwner();
  await db.query(`delete from horsegpt.group_members where group_id = $1 and user_id = $2`, [group, third]);
  await as("authenticated", teen);
  assert((await db.query(`select 1 from horsegpt.group_posts where group_id = $1`, [group])).rows.length === 1, "three were part of it, so it stays a group's words");
  await asOwner();
  await db.query(`delete from horsegpt.group_members where group_id = $1 and user_id = $2`, [group, adult]);
  await as("authenticated", teen);
  assert((await db.query(`select 1 from horsegpt.group_posts where group_id = $1`, [group])).rows.length === 0, "the teen alone with a stranger's words");
});

await check("a busy group never pushes the teen's follows off the parent's page", async () => {
  const { adult, teen, group } = await pair();
  await asOwner();
  const parent = await member();
  await linkParent(parent, teen);
  await db.query(`set local session_replication_role = replica`);
  await db.query(`insert into horsegpt.group_posts (group_id, author, body, created_at) select $1, $2, 'post ' || n, now() + make_interval(secs => n) from generate_series(1, 60) n`, [group, adult]);
  await db.query(`set local session_replication_role = origin`);
  await as("authenticated", parent);
  const seen = (await db.query(`select kind, detail from horsegpt.guardian_teen_activity($1, 50)`, [teen])).rows;
  const of = (kind) => seen.filter((r) => r.kind === kind);
  assert(of("follows").length === 1, "the follow is gone");
  assert(of("group_message_received").length === 50 && of("group_message_received")[0].detail.includes("post 60"), "the newest 50 of the group");
});

await check("how many a member can send in a day follows the Admin setting", async () => {
  await asOwner();
  const [a, b] = [await member(), await member()];
  const [group, barn] = [(await makeGroup(a)).id, await page(a)];
  await joinActive(group, b);
  for (const [key, sql, where] of [["group_chat_messages_per_day", CHAT, group], ["group_posts_per_day", POST, group], ["barn_messages_per_day", BARN, barn]]) {
    await asOwner();
    await db.query(`update horsegpt.system_settings set value = '1'::jsonb where key = $1`, [key]);
    await as("authenticated", a);
    await db.query(sql, [where, "first"]);
    await mustFail(sql, [where, "second"], /HG_RATE_LIMIT: 1 /);
    await asOwner();
    await db.query(`update horsegpt.system_settings set value = '2'::jsonb where key = $1`, [key]);
    await as("authenticated", a);
    await db.query(sql, [where, "second"]);
  }
});

await check("Admin can make the parent rule cover bigger chats, and it never goes below two people", async () => {
  const { adult, teen, group } = await pair();
  const other = await member();
  await joinActive(group, other);
  const size = async (n) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $1::jsonb where key = 'parent_rule_chat_people'`, [String(n)]); };
  await as("authenticated", teen); await db.query(CHAT, [group, "three of us"]);
  await size(3);
  await as("authenticated", teen); await mustFail(CHAT, [group, "hi"], RULE);
  await as("authenticated", adult); await mustFail(CHAT, [group, "hi"], RULE);
  await as("authenticated", other); await mustFail(CHAT, [group, "hi"], RULE);
  await size(2);
  await as("authenticated", teen); await db.query(CHAT, [group, "three again"]);
});

await finish();

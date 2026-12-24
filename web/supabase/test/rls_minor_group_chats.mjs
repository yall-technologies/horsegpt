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

await finish();

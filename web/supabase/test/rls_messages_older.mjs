// Database tests for the Messages app, part 4: the older chat functions agree with the new ones while the old screens still call them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_older.mjs
import { check, asOwner, finish } from "./harness/rls-harness.mjs";
import { assert, member, linkParent } from "./harness/profiles_social-helpers.mjs";
import { follow, groupOf, rows, send, teenAccount } from "./harness/messages-helpers.mjs";

await check("a deleted message is gone from the older lists too, for its sender as well", async () => {
  await asOwner();
  const [adult, parent, other] = [await member(), await member(), await member()];
  const teen = await teenAccount();
  await follow(teen, adult);
  await asOwner();
  await linkParent(parent, teen);
  const chat = (await rows(teen, `select horsegpt.dm_open($1) as id`, [adult]))[0].id;
  const group = await groupOf(adult, teen, other);
  await send(adult, chat, "stays");
  for (const [place, list, gone] of [[chat, "dm_messages", "dm_delete_message"], [group, "group_chat_messages", "group_chat_delete"]]) {
    const id = await send(adult, place, "taken back");
    await rows(adult, `select horsegpt.${gone}($1)`, [id]);
    for (const who of [adult, teen]) assert(!(await rows(who, `select * from horsegpt.${list}($1)`, [place])).some((r) => r.body === "taken back"), `${list} still shows it`);
  }
  assert((await rows(adult, `select * from horsegpt.dm_threads()`))[0].preview !== "taken back", "the list of chats still shows it");
});

await finish();

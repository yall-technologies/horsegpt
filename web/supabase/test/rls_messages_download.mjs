// Database tests for Messages in "download my data": my own words and choices are in it, and nobody else's.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_download.mjs
import { readdirSync, readFileSync } from "node:fs";
import { check, db, asOwner, finish } from "./harness/rls-harness.mjs";
import { assert, linkParent, member, one, page } from "./harness/profiles_social-helpers.mjs";
import { follow, friends, groupOf, rows, send, teenAccount } from "./harness/messages-helpers.mjs";

const mine = async (who) => (await rows(who, `select horsegpt.my_data_export() as x`))[0].x;
// Not a member's own: when a chat last changed, and what is kept for a linked parent or for staff.
const NOT_A_MEMBERS = ["msg_beat", "msg_later_timer", "msg_removed", "minor_chats_left"];

await check("every table Messages added is in the download, or listed as not a member's own", async () => {
  await asOwner();
  const { prosrc } = await one(`select prosrc from pg_proc where oid = 'horsegpt.my_data_export()'::regprocedure`);
  const dir = new URL("../migrations/", import.meta.url);
  const tables = readdirSync(dir).filter((f) => f.includes("_horsegpt_messages_"))
    .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/create table if not exists horsegpt\w*\.(\w+)/g)].map((m) => m[1]));
  assert(tables.length > 12, `only ${tables.length} tables looked at`);
  const left = tables.filter((t) => !NOT_A_MEMBERS.includes(t) && !new RegExp(`\\b${t}\\b`).test(prosrc));
  assert(left.length === 0, `not in the download: ${left.join(", ")}`);
});

await check("what I wrote, changed, picked, saved, set and planned is in mine, and not in the other person's", async () => {
  const { a, b, chat } = await friends();
  const theirs = await send(b, chat, "Bring the trailer");
  const id = await send(a, chat, "First words", { reply_to: theirs });
  await rows(a, `select horsegpt.msg_edit($1, 'Second words')`, [id]);
  await rows(a, `select horsegpt.msg_react($1, 'like')`, [theirs]);
  await rows(a, `select horsegpt.msg_mark($1, 'saved', true)`, [theirs]);
  await rows(a, `select horsegpt.msg_set($1, 'nickname', 'Hauler')`, [chat]);
  await rows(a, `select horsegpt.msg_prefs_save(false, true, 'everyone')`);
  await rows(a, `select horsegpt.msg_later_add($1, 'send', 'Later words', now() + interval '1 day')`, [chat]);
  const poll = await send(b, chat, null, { card: { kind: "poll", title: "Which day?", options: ["Friday", "Saturday"] } });
  await rows(a, `select horsegpt.msg_vote($1, 1, true)`, [poll]);
  const x = await mine(a);
  assert(x.messages_sent.length === 1 && x.messages_sent[0].body === "Second words", JSON.stringify(x.messages_sent));
  assert(x.message_files_and_replies[0].reply_to === theirs && x.message_earlier_words[0].body === "First words", "the reply or the earlier words are missing");
  for (const k of ["message_reactions", "messages_saved", "messages_for_later", "message_settings", "message_poll_votes"]) assert(x[k].length === 1, `${k}: ${x[k].length}`);
  assert(x.chat_choices[0].nickname === "Hauler" && x.message_settings[0].receipts === false, "a choice is wrong");
  assert(!JSON.stringify(x).includes("Bring the trailer") && !/"(link_id|sender_link|client_id|typing_at)"/.test(JSON.stringify(x.message_files_and_replies.concat(x.chat_choices, x.messages_saved))), "someone else's words or an inside number got in");
  const other = JSON.stringify(await mine(b));
  for (const words of ["First words", "Second words", "Later words", "Hauler"]) assert(!other.includes(words), `the other person's download has "${words}"`);
});

await check("group and barn messages I sent are in it, and a message I deleted is not, whoever was in the chat", async () => {
  await asOwner();
  const [me, owner] = [await member(), await member()];
  const group = await groupOf(owner, me);
  await asOwner();
  const barn = await page(owner);
  await asOwner();
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, me, owner]);
  await send(me, group, "To the group");
  await send(me, barn, "To the barn");
  await send(owner, group, "From the owner");
  for (const chat of [group, barn]) await rows(me, `select horsegpt.msg_delete($1)`, [await send(me, chat, "Taken back")]);
  await asOwner();
  const teen = await teenAccount();
  await follow(teen, me);
  await asOwner();
  await linkParent(owner, teen);
  const chat = (await rows(me, `select horsegpt.dm_open($1) as id`, [teen]))[0].id;
  await rows(me, `select horsegpt.msg_delete($1)`, [await send(me, chat, "Taken back")]);
  const x = await mine(me);
  assert(x.group_messages_sent.length === 1 && x.group_messages_sent[0].body === "To the group", JSON.stringify(x.group_messages_sent));
  assert(x.barn_messages_sent.length === 1 && x.messages_sent.length === 0, "the barn message is missing or a deleted one is there");
  assert(!/Taken back|From the owner/.test(JSON.stringify(x)), "a deleted message or someone else's words got in");
});

await check("a page's replies and updates go with its owner; a parent's rules show to the parent and the child only", async () => {
  await asOwner();
  const [owner, stranger, parent] = [await member(), await member(), await member()];
  const shop = await page(owner, "business");
  await asOwner();
  await db.query(`insert into horsegpt_lockbox.page_reply_setup (page_id, hello) values ($1, 'Hello from the shop')`, [shop]);
  await db.query(`insert into horsegpt_lockbox.page_replies (page_id, label, body) values ($1, 'Hours', 'Open at eight')`, [shop]);
  await db.query(`insert into horsegpt_lockbox.page_message_updates (page_id, author_link, body) values ($1, horsegpt._msg_link($2), 'New hay is in')`, [shop, owner]);
  const teen = await teenAccount();
  await asOwner();
  await linkParent(parent, teen);
  await rows(parent, `select horsegpt.guardian_msg_rules_set($1, true, false)`, [teen]);
  const [o, s, p, t] = [await mine(owner), await mine(stranger), await mine(parent), await mine(teen)];
  assert(o.page_automatic_replies.length === 1 && o.page_saved_replies.length === 1 && o.page_updates_sent.length === 1, "the owner misses a page's words");
  assert(p.message_rules_for_a_child.length === 1 && t.message_rules_for_a_child.length === 1 && p.message_rules_for_a_child[0].private_off, "the rules are missing");
  for (const k of ["page_automatic_replies", "page_saved_replies", "page_updates_sent", "message_rules_for_a_child"]) assert(s[k].length === 0, `a stranger's download has ${k}`);
});

await finish();

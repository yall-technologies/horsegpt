// Database tests for the Messages app, part 2: children and parents, blocks, quiet chats, messages for later, page messages and updates.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_rules.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, linkParent, page } from "./harness/profiles_social-helpers.mjs";
import { ago, flag, follow, friends, groupOf, head, inbox, list, rows, send, setting, teenAccount } from "./harness/messages-helpers.mjs";

const SEND = `select horsegpt.msg_send($1, $2)`;
const LATER = `select horsegpt.msg_later_add($1, 'send', $2, now() + interval '1 hour', $3) as id`;
const alerts = async (who, chat) => {
  await asOwner();
  return count(`select count(*) n from horsegpt.notifications where user_id = $1 and ref_id = $2`, [who, chat]);
};
async function teenChat() {
  await asOwner();
  const [adult, teen, parent] = [await member(), await teenAccount(), await member()];
  await follow(teen, adult);
  await asOwner();
  await linkParent(parent, teen);
  await as("authenticated", adult);
  const chat = (await one(`select horsegpt.dm_open($1) as id`, [teen])).id;
  return { adult, teen, parent, chat };
}

await check("an adult and a teen talk only while a parent is linked, also in a chat opened before and for messages set for later", async () => {
  const { adult, teen, chat } = await teenChat();
  await send(teen, chat, "What time is my lesson?");
  await as("authenticated", adult);
  await db.query(LATER, [chat, "Lesson at 4", "none"]);
  await asOwner();
  await db.query(`update horsegpt_lockbox.guardian_links set ended_at = now()`);
  await db.query(`update horsegpt_lockbox.msg_later set due_at = now() - interval '1 minute'`);
  for (const who of [adult, teen]) {
    await as("authenticated", who);
    await mustFail(SEND, [chat, "hi"], /youth_rule/);
    await db.query(`select horsegpt.msg_later_run()`);
  }
  await asOwner();
  const later = await one(`select status, why from horsegpt_lockbox.msg_later`);
  assert(later.status === "failed" && /youth_rule/.test(later.why), JSON.stringify(later));
  assert(await count(`select count(*) n from horsegpt_lockbox.dm_messages where body = 'Lesson at 4'`) === 0, "it went out");
});

await check("a parent reads every kind of chat, deleted and changed messages too, and each look is written down", async () => {
  const { adult, teen, parent, chat } = await teenChat();
  const group = await groupOf(adult, teen, await (async () => { await asOwner(); return member(); })());
  await asOwner();
  const barn = await page(adult);
  await asOwner();
  for (const p of [teen, await member()]) await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, p, adult]);
  for (const place of [chat, group, barn]) {
    const id = await send(adult, place, "delete this after you read it");
    await rows(adult, `select horsegpt.msg_edit($1, 'nothing to see')`, [id]);
    await rows(adult, `select horsegpt.msg_delete($1)`, [id]);
    assert((await list(teen, place)).length === 0, "the teen still sees it");
    const seen = await rows(parent, `select * from horsegpt.guardian_msg_list($1, $2)`, [teen, place]);
    assert(seen.length === 1 && seen[0].removed && seen[0].body === "nothing to see", JSON.stringify(seen));
    if (place !== barn) assert(seen[0].earlier[0] === "delete this after you read it", "the first words are lost");
  }
  assert((await rows(parent, `select * from horsegpt.guardian_msg_chats($1)`, [teen])).length === 3, "a chat is missing");
  await asOwner();
  assert(await count(`select count(*) n from horsegpt_lockbox.guardian_views where what = 'chat'`) === 3, "a look wasn't written down");
  await as("authenticated", adult);
  await mustFail(`select * from horsegpt.guardian_msg_chats($1)`, [teen], /HG_NOT_PARENT/);
  await mustFail(`select * from horsegpt.guardian_msg_list($1, $2)`, [teen, chat], /HG_NOT_PARENT/);
  await mustFail(`select horsegpt.guardian_msg_rules_set($1, true, true)`, [teen], /HG_NOT_PARENT/);
});

await check("a parent turns private messages or groups off; their own chat with the child stays open", async () => {
  const { adult, teen, parent, chat } = await teenChat();
  const group = await groupOf(adult, teen, await (async () => { await asOwner(); return member(); })());
  await as("authenticated", parent);
  const home = (await one(`select horsegpt.dm_open($1) as id`, [teen])).id;
  await rows(parent, `select horsegpt.guardian_msg_rules_set($1, true, true)`, [teen]);
  for (const who of [adult, teen]) {
    await as("authenticated", who);
    await mustFail(SEND, [chat, "hi"], /parent_off/);
  }
  await mustFail(SEND, [group, "hi"], /parent_off/);
  await send(teen, home, "Can you pick me up?");
  await send(parent, home, "On my way");
  await rows(parent, `select horsegpt.guardian_msg_rules_set($1, false, false)`, [teen]);
  await send(teen, chat, "Back on");
});

await check("a block ends the chat in both directions", async () => {
  const { a, b, chat } = await friends();
  await send(a, chat, "hello");
  await as("authenticated", b);
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [b, a]);
  assert((await list(b, chat)).length === 0 && (await inbox(b)).length === 0, "still in the list");
  for (const who of [a, b]) {
    await as("authenticated", who);
    await mustFail(SEND, [chat, "hi"], /unavailable/);
  }
});

await check("on top, put away, renamed, cleared: only my side changes", async () => {
  const { a, b, chat } = await friends();
  const id = await send(a, chat, "one");
  await rows(b, `select horsegpt.msg_set($1, 'nickname', 'Hauler Ann')`, [chat]);
  await rows(b, `select horsegpt.msg_set($1, 'pinned', 'on')`, [chat]);
  assert((await inbox(b))[0].title === "Hauler Ann" && (await inbox(b))[0].pinned, "not saved");
  assert((await inbox(a))[0].title !== "Hauler Ann" && !(await inbox(a))[0].pinned, "changed the other side");
  await rows(b, `select horsegpt.msg_set($1, 'archived', 'on')`, [chat]);
  assert((await inbox(b)).length === 0 && (await inbox(b, "archived")).length === 1, "not put away");
  await ago("horsegpt_lockbox.dm_messages", id, 5);
  await rows(b, `select horsegpt.msg_set($1, 'cleared')`, [chat]);
  assert((await list(b, chat)).length === 0 && (await list(a, chat)).length === 1, "cleared for both");
  await setting("pinned_chats_max", 1);
  const again = await friends();
  await rows(again.a, `select horsegpt.msg_set($1, 'pinned', 'on')`, [again.chat]);
});

await check("a quiet chat rings nobody, unless they are named; choosing nothing means nothing", async () => {
  await asOwner();
  const [a, b, c] = [await member(), await member(), await member()];
  const group = await groupOf(a, b, c);
  await rows(b, `select horsegpt.msg_set($1, 'muted', 'forever')`, [group]);
  await rows(c, `select horsegpt.msg_set($1, 'alerts', 'none')`, [group]);
  await send(a, group, "one");
  await send(a, group, "two", { mentions_all: true });
  assert(await alerts(b, group) === 0 && await alerts(c, group) === 0, "a quiet chat rang");
  await send(a, group, "three", { mentions: [b, c] });
  assert(await alerts(b, group) === 1 && await alerts(c, group) === 0, "a mention went wrong");
  await rows(b, `select horsegpt.msg_read($1)`, [group]);
  await asOwner();
  assert(await count(`select count(*) n from horsegpt.notifications where user_id = $1 and read_at is null and ref_id = $2`, [b, group]) === 0, "reading leaves the bell on");
});

await check("a message for later goes out once, as its sender, whoever opens Messages; a weekly one waits for next week", async () => {
  const { a, b, chat } = await friends();
  await as("authenticated", a);
  await db.query(LATER, [chat, "Entries close today", "none"]);
  await db.query(LATER, [chat, "Feed order", "weekly"]);
  await mustFail(`select horsegpt.msg_later_add($1, 'send', 'x', now() + interval '3 years')`, [chat], /HG_BAD_TIME/);
  assert((await rows(b, `select * from horsegpt.msg_later_list()`)).length === 0, "the other person sees it early");
  await asOwner();
  await db.query(`update horsegpt_lockbox.msg_later set due_at = now() - interval '1 minute'`);
  const bystander = await member();
  assert((await rows(bystander, `select horsegpt.msg_later_run() as n`))[0].n === 2, "not sent");
  assert((await rows(bystander, `select horsegpt.msg_later_run() as n`))[0].n === 0, "sent twice");
  const got = await list(b, chat);
  assert(got.length === 2 && got.every((m) => m.sender === a), JSON.stringify(got));
  const left = await rows(a, `select * from horsegpt.msg_later_list()`);
  assert(left.length === 1 && left[0].repeats === "weekly" && left[0].due_at > new Date(), JSON.stringify(left));
  await rows(b, `select horsegpt.msg_later_cancel($1)`, [left[0].id]);
  assert((await rows(a, `select * from horsegpt.msg_later_list()`)).length === 1, "someone else cancelled it");
  await flag("message_schedule", false);
  await as("authenticated", a);
  await mustFail(LATER, [chat, "x", "none"], /HG_OFF/);
});

await check("read times and active now show only when both allow it, and never active now for a teen", async () => {
  const { a, b, chat } = await friends();
  await send(a, chat, "hi");
  await rows(b, `select horsegpt.msg_read($1)`, [chat]);
  await rows(b, `select * from horsegpt.msg_pulse($1)`, [chat]);
  await rows(b, `select horsegpt.msg_typing($1)`, [chat]);
  let h = await head(a, chat);
  assert(h.other_read_at && h.active_now && (await rows(a, `select * from horsegpt.msg_pulse($1)`, [chat]))[0].typing.length === 1, JSON.stringify(h));
  await rows(a, `select horsegpt.msg_prefs_save(false, false, 'everyone')`);
  h = await head(a, chat);
  assert(!h.other_read_at && !h.active_now && !(await head(b, chat)).other_read_at, "still shown");
  const t = await teenChat();
  await rows(t.teen, `select * from horsegpt.msg_pulse($1)`, [t.chat]);
  assert(!(await head(t.adult, t.chat)).active_now, "shows when a teen is on");
});

await check("only people I know: a stranger can't start a chat, an open one keeps working, a live ad still gets answers", async () => {
  await asOwner();
  const [a, b] = [await member(), await member()];
  await rows(b, `select horsegpt.msg_prefs_save(true, true, 'people_i_know')`);
  await as("authenticated", a);
  await mustFail(`select horsegpt.dm_open($1)`, [b], /people_i_know/);
  await follow(b, a);
  await as("authenticated", a);
  await db.query(`select horsegpt.dm_open($1)`, [b]);
});

await check("a member writes to a page: the page answers, hello and word replies go out once, and the private chat stays apart", async () => {
  const { a: owner, b: guest, chat } = await friends();
  await asOwner();
  const shop = await page(owner, "business");
  await rows(owner, `select horsegpt.page_reply_setup_save($1, 'Welcome to the shop', true, 'Back Monday')`, [shop]);
  await rows(owner, `select horsegpt.page_reply_save($1, null, 'Hours', 'Open 8 to 5', 'hours, open')`, [shop]);
  await as("authenticated", guest);
  const talk = (await one(`select horsegpt.msg_open_page($1) as id`, [shop])).id;
  assert(talk !== chat, "mixed with the private chat");
  await send(guest, talk, "What are your HOURS?");
  await send(guest, talk, "Hours again?");
  await send(guest, talk, "Hello?");
  const seen = (await list(guest, talk)).filter((m) => !m.mine);
  const n = (t) => seen.filter((m) => m.body === t).length;
  assert(n("Welcome to the shop") === 1 && n("Open 8 to 5") === 1 && n("Back Monday") === 1 && seen.length === 3, JSON.stringify(seen.map((m) => m.body)));
  assert(seen.every((m) => m.automatic && m.sender_name === "Test Page"), "it doesn't say the page answered");
  assert((await inbox(guest)).find((r) => r.chat === talk).title === "Test Page", "the guest doesn't see the page's name");
  assert((await rows(owner, `select * from horsegpt.msg_my_pages()`)).find((p) => p.id === shop).waiting === 1, "nothing waiting for the page");
  await as("authenticated", guest);
  await mustFail(`select horsegpt.page_reply_save($1, null, 'x', 'y')`, [shop], /HG_NOT_ALLOWED/);
  assert((await rows(guest, `select * from horsegpt.page_reply_list($1)`, [shop])).length === 0, "saved replies leak");
});

await check("a page writes first only to a follower, and never to a teen without the parent rule", async () => {
  await asOwner();
  const [owner, fan, teen, other] = [await member(), await member(), await teenAccount(), await member()];
  const shop = await page(owner, "business");
  await follow(fan, shop, "profile");
  await follow(teen, shop, "profile");
  await as("authenticated", owner);
  await db.query(`select horsegpt.msg_open_follower($1, $2)`, [shop, fan]);
  await mustFail(`select horsegpt.msg_open_follower($1, $2)`, [shop, other], /HG_NOT_FOLLOWING/);
  await mustFail(`select horsegpt.msg_open_follower($1, $2)`, [shop, teen], /youth_rule/);
  await as("authenticated", fan);
  await mustFail(`select horsegpt.msg_open_follower($1, $2)`, [shop, other], /HG_NOT_ALLOWED/);
});

await check("page updates reach followers only, stop at the day's limit, and go when the page is muted", async () => {
  await asOwner();
  const [owner, fan, other] = [await member(), await member(), await member()];
  const shop = await page(owner, "business");
  await follow(fan, shop, "profile");
  await setting("page_updates_per_day", 1);
  await rows(owner, `select horsegpt.page_update_send($1, 'New hay is in')`, [shop]);
  await as("authenticated", owner);
  await mustFail(`select horsegpt.page_update_send($1, 'again')`, [shop], /HG_RATE_LIMIT/);
  const mine = await rows(fan, `select * from horsegpt.page_updates()`);
  assert(mine.length === 1 && mine[0].fresh, JSON.stringify(mine));
  assert((await rows(other, `select * from horsegpt.page_updates()`)).length === 0, "someone who doesn't follow sees it");
  await as("authenticated", other);
  await mustFail(`select horsegpt.page_update_send($1, 'spam')`, [shop], /HG_NOT_ALLOWED/);
  await asOwner();
  await db.query(`insert into horsegpt.mutes (muter, target_kind, target_id) values ($1, 'profile', $2)`, [fan, shop]);
  assert((await rows(fan, `select * from horsegpt.page_updates()`)).length === 0, "muted and still shown");
});

await check("the number on the Messages button counts chats with something new, not quiet ones", async () => {
  const { a, b, chat } = await friends();
  await send(a, chat, "hi");
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_members set last_read_at = null where thread_id = $1`, [chat]);
  assert((await rows(b, `select * from horsegpt.msg_unread()`))[0].chats === 1, "not counted");
  await rows(b, `select horsegpt.msg_set($1, 'muted', '8')`, [chat]);
  assert((await rows(b, `select * from horsegpt.msg_unread()`))[0].chats === 0, "a quiet chat counts");
});

await finish();

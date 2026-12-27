// Database tests for the Messages app, part 1: writing, reading, replies, reactions, polls, changes and deletes in every kind of chat.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_chat.mjs
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, linkParent, page } from "./harness/profiles_social-helpers.mjs";
import { ago, flag, follow, friends, groupOf, head, inbox, list, rows, send, setting, teenAccount } from "./harness/messages-helpers.mjs";

const SEND = `select horsegpt.msg_send($1, $2, $3)`;

await check("a private message arrives, shows who wrote it, and counts as unread until read", async () => {
  const { a, b, chat } = await friends();
  await send(a, chat, "Trailer leaves at 6");
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_members set last_read_at = null where thread_id = $1`, [chat]);
  const [row] = await inbox(b);
  assert(row.chat === chat && row.unread === 1 && row.preview === "Trailer leaves at 6" && !row.last_mine, JSON.stringify(row));
  const [m] = await list(b, chat);
  assert(!m.mine && m.sender === a && m.body === "Trailer leaves at 6", "wrong message");
  await rows(b, `select horsegpt.msg_read($1)`, [chat]);
  assert((await inbox(b))[0].unread === 0, "still unread");
  assert((await head(a, chat)).other_read_at, "no read time for the sender");
});

await check("someone outside the chat reads nothing, sends nothing and changes nothing", async () => {
  const { a, chat } = await friends();
  const id = await send(a, chat, "private");
  await asOwner();
  const spy = await member();
  assert((await list(spy, chat)).length === 0 && !(await head(spy, chat)), "a stranger can read it");
  assert((await rows(spy, `select * from horsegpt.msg_search('private')`)).length === 0, "search leaks");
  assert((await rows(spy, `select * from horsegpt.msg_people($1)`, [chat])).length === 0, "people leak");
  assert((await rows(spy, `select * from horsegpt.msg_history($1)`, [id])).length === 0, "history leaks");
  await mustFail(SEND, [chat, "hi", {}], /HG_NOT_MEMBER/);
  await mustFail(`select horsegpt.msg_react($1, 'like')`, [id], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.msg_mark($1, 'saved', true)`, [id], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.msg_edit($1, 'x')`, [id], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.msg_set($1, 'pinned', 'on')`, [chat], /HG_NOT_MEMBER/);
  await rows(spy, `select horsegpt.msg_delete($1)`, [id]);
  assert((await list(a, chat)).length === 1, "a stranger deleted it");
  for (const t of ["msg_state", "msg_extras", "msg_reactions", "msg_later", "minor_message_rules", "page_message_updates"])
    await mustFail(`select * from horsegpt_lockbox.${t}`, [], /permission denied/);
  await mustFail(`select horsegpt._msg_put($1, $2, 'as someone else')`, [a, chat], /permission denied/);
});

await check("sent twice with the same phone id, it is one message", async () => {
  const { a, chat } = await friends();
  const client = randomUUID();
  const [x, y] = [await send(a, chat, "no signal", { client }), await send(a, chat, "no signal", { client })];
  assert(x === y && (await list(a, chat)).length === 1, "sent twice");
});

await check("a group chat and a barn chat work the same way, with replies, mentions and one alert", async () => {
  await asOwner();
  const [a, b, c] = [await member(), await member(), await member()];
  const group = await groupOf(a, b, c);
  await asOwner();
  const barn = await page(a);
  await asOwner();
  for (const p of [b, c]) await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, p, a]);
  for (const [chat, kind] of [[group, "group"], [barn, "barn"]]) {
    const first = await send(a, chat, "Vet comes at 9");
    await send(b, chat, "I'll hold her", { reply_to: first, mentions: [a, randomUUID()] });
    const seen = await list(c, chat);
    const reply = seen.find((m) => m.reply);
    assert(seen.length === 2 && reply.reply.body === "Vet comes at 9" && reply.sender === b, `${kind}: ${JSON.stringify(seen)}`);
    assert((await list(a, chat)).find((m) => m.for_me)?.body === "I'll hold her", `${kind}: not mentioned`);
    assert((await inbox(c)).some((r) => r.chat === chat && r.kind === kind), `${kind}: not in the list`);
    await asOwner();
    assert(await count(`select count(*) n from horsegpt.notifications where user_id = $1 and ref_id = $2`, [c, chat]) === 1, `${kind}: more than one alert`);
    assert(await count(`select count(*) n from horsegpt.notifications where user_id = $1 and ref_id = $2 and kind = 'message_mention'`, [a, chat]) === 1, `${kind}: no mention alert`);
  }
});

await check("reactions: one each, tap again to take it off; both count", async () => {
  const { a, b, chat } = await friends();
  const id = await send(a, chat, "Clean run!");
  await rows(b, `select horsegpt.msg_react($1, 'love')`, [id]);
  await rows(a, `select horsegpt.msg_react($1, 'love')`, [id]);
  let [m] = await list(b, chat);
  assert(m.reactions[0].n === 2 && m.reactions[0].mine, JSON.stringify(m.reactions));
  await rows(b, `select horsegpt.msg_react($1, 'win')`, [id]);
  await rows(b, `select horsegpt.msg_react($1, 'win')`, [id]);
  [m] = await list(b, chat);
  assert(m.reactions.length === 1 && m.reactions[0].n === 1 && !m.reactions[0].mine, JSON.stringify(m.reactions));
  await mustFail(`select horsegpt.msg_react($1, 'poop')`, [id], /check constraint/);
});

await check("a change is marked, keeps the old words, and stops after the time in Admin", async () => {
  const { a, b, chat } = await friends();
  const id = await send(a, chat, "Gate at 7");
  await rows(a, `select horsegpt.msg_edit($1, 'Gate at 8')`, [id]);
  const [m] = await list(b, chat);
  assert(m.body === "Gate at 8" && m.edited_at, "not changed");
  assert((await rows(b, `select * from horsegpt.msg_history($1)`, [id]))[0].body === "Gate at 7", "no history");
  await as("authenticated", b);
  await mustFail(`select horsegpt.msg_edit($1, 'mine now')`, [id], /HG_NOT_FOUND/);
  await ago("horsegpt_lockbox.dm_messages", id, 16);
  await as("authenticated", a);
  await mustFail(`select horsegpt.msg_edit($1, 'too late')`, [id], /HG_TOO_LATE/);
});

await check("a deleted message between adults is gone for good; a reported one stays for staff only", async () => {
  const { a, b, chat } = await friends();
  const [x, y] = [await send(a, chat, "oops"), await send(a, chat, "nasty")];
  await rows(b, `select horsegpt.report_item('message', $1, 'harassment')`, [y]);
  for (const id of [x, y]) await rows(a, `select horsegpt.msg_delete($1)`, [id]);
  assert((await list(a, chat)).length === 0 && (await list(b, chat)).length === 0, "still shown");
  assert((await rows(b, `select * from horsegpt.dm_messages($1)`, [chat])).length === 0, "the older reader still shows it");
  await asOwner();
  assert(await count(`select count(*) n from horsegpt_lockbox.dm_messages where id = any ($1)`, [[x, y]]) === 1, "kept the wrong ones");
});

await check("a group admin can take someone else's message down; a member can't", async () => {
  await asOwner();
  const [a, b, c] = [await member(), await member(), await member()];
  const group = await groupOf(a, b, c);
  const id = await send(b, group, "for sale, cheap");
  await as("authenticated", c);
  await mustFail(`select horsegpt.msg_delete($1)`, [id], /HG_NOT_ALLOWED/);
  await mustFail(`select horsegpt.msg_mark($1, 'pinned', true)`, [id], /HG_NOT_ALLOWED/);
  await rows(a, `select horsegpt.msg_delete($1)`, [id]);
  assert((await list(c, group)).length === 0, "still there");
});

await check("polls and checklists: one choice or many, ticking off, closing", async () => {
  const { a, b, chat } = await friends();
  const poll = await send(a, chat, "", { card: { kind: "poll", title: "Which day?", options: ["Friday", "Saturday", " "] } });
  await rows(b, `select horsegpt.msg_vote($1, 0, true)`, [poll]);
  await rows(b, `select horsegpt.msg_vote($1, 1, true)`, [poll]);
  let [m] = await list(b, chat);
  assert(m.card.options.length === 2 && m.votes.length === 1 && m.votes[0].choice === 1 && m.votes[0].mine, JSON.stringify(m));
  assert((await inbox(b))[0].preview === "Poll: Which day?", "no words for the list");
  await rows(a, `select horsegpt.msg_close_poll($1)`, [poll]);
  await as("authenticated", b);
  await mustFail(`select horsegpt.msg_vote($1, 0, true)`, [poll], /HG_CLOSED/);
  await mustFail(`select horsegpt.msg_vote($1, 7, true)`, [poll], /HG_NOT_FOUND/);
  const todo = await send(a, chat, "", { card: { kind: "checklist", title: "Pack", options: ["Halter", "Water"] } });
  await rows(b, `select horsegpt.msg_vote($1, 0, true)`, [todo]);
  await rows(a, `select horsegpt.msg_vote($1, 0, false)`, [todo]);
  m = (await list(a, chat)).find((x) => x.id === todo);
  assert(m.votes.length === 0, "anyone can untick a shared list");
  await flag("message_polls", false);
  await as("authenticated", a);
  await mustFail(SEND, [chat, "", { card: { kind: "poll", title: "x", options: ["1", "2"] } }], /HG_OFF/);
});

await check("cards show the record's real name, and only records the sender can open", async () => {
  const { a, b, chat } = await friends();
  await asOwner();
  const horse = (await one(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Secret Mare', 'private') returning id`, [b])).id;
  await as("authenticated", a);
  await mustFail(SEND, [chat, "", { card: { kind: "animal", id: horse, title: "Fake name" } }], /HG_BAD_CARD/);
  await send(b, chat, "", { card: { kind: "animal", id: horse, title: "Fake name" } });
  assert((await list(a, chat))[0].card.title === "Secret Mare", "trusted the title it was sent");
  await as("authenticated", a);
  await mustFail(SEND, [chat, "", { card: { kind: "place", lat: 95, lng: 1 } }], /HG_BAD_CARD/);
});

await check("files must sit in this chat's folder, under the sender's own name", async () => {
  const { a, b, chat } = await friends();
  await as("authenticated", a);
  for (const path of [`${chat}/${b}/x.jpg`, `${randomUUID()}/${a}/x.jpg`, `${chat}/${a}/../x.jpg`])
    await mustFail(SEND, [chat, "", { attachments: [{ kind: "photo", path }] }], /HG_BAD_ATTACHMENT/);
  await send(a, chat, "", { attachments: [{ kind: "voice", path: `${chat}/${a}/n.webm`, seconds: 12, evil: "x" }] });
  const [m] = await list(b, chat);
  assert(m.body === null && m.attachments[0].seconds === 12 && !m.attachments[0].evil, JSON.stringify(m));
  assert((await inbox(b))[0].preview === "Voice note", "no words for the list");
});

await check("stored files open for people in the chat and a linked parent, and nobody else", async () => {
  await asOwner();
  const [a, teen, parent, spy] = [await member(), await teenAccount(), await member(), await member()];
  const group = await groupOf(a, teen, await member());
  await asOwner();
  await linkParent(parent, teen);
  const put = `insert into storage.objects (bucket_id, name) values ('dm-media', $1)`;
  await as("authenticated", a);
  await db.query(put, [`${group}/${a}/p.jpg`]);
  await send(a, group, "look", { attachments: [{ kind: "photo", path: `${group}/${a}/p.jpg` }] });
  await mustFail(put, [`${group}/${teen}/p.jpg`], /row-level security/);
  await as("authenticated", spy);
  await mustFail(put, [`${group}/${spy}/p.jpg`], /row-level security/);
  for (const [who, n] of [[teen, 1], [parent, 1], [spy, 0]]) {
    await as("authenticated", who);
    assert(await count(`select count(*) n from storage.objects where bucket_id = 'dm-media' and name like $1`, [`${group}/%`]) === n, `wrong for ${n}`);
  }
});

await check("the limits in Admin hold: length, files, a day's messages", async () => {
  const { a, chat } = await friends();
  await setting("message_length_max", 100);
  await setting("private_messages_per_day", 2);
  await as("authenticated", a);
  await mustFail(SEND, [chat, "x".repeat(101), {}], /HG_TOO_LONG/);
  await mustFail(SEND, [chat, "   ", {}], /HG_EMPTY/);
  await send(a, chat, "1");
  await send(a, chat, "2");
  await mustFail(SEND, [chat, "3", {}], /HG_RATE_LIMIT/);
});

await check("a first message from a stranger is a request, with a few messages until it is answered", async () => {
  await asOwner();
  const [a, b] = [await member(), await member()];
  await as("authenticated", a);
  const chat = (await one(`select horsegpt.dm_open($1) as id`, [b])).id;
  for (const t of ["1", "2", "3"]) await send(a, chat, t);
  await mustFail(SEND, [chat, "4", {}], /request_wait/);
  assert((await inbox(b)).length === 0 && (await inbox(b, "requests")).length === 1, "not a request");
  await send(b, chat, "Hi there");
  assert((await inbox(b)).length === 1, "answering accepts it");
  await send(a, chat, "4");
  await follow(b, a);
});

await finish();

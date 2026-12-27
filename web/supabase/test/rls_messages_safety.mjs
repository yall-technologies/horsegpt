// Database tests for the Messages app, part 3: every door asks the same questions, and what was said stays readable for a parent and for staff.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_safety.mjs
import { readdirSync, readFileSync } from "node:fs";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, linkParent, page } from "./harness/profiles_social-helpers.mjs";
import { flag, follow, friends, groupOf, head, inbox, list, rows, send, teenAccount } from "./harness/messages-helpers.mjs";

const EDIT = `select horsegpt.msg_edit($1, $2)`;
const people = async (n) => { await asOwner(); const all = []; for (let i = 0; i < n; i++) all.push(await member()); return all; };
async function family() {
  const [adult, parent, other] = await people(3);
  const teen = await teenAccount();
  await follow(teen, adult);
  await asOwner();
  await linkParent(parent, teen);
  return { adult, teen, parent, other };
}
async function barnOf(owner, ...team) {
  await asOwner();
  const barn = await page(owner);
  await asOwner();
  for (const p of team) await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, p, owner]);
  return barn;
}
async function shop(owner) {
  await asOwner();
  const id = await page(owner, "business");
  await asOwner();
  await db.query(`update horsegpt.profiles set claim_status = 'claimed' where id = $1`, [id]);
  return id;
}
async function handOver(id, to) {
  await asOwner();
  await db.query(`select set_config('horsegpt.allow_page_admin', 'on', true)`);
  await db.query(`update horsegpt.profiles set owner_id = $2 where id = $1`, [id, to]);
}
const write = async (who, pageId) => (await rows(who, `select horsegpt.msg_open_page($1) as id`, [pageId]))[0].id;
const parentSees = (parent, teen, chat) => rows(parent, `select * from horsegpt.guardian_msg_list($1, $2)`, [teen, chat]);
const off = (parent, teen, privately, groups) => rows(parent, `select horsegpt.guardian_msg_rules_set($1, $2, $3)`, [teen, privately, groups]);
async function staff() {
  const [admin] = await people(1);
  await db.query(`insert into horsegpt.admins (user_id, role) values ($1, 'owner') on conflict do nothing`, [admin]);
  return admin;
}
const reportOf = async (target) => { await asOwner(); return (await one(`select id from horsegpt.reports where target_id = $1`, [target])).id; };

await check("a page chat closes when the page gets a new owner, and writing again starts one with the new owner", async () => {
  const [old, now, asker] = await people(3);
  const id = await shop(old);
  const chat = await write(asker, id);
  await send(asker, chat, "Do you board?");
  assert((await head(old, chat)).my_page, "the owner doesn't answer as the page");
  await handOver(id, now);
  for (const who of [old, asker]) {
    assert((await head(who, chat)).can_send === "page_moved", "the old chat is still open");
    await as("authenticated", who);
    await mustFail(`select horsegpt.msg_send($1, 'hi')`, [chat], /page_moved/);
  }
  assert(!(await head(old, chat)).my_page, "the old owner still speaks for the page");
  assert((await rows(now, `select horsegpt.msg_kind($1) as k`, [chat]))[0].k === null, "the new owner was handed the old chat");
  const next = await write(asker, id);
  assert(next !== chat, "the old chat was opened again");
  await send(asker, next, "Do you still board?");
  assert((await list(now, next)).length === 1, "the new owner doesn't get it");
  await handOver(id, old);
  assert((await head(asker, chat)).can_send === "ok" && (await head(asker, next)).can_send === "page_moved", "going back does not open the first chat again");
});

await check("a member who takes over a page they wrote to doesn't start speaking for it in the old chat", async () => {
  const [old, asker] = await people(2);
  const id = await shop(old);
  const chat = await write(asker, id);
  await send(old, chat, "Hello");
  await handOver(id, asker);
  const h = await head(asker, chat);
  assert(h.can_send === "page_moved" && !h.my_page, JSON.stringify(h));
  assert((await list(asker, chat))[0].sender_name === h.page_name, "the page's name went to the wrong side");
});

await check("a page that is gone leaves a closed chat, not a private one with whoever ran it", async () => {
  const [old, asker] = await people(2);
  const id = await shop(old);
  const chat = await write(asker, id);
  await send(old, chat, "Hello");
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_threads set page_id = null where id = $1`, [chat]);
  const h = await head(asker, chat);
  assert(h.kind === "page" && h.can_send === "page_moved" && h.title === "Closed page", JSON.stringify(h));
  assert((await rows(asker, `select horsegpt.dm_open($1) as id`, [old]))[0].id !== chat, "it was used as a private chat");
});

await check("who runs a page stays out of the chat: replies, search and saved messages carry the page's name", async () => {
  const [owner, asker] = await people(2);
  const id = await shop(owner);
  const chat = await write(asker, id);
  const said = await send(owner, chat, "Stalls are open");
  await send(asker, chat, "Great", { reply_to: said });
  await rows(asker, `select horsegpt.msg_mark($1, 'saved', true)`, [said]);
  const name = (await head(asker, chat)).page_name;
  const names = [(await list(asker, chat)).find((m) => m.reply).reply.name, (await rows(asker, `select * from horsegpt.msg_search('Stalls')`))[0].sender_name, (await rows(asker, `select * from horsegpt.msg_saved_list()`))[0].sender_name];
  assert(names.every((n) => n === name), JSON.stringify(names));
});

await check("a parent's choice holds at the barn's own door, for the team and for one person", async () => {
  const { adult, teen, parent, other } = await family();
  const barn = await barnOf(adult, teen, other);
  const NOTE = `select horsegpt.barn_message_send($1, 'Hand-off: all fed')`, ONE = `select horsegpt.barn_message_send($1, 'hi', $2)`;
  await rows(teen, NOTE, [barn]);
  await off(parent, teen, false, true);
  await as("authenticated", teen);
  await mustFail(NOTE, [barn], /parent_off/);
  await rows(adult, NOTE, [barn]);
  await rows(adult, ONE, [barn, teen]);
  await off(parent, teen, true, false);
  await rows(teen, NOTE, [barn]);
  for (const [from, to] of [[adult, teen], [teen, adult]]) {
    await as("authenticated", from);
    await mustFail(ONE, [barn, to], /parent_off/);
  }
});

await check("the older chat door asks the same questions, and what it sends shows in Messages", async () => {
  const { adult, teen, parent } = await family();
  const OPEN = `select horsegpt.barnline_open_thread($1) as id`, SEND = `select horsegpt.barnline_send($1, 'gate at 7', false)`;
  const line = (await rows(adult, OPEN, [teen]))[0].id;
  await rows(adult, SEND, [line]);
  assert((await inbox(teen))[0].preview === "gate at 7", "it is not in Messages");
  await off(parent, teen, true, false);
  await as("authenticated", adult);
  await mustFail(SEND, [line], /parent_off/);
  await mustFail(OPEN, [teen], /parent_off/);
  const [a, b] = await people(2);
  await rows(b, `select horsegpt.msg_prefs_save(true, true, 'people_i_know')`);
  await as("authenticated", a);
  await mustFail(OPEN, [b], /people_i_know/);
});

await check("a barn message taken off by any door stays for the parent with its first words; an adults-only team keeps nothing", async () => {
  const { adult, teen, parent, other } = await family();
  const barn = await barnOf(adult, teen, other);
  const first = await send(adult, barn, "the first words");
  await rows(adult, EDIT, [first, "other words"]);
  await rows(adult, `delete from horsegpt.barn_messages where id = $1`, [first]);
  const second = await send(adult, barn, "second");
  await rows(adult, EDIT, [second, "second, changed"]);
  await rows(adult, `select horsegpt.msg_delete($1)`, [second]);
  const alone = (await rows(adult, `select horsegpt.barn_message_send($1, 'only for you', $2) as id`, [barn, teen]))[0].id;
  const adults = (await rows(adult, `select horsegpt.barn_message_send($1, 'between adults', $2) as id`, [barn, other]))[0].id;
  await rows(adult, `delete from horsegpt.barn_messages where id = any($1)`, [[alone, adults]]);
  const seen = await parentSees(parent, teen, barn);
  assert(seen.length === 3 && seen.every((m) => m.removed), JSON.stringify(seen));
  assert(seen.find((m) => m.id === first).earlier[0] === "the first words" && seen.find((m) => m.id === second).earlier[0] === "second", "the first words are lost");
  assert(!seen.some((m) => m.id === adults), "the parent sees a note between two adults");
  const [a, b] = await people(2);
  const grown = await barnOf(a, b);
  const gone = await send(a, grown, "just us");
  await rows(a, `delete from horsegpt.barn_messages where id = $1`, [gone]);
  await asOwner();
  assert(await count(`select count(*) n from horsegpt_lockbox.msg_removed where chat = $1`, [grown]) === 0, "adults' words were kept");
});

await check("a member with barn messages can still be removed, and so can a barn", async () => {
  const { adult, teen, other } = await family();
  const barn = await barnOf(adult, teen, other);
  await send(other, barn, "hello");
  await send(teen, barn, "hi");
  await asOwner();
  await db.query(`delete from auth.users where id = $1`, [other]);
  await db.query(`delete from horsegpt.barn_messages where barn_id = $1`, [barn]);
  assert(await count(`select count(*) n from horsegpt.barn_messages where barn_id = $1`, [barn]) === 0, "messages are left");
});

await check("a reported message can't be changed, the sender isn't told why, and staff read what it said before", async () => {
  const { a, b, chat } = await friends();
  const id = await send(a, chat, "one");
  await rows(a, EDIT, [id, "two"]);
  await rows(b, `select horsegpt.report_item('message', $1, 'harassment')`, [id]);
  await as("authenticated", a);
  await mustFail(EDIT, [id, "three"], /HG_NO_CHANGE: this message stays as it is/);
  const told = (await rows(await staff(), `select body from horsegpt.admin_reported_message($1)`, [await reportOf(id)]))[0].body;
  assert(/^two\n[^]*\none$/.test(told), told);
});

await check("a barn message can be reported; staff read it, hide it for the team, and still have it after the sender deletes it", async () => {
  const [a, b, c, outsider] = await people(4);
  const barn = await barnOf(a, b, c);
  const id = await send(a, barn, "bad words");
  await as("authenticated", outsider);
  await mustFail(`select horsegpt.report_item('group_message', $1, 'harassment')`, [id], /HG_NOT_FOUND/);
  await rows(b, `select horsegpt.report_item('group_message', $1, 'harassment')`, [id]);
  await as("authenticated", a);
  await mustFail(EDIT, [id, "nice words"], /HG_NO_CHANGE/);
  const admin = await staff(), report = await reportOf(id);
  const READ = `select author, body, hidden from horsegpt.admin_reported_group_item($1)`;
  assert(JSON.stringify(await rows(admin, READ, [report])) === JSON.stringify([{ author: a, body: "bad words", hidden: false }]), "staff can't read it");
  await rows(admin, `select horsegpt.admin_resolve_report($1, 'hide')`, [report]);
  assert((await list(c, barn)).length === 0 && (await rows(c, `select id from horsegpt.barn_messages where id = $1`, [id])).length === 0, "the team still sees it");
  assert((await list(a, barn))[0].hidden, "the sender doesn't see it is hidden");
  await rows(a, `delete from horsegpt.barn_messages where id = $1`, [id]);
  assert((await rows(admin, READ, [report]))[0].body === "(deleted) bad words", "the words are gone for staff");
});

await check("a page's update can be reported with its words, also a second one, and only by someone who sees it", async () => {
  const [owner, fan, stranger] = await people(3);
  const id = await shop(owner);
  await follow(fan, id, "profile");
  const say = async (t) => (await rows(owner, `select horsegpt.page_update_send($1, $2) as id`, [id, t]))[0].id;
  const REPORT = `select horsegpt.page_update_report($1, 'spam', $2)`;
  const one1 = await say("Buy now"), two = await say("Last chance");
  await as("authenticated", stranger);
  await mustFail(REPORT, [one1, null], /HG_NOT_FOUND/);
  await rows(fan, REPORT, [one1, "Not a real sale"]);
  await rows(fan, REPORT, [two, null]);
  await rows(owner, `select horsegpt.page_update_remove($1)`, [one1]);
  await asOwner();
  const { note } = await one(`select note from horsegpt.reports where target_id = $1 and reporter = $2`, [id, fan]);
  assert(/Not a real sale/.test(note) && /Buy now/.test(note) && /Last chance/.test(note), note);
});

await check("how far a teen has read is never told to anyone, by the new screens or the old functions", async () => {
  const { adult, teen, other } = await family();
  const group = await groupOf(adult, teen, other);
  await send(adult, group, "hi");
  await rows(teen, `select horsegpt.msg_read($1)`, [group]);
  await rows(other, `select horsegpt.msg_read($1)`, [group]);
  const read = new Map((await rows(adult, `select * from horsegpt.msg_people($1)`, [group])).map((p) => [p.user_id, p.read_at]));
  assert(read.get(teen) === null && read.get(other), "wrong read times");
  const chat = (await rows(adult, `select horsegpt.dm_open($1) as id`, [teen]))[0].id;
  await send(adult, chat, "hi");
  await rows(teen, `select horsegpt.msg_read($1)`, [chat]);
  assert((await head(adult, chat)).other_read_at === null, "the chat tells");
  assert((await rows(adult, `select horsegpt.dm_thread_seen($1) as at`, [chat]))[0].at === null, "the old function tells");
});

await check("the old functions keep quiet about read times when either side turned them off", async () => {
  const { a, b, chat } = await friends();
  await send(a, chat, "x");
  await rows(b, `select horsegpt.msg_read($1)`, [chat]);
  const old = async () => [(await rows(a, `select horsegpt.dm_thread_seen($1) as at`, [chat]))[0].at, (await rows(a, `select other_read_at as at from horsegpt.dm_thread_card($1)`, [chat]))[0].at];
  assert((await old()).every(Boolean), "nothing shows while it is on");
  for (const who of [a, b]) {
    await rows(who, `select horsegpt.msg_prefs_save(false, true, 'everyone')`);
    assert((await old()).every((t) => t === null), "still told");
    await rows(who, `select horsegpt.msg_prefs_save(true, true, 'everyone')`);
  }
});

await check("someone I blocked isn't named among the people who voted, and the others are", async () => {
  const [a, b, c] = await people(3);
  const group = await groupOf(a, b, c);
  await send(c, group, "", { card: { kind: "poll", title: "Go?", options: ["Yes", "No"] } });
  const poll = (await list(c, group))[0].id;
  for (const who of [b, c]) await rows(who, `select horsegpt.msg_vote($1, 0, true)`, [poll]);
  assert((await list(a, group))[0].votes[0].names.length === 2, "names are missing before the block");
  await rows(a, `insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [a, b]);
  assert((await list(a, group))[0].votes[0].names.length === 1, "the blocked person is named");
});

await check("contacts are marked to stay covered with a teen in private and page chats, in the list, the search and the saved ones", async () => {
  const { adult, teen } = await family();
  await flag("message_hides_contacts", false);
  const id = await shop(adult);
  for (const chat of [await write(teen, id), (await rows(adult, `select horsegpt.dm_open($1) as id`, [teen]))[0].id]) {
    const said = await send(adult, chat, "call 555 0100");
    await rows(teen, `select horsegpt.msg_mark($1, 'saved', true)`, [said]);
    assert((await head(teen, chat)).covers_contacts, "the chat");
  }
  for (const [what, got] of [["list", await inbox(teen)], ["search", await rows(teen, `select * from horsegpt.msg_search('555')`)], ["saved", await rows(teen, `select * from horsegpt.msg_saved_list()`)]])
    assert(got.length === 2 && got.every((r) => r.covers), `${what}: ${JSON.stringify(got)}`);
  const { a, chat } = await friends();
  await send(a, chat, "call 555 0100");
  assert(!(await inbox(a))[0].covers, "two adults with the switch off");
});

await check("a page's own automatic answers come after the question, and the question still waits for the page", async () => {
  const [owner, guest] = await people(2);
  const id = await shop(owner);
  await rows(owner, `select horsegpt.page_reply_setup_save($1, 'Welcome', true, 'Back Monday')`, [id]);
  const chat = await write(guest, id);
  await send(guest, chat, "Do you board?");
  assert((await list(guest, chat)).at(-1).body === "Do you board?", "an answer shows above the question");
  assert((await rows(owner, `select * from horsegpt.msg_my_pages()`)).find((p) => p.id === id).waiting === 1, "nothing waits for the page");
});
await check("a chat somebody already had in BarnLine moves over with its words, times and order, once, and into the chat the two share", async () => {
  const { a, b, chat } = await friends();
  const [c] = await people(1);
  const dir = new URL("../migrations/", import.meta.url);
  const step = readFileSync(new URL(readdirSync(dir).find((f) => f.endsWith("_horsegpt_messages_pages.sql")), dir), "utf8").match(/^do \$\$ declare r record;[^]*?^end \$\$;/m)[0];
  for (const other of [b, c]) {
    const line = (await one(`insert into horsegpt.barnline_threads (member_a, member_b) values (least($1::uuid, $2), greatest($1::uuid, $2)) returning id`, [a, other])).id;
    await db.query(`insert into horsegpt.barnline_messages (thread_id, sender_id, body, created_at) values ($1, $2, 'first', now() - interval '2 days'), ($1, $3, 'second', now() - interval '1 day')`, [line, other, a]);
  }
  for (let i = 0; i < 2; i++) await db.query(step);
  const chats = await inbox(a);
  assert(chats.length === 2 && chats.every((x) => x.preview === "second" && x.last_mine), JSON.stringify(chats));
  for (const x of chats) assert((await list(a, x.chat)).map((m) => m.body).join() === "second,first", "words or order");
  assert(chats.find((x) => x.other_id === b).chat === chat, "a second chat with the same person");
});
await finish();

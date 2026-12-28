// Database tests for the Messages app, part 6: it sits on top of the kept messages, the mutes, the scam check and the second look without loosening any of them.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_messages_joined.mjs
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, count, member, linkParent, page } from "./harness/profiles_social-helpers.mjs";
import { flag, follow, friends, groupOf, head, inbox, list, rows, send, teenAccount } from "./harness/messages-helpers.mjs";

const SET = `select horsegpt.msg_set($1, $2, $3)`;
const WARN = `select * from horsegpt.chat_warnings($1)`;
const told = async (who, chat) => { await asOwner(); return count(`select count(*)::int as n from horsegpt.notifications where user_id = $1 and ref_kind = 'thread' and ref_id = $2`, [who, chat]); };
const muteGroup = (who, id) => rows(who, `insert into horsegpt.muted_places (target_kind, target_id) values ('group', $1)`, [id]);
const mutes = async (who) => (await rows(who, `select * from horsegpt.social_my_mutes()`));
const staff = async () => { await asOwner(); const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
async function family() {
  await asOwner();
  const [adult, parent] = [await member(), await member()];
  const teen = await teenAccount();
  await follow(teen, adult);
  await asOwner();
  await linkParent(parent, teen);
  return { adult, parent, teen };
}
async function barnOf(owner, ...team) {
  await asOwner();
  const barn = await page(owner);
  await asOwner();
  for (const p of team) await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, invited_by, accepted_at) values ($1, $2, 'staff', $3, now())`, [barn, p, owner]);
  return barn;
}
async function hide(admin, reporter, kind, id) {
  await rows(reporter, `select horsegpt.report_item($1, $2, 'harassment')`, [kind, id]);
  await asOwner();
  const r = await one(`select id from horsegpt.reports where target_id = $1`, [id]);
  await rows(admin, `select horsegpt.admin_resolve_report($1, 'hide')`, [r.id]);
}
async function putBack(admin, owner, kind, id) {
  await rows(owner, `select horsegpt.second_look_ask($1, $2, 'Please look again')`, [kind, id]);
  await asOwner();
  const h = await one(`select id from horsegpt.hidden_items where target_id = $1`, [id]);
  await rows(admin, `select horsegpt.admin_second_look_decide($1, 'restore', null)`, [h.id]);
}

await check("one mute per chat: for good it is on the safety page's list, until a time it isn't, and turning alerts back on clears both", async () => {
  const { a, b, chat } = await friends();
  await rows(a, SET, [chat, "muted", "forever"]);
  assert((await head(a, chat)).alerts === "muted" && (await inbox(a))[0].muted && !(await head(b, chat)).alerts.includes("muted"), "muted for a only");
  assert((await mutes(a)).some((m) => m.target_kind === "chat" && m.target_id === chat && /^Chat with /.test(m.name)), "on the safety page");
  await send(b, chat, "are you there");
  assert((await told(a, chat)) === 0, "a muted chat still alerts");
  await rows(a, `delete from horsegpt.muted_places where target_id = $1`, [chat]);
  assert((await head(a, chat)).alerts === "all", "unmuting on the safety page didn't reach the chat");
  await rows(a, SET, [chat, "muted", "forever"]);
  await rows(a, SET, [chat, "muted", "8"]);
  assert((await head(a, chat)).alerts === "muted" && (await mutes(a)).length === 0, "8 hours should take the place of for good");
  await rows(a, SET, [chat, "muted", "off"]);
  assert((await head(a, chat)).alerts === "all", "still muted");
  await send(b, chat, "hello again");
  assert((await told(a, chat)) === 1, "not told after unmuting");
});

await check("a group muted on its own page is quiet in Messages too, also when someone names me, and can be turned back on from the chat", async () => {
  await asOwner();
  const [a, b, c] = [await member(), await member(), await member()];
  const g = await groupOf(a, b, c);
  await muteGroup(b, g);
  await send(a, g, "Practice at six", { mentions: [b] });
  assert((await told(b, g)) === 0 && (await told(c, g)) === 1, "only b is quiet");
  assert((await head(b, g)).alerts === "muted" && (await rows(b, `select chats from horsegpt.msg_unread()`))[0].chats === 0, "shown as muted, and left out of the badge");
  await rows(b, SET, [g, "muted", "off"]);
  assert((await head(b, g)).alerts === "all" && (await mutes(b)).length === 0, "still muted");
});

await check("with Admin's mute switch off no chat can be muted, and saved mutes do nothing until it is on again", async () => {
  const { a, b, chat } = await friends();
  await rows(a, SET, [chat, "muted", "168"]);
  await flag("mute_everywhere", false);
  assert((await head(a, chat)).alerts === "all", "still muted with the switch off");
  await send(b, chat, "one");
  assert((await told(a, chat)) === 1, "not told with the switch off");
  await as("authenticated", b);
  await mustFail(SET, [chat, "muted", "forever"], /HG_OFF/);
  await flag("mute_everywhere", true);
  assert((await head(a, chat)).alerts === "muted", "the saved mute is gone");
});

await check("a muted chat with a page is listed under the page's name, not the owner's own", async () => {
  await asOwner();
  const [owner, buyer] = [await member(), await member()];
  await asOwner();
  const shop = await page(owner, "business");
  await asOwner();
  await db.query(`update horsegpt.profiles set claim_status = 'claimed' where id = $1`, [shop]);
  const { name } = await one(`select name from horsegpt.profiles where id = $1`, [shop]);
  const chat = (await rows(buyer, `select horsegpt.msg_open_page($1) as id`, [shop]))[0].id;
  await send(buyer, chat, "is it open");
  await rows(buyer, SET, [chat, "muted", "forever"]);
  assert((await mutes(buyer))[0].name === `Chat with ${name}`, "named after the page");
  await send(owner, chat, "Yes. Pay with a gift card");
  const w = await rows(buyer, WARN, [chat]);
  assert(w.length === 1 && /gift cards/.test(w[0].why[0]), "a page's message gets the scam warning too");
});

await check("the scam check reads new messages and the words on a poll, and says nothing about one that was deleted or to its sender", async () => {
  const { a, b, chat } = await friends();
  const words = await send(a, chat, "please wire the money");
  const poll = await send(a, chat, "", { card: { kind: "poll", title: "How will you pay?", options: ["bitcoin", "cash"] } });
  const found = (await rows(b, WARN, [chat])).map((r) => r.message_id);
  assert(found.length === 2 && found.includes(words) && found.includes(poll), `found ${found.length}`);
  assert((await rows(a, WARN, [chat])).length === 0, "the sender is warned about their own words");
  await rows(a, `select horsegpt.msg_delete($1)`, [words]);
  assert(!(await rows(b, WARN, [chat])).some((r) => r.message_id === words), "a deleted message still warns");
  await asOwner();
  const stranger = await member();
  assert((await rows(stranger, WARN, [chat])).length === 0, "a stranger learns something");
});

await check("a second look puts a private, group and barn message back, and one its sender deleted meanwhile stays deleted", async () => {
  const admin = await staff();
  const { a, b, chat } = await friends();
  const barn = await barnOf(a, b), group = await groupOf(a, b);
  for (const [place, kind] of [[chat, "message"], [group, "group_message"], [barn, "group_message"]]) {
    const [id, gone] = [await send(a, place, "fine words"), await send(a, place, "other words")];
    await hide(admin, b, kind, id);
    assert(!(await list(b, place)).some((m) => m.id === id), `${kind}: still shown after hiding`);
    await putBack(admin, a, kind, id);
    assert((await list(b, place)).some((m) => m.id === id && m.body === "fine words"), `${kind}: not put back`);
    await hide(admin, b, kind, gone);
    await rows(a, `select horsegpt.msg_delete($1)`, [gone]);
    await putBack(admin, a, kind, gone);
    assert(!(await list(b, place)).some((m) => m.id === gone), `${kind}: a deleted message came back`);
  }
});

await check("a parent still reads a deleted barn message, its earlier words and its files, also after the whole barn page is gone, once and counted", async () => {
  const { adult, parent, teen } = await family();
  const barn = await barnOf(adult, teen);
  const [one1, two] = [await send(adult, barn, "first words"), await send(adult, barn, "stay late")];
  await rows(adult, `select horsegpt.msg_edit($1, 'later words')`, [one1]);
  await rows(adult, `select horsegpt.msg_delete($1)`, [one1]);
  const read = async () => rows(parent, `select * from horsegpt.guardian_msg_list($1, $2)`, [teen, barn]);
  const chat = async () => (await rows(parent, `select * from horsegpt.guardian_msg_chats($1)`, [teen])).find((c) => c.chat === barn);
  let got = await read();
  assert(got.length === 2 && got.find((m) => m.id === one1)?.removed && got.find((m) => m.id === one1).earlier[0] === "first words", "the deleted one");
  assert((await chat()).messages === 2, "the count leaves out the deleted one");
  const kinds = await rows(parent, `select detail from horsegpt.guardian_teen_activity($1)`, [teen]);
  assert(kinds.filter((k) => /\(deleted\) later words/.test(k.detail)).length === 1, "not in the activity list, or twice");
  await asOwner();
  await db.query(`delete from horsegpt.profiles where id = $1`, [barn]);
  got = await read();
  assert(got.length === 2 && got.every((m) => m.removed) && got.some((m) => m.id === two && m.body === "stay late"), "gone with the page");
});

await check("a deleted group message stays on the parent's activity list, marked as deleted; one staff hid does not show", async () => {
  const { adult, parent, teen } = await family();
  const g = await groupOf(adult, teen), admin = await staff();
  const [gone, hidden] = [await send(adult, g, "come alone"), await send(adult, g, "rude words")];
  await rows(adult, `select horsegpt.msg_delete($1)`, [gone]);
  await hide(admin, teen, "group_message", hidden);
  const lines = (await rows(parent, `select detail from horsegpt.guardian_teen_activity($1)`, [teen])).map((r) => r.detail);
  assert(lines.filter((l) => l.includes("(deleted) come alone")).length === 1, "the deleted one is missing or doubled");
  assert(!lines.some((l) => l.includes("rude words")), "a hidden one shows");
});

const put = async (who, chat, name) => { const path = `${chat}/${who}/${name}`; await rows(who, `insert into storage.objects (bucket_id, name) values ('dm-media', $1)`, [path]); return path; };
const opens = async (who, path) => (await rows(who, `select 1 from storage.objects where bucket_id = 'dm-media' and name = $1`, [path])).length === 1;
const photo = async (who, chat, name, kind = "photo") => { const path = await put(who, chat, name); return { path, id: await send(who, chat, "look", { attachments: [{ kind, path }] }) }; };
const block = (who, whom) => rows(who, `insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [who, whom]);
const PUT = `insert into storage.objects (bucket_id, name) values ('dm-media', $1)`;
const PLACES = {
  direct: async (a, b) => { await follow(a, b); await follow(b, a); return (await one(`select horsegpt.dm_open($1) as id`, [a])).id; },
  group: (a, b, c) => groupOf(a, b, c),
  barn: (a, b, c) => barnOf(a, b, c),
};
async function place(kind) {
  await asOwner();
  const [a, b, c] = [await member(), await member(), await member()];
  return { a, b, c, chat: await PLACES[kind](a, b, c), report: kind === "direct" ? "message" : "group_message" };
}

for (const kind of Object.keys(PLACES)) {
  await check(`${kind}: a file opens for the people who see its message, a voice note too, and an unsent one only for whoever put it there`, async () => {
    const { a, b, chat } = await place(kind);
    const [sent, voice, draft] = [await photo(a, chat, "a.jpg"), await photo(a, chat, "v.webm", "voice"), await put(a, chat, "draft.jpg")];
    for (const f of [sent, voice]) assert((await opens(a, f.path)) && (await opens(b, f.path)), "a sent file doesn't open");
    assert((await opens(a, draft)) && !(await opens(b, draft)), "an unsent file");
    await asOwner();
    assert(!(await opens(await member(), sent.path)), "a stranger opens it");
  });

  await check(`${kind}: the file follows its message when staff hide it, put it back, or its sender deletes it, reported or not`, async () => {
    const admin = await staff();
    const { a, b, chat, report } = await place(kind);
    const [hidden, reported, plain, kept] = [await photo(a, chat, "1.jpg"), await photo(a, chat, "2.jpg"), await photo(a, chat, "3.jpg"), await photo(a, chat, "4.jpg")];
    await hide(admin, b, report, hidden.id);
    assert(!(await opens(b, hidden.path)) && (await opens(a, hidden.path)), "hidden");
    await putBack(admin, a, report, hidden.id);
    assert(await opens(b, hidden.path), "put back");
    await rows(b, `select horsegpt.report_item($1, $2, 'harassment')`, [report, reported.id]);
    assert(await opens(b, reported.path), "reported, still in the chat");
    for (const m of [reported, plain]) {
      await rows(a, `select horsegpt.msg_delete($1)`, [m.id]);
      assert(!(await opens(b, m.path)), "deleted");
    }
    assert(await opens(b, kept.path), "another message's file closed too");
  });
}

for (const kind of ["group", "barn"]) {
  await check(`${kind}: after a block each one's files follow their messages, both ways, and the others notice nothing`, async () => {
    // The two are teammates; the barn's owner is somebody else, because a block by the owner ends the membership.
    const { a: owner, b: a, c: b, chat } = await place(kind);
    const [x, y] = [await photo(a, chat, "x.jpg"), await photo(b, chat, "y.jpg")];
    assert((await opens(b, x.path)) && (await opens(a, y.path)), "before");
    await block(a, b);
    const later = await photo(a, chat, "later.jpg");
    assert(!(await opens(b, x.path)) && !(await opens(b, later.path)) && !(await opens(a, y.path)), "after");
    for (const f of [x, y, later]) assert(await opens(owner, f.path), "the owner lost one");
  });
}

await check("private: nobody can put a file in a chat they can't write in; a first message still takes one", async () => {
  const { a, b, chat } = await friends();
  await block(a, b);
  for (const who of [a, b]) {
    await as("authenticated", who);
    await mustFail(PUT, [`${chat}/${who}/late.jpg`], /row-level security/);
  }
  await asOwner();
  const [from, to] = [await member(), await member()];
  await as("authenticated", from);
  const first = (await one(`select horsegpt.dm_open($1) as id`, [to])).id;
  const f = await photo(from, first, "hello.jpg");
  assert(await opens(to, f.path), "the first message's file doesn't open");
});

await check("a group that shrinks to one adult and one teen: files follow the parent rule, and a linked parent still opens them", async () => {
  // Nobody follows anybody here, so with two people left the parent rule covers the adult's messages.
  await asOwner();
  const [adult, parent, third] = [await member(), await member(), await member()];
  const teen = await teenAccount();
  await asOwner();
  await linkParent(parent, teen);
  const g = await groupOf(adult, teen, third);
  const f = await photo(adult, g, "before.jpg");
  assert(await opens(teen, f.path), "with three people");
  await asOwner();
  await db.query(`delete from horsegpt.group_members where group_id = $1 and user_id = $2`, [g, third]);
  assert((await list(teen, g)).every((m) => m.id !== f.id) && !(await opens(teen, f.path)), "with two people");
  assert(await opens(parent, f.path), "the parent lost it");
  await as("authenticated", adult);
  await mustFail(PUT, [`${g}/${adult}/after.jpg`], /row-level security/);
});

await check("a chat with a page: both sides open each other's files", async () => {
  await asOwner();
  const [owner, buyer] = [await member(), await member()];
  await asOwner();
  const shop = await page(owner, "business");
  await asOwner();
  await db.query(`update horsegpt.profiles set claim_status = 'claimed' where id = $1`, [shop]);
  const chat = (await rows(buyer, `select horsegpt.msg_open_page($1) as id`, [shop]))[0].id;
  const [ask, answer] = [await photo(buyer, chat, "ask.jpg"), await photo(owner, chat, "answer.jpg")];
  assert((await opens(owner, ask.path)) && (await opens(buyer, answer.path)), "one side can't open the other's");
});

await finish();

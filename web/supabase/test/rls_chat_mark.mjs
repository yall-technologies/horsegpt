// An open chat's mark changes only when that chat has something new, and only people in the chat get one.
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, block, joinActive, makeGroup, member, one, rows } from "./harness/wave5_groups-helpers.mjs";

const mark = async (who, chat = null) => { await as("authenticated", who); return (await rows(`select * from horsegpt.chat_mark($1)`, [chat]))[0]?.mark ?? null; };
const dm = async (a, b) => { await as("authenticated", a); return (await one(`select horsegpt.dm_open($1) t`, [b])).t; };
const say = async (a, t, body) => { await as("authenticated", a); return (await one(`select horsegpt.dm_send($1, $2, '[]', null) m`, [t, body])).m; };

await check("a private chat: a new or deleted message changes the mark, reading it doesn't", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const t = await dm(a, b);
  const empty = await mark(b, t);
  await say(a, t, "hello");
  const one1 = await mark(b, t);
  assert(empty && one1 && one1 !== empty && one1 === (await mark(b, t)), "new message, then steady");
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_mark_read($1)`, [t]);
  assert((await mark(b, t)) === one1, "reading changes nothing in the chat");
  const m = await say(b, t, "hi");
  assert((await mark(a, t)) !== one1, "the other side sees it too");
  const two = await mark(a, t);
  await as("authenticated", b);
  await db.query(`select horsegpt.dm_delete_message($1)`, [m]);
  assert((await mark(a, t)) !== two, "a deleted message moves it");
  assert((await mark(c, t)) === null, "someone outside gets nothing");
});

await check("the inbox mark changes for the two people in the chat only", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const t = await dm(a, b);
  const [b0, c0] = [await mark(b), await mark(c)];
  await say(a, t, "hello");
  await asOwner();
  await db.query(`update horsegpt_lockbox.dm_threads set last_message_at = now() + interval '1 second' where id = $1`, [t]);
  assert((await mark(b)) !== b0 && (await mark(c)) === c0, "only theirs");
});

await check("a blocked chat gives no mark", async () => {
  const [a, b] = [await member(), await member()];
  const t = await dm(a, b);
  await say(a, t, "hello");
  await block(b, a);
  assert((await mark(b, t)) === null, "blocked");
});

await check("a group chat: members get a mark that moves, others get nothing", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const g = await makeGroup(a);
  await joinActive(g.id, b);
  const before = await mark(b, g.id);
  await as("authenticated", a);
  await db.query(`select horsegpt.group_chat_send($1, 'hello all')`, [g.id]);
  assert(before && (await mark(b, g.id)) !== before, "moved");
  assert((await mark(c, g.id)) === null, "not in the group");
});

await check("the Admin setting decides how often, and signed-out visitors get nothing", async () => {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = '25' where key = 'chat_check_seconds'`);
  const a = await member();
  await as("authenticated", a);
  assert((await one(`select every_seconds from horsegpt.chat_mark()`)).every_seconds === 25, "25");
  await as("anon", null);
  await mustFail(`select * from horsegpt.chat_mark()`);
});

await finish();

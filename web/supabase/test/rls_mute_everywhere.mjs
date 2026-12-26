// Mute reaches group posts, private chats and marketplace ads, tells nobody, and never hides anything from anyone else.
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { assert, one, rows, member, makeGroup, joinActive } from "./harness/wave5_groups-helpers.mjs";
import { ad } from "./harness/wave4-helpers.mjs";
import { page } from "./harness/profiles_social-helpers.mjs";

const table = (kind) => (kind === "group" || kind === "chat" ? "muted_places" : "mutes");
const mute = async (who, kind, id) => {
  await as("authenticated", who);
  await db.query(`insert into horsegpt.${table(kind)} (target_kind, target_id) values ($1, $2)`, [kind, id]);
};
const unmute = async (who, kind, id) => {
  await as("authenticated", who);
  await db.query(`delete from horsegpt.${table(kind)} where target_kind = $1 and target_id = $2`, [kind, id]);
};
const notices = async (who, kind) => {
  await asOwner();
  return (await rows(`select 1 from horsegpt.notifications where user_id = $1 and kind = $2`, [who, kind])).length;
};
const notify = async (to, from, kind, refKind, ref) => {
  await asOwner();
  await db.query(`select horsegpt.notify($1, 'comments', $4, 'New', null, '/feed', $2, $3, $5)`, [to, from, refKind, kind, ref]);
};
const listed = async (who) => {
  await as("authenticated", who);
  return (await rows(`select id from horsegpt.market_search()`)).map((r) => r.id);
};

await check("a muted group sends no notice of new posts, still sends invites, and comes back when unmuted", async () => {
  const [host, reader, other] = [await member(), await member(), await member()];
  const g = await makeGroup(host);
  await joinActive(g.id, reader);
  await joinActive(g.id, other);
  await mute(reader, "group", g.id);
  const post = async (body) => { await as("authenticated", host); await db.query(`select horsegpt.group_post_add($1, $2)`, [g.id, body]); };
  await post("Practice at six");
  assert((await notices(reader, "group_post")) === 0, "the muted one is quiet");
  assert((await notices(other, "group_post")) === 1, "everyone else is told");
  await as("authenticated", reader);
  assert((await rows(`select * from horsegpt.group_post_list($1)`, [g.id])).length === 1, "the post is still there to read");
  await notify(reader, host, "group_invite", "group", g.id);
  assert((await notices(reader, "group_invite")) === 1, "an invite still arrives");
  await unmute(reader, "group", g.id);
  await post("Moved to seven");
  assert((await notices(reader, "group_post")) === 1, "told again");
});

await check("a muted chat is quiet for me only, and only that chat", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await asOwner();
  const open = async (x, y) => (await one(`insert into horsegpt.barnline_threads (member_a, member_b) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid)) returning id`, [x, y])).id;
  const [ab, ac] = [await open(a, b), await open(a, c)];
  await mute(a, "chat", ab);
  await notify(a, b, "new_message", "thread", ab);
  assert((await notices(a, "new_message")) === 0, "the muted chat");
  await notify(b, a, "new_message", "thread", ab);
  assert((await notices(b, "new_message")) === 1, "the other person still gets notices");
  await notify(a, c, "new_message", "thread", ac);
  assert((await notices(a, "new_message")) === 1, "my other chat");
  await as("authenticated", a);
  assert((await one(`select horsegpt.chat_other($1) o`, [ab])).o === b, "I can find who the chat is with");
  await as("authenticated", c);
  assert((await one(`select horsegpt.chat_other($1) o`, [ab])).o === null, "an outsider can't");
});

await check("a muted seller's or page's ads leave my list and nobody else's; safety notices always arrive", async () => {
  const [seller, me, other] = [await member(), await member(), await member()];
  const id = await ad(seller);
  assert((await listed(me)).includes(id), "there before");
  await mute(me, "member", seller);
  assert(!(await listed(me)).includes(id), "gone for me");
  assert((await listed(other)).includes(id), "there for others");
  assert((await listed(seller)).includes(id), "there for the seller");
  await as("authenticated", me);
  assert((await rows(`select id from horsegpt.listings where id = $1`, [id])).length === 1, "a direct link still opens");
  await asOwner();
  await db.query(`select horsegpt.notify($1, 'safety', 'urgent_report', 'Check on them', null, null, $2)`, [me, seller]);
  assert((await notices(me, "urgent_report")) === 1, "safety gets through");
  await unmute(me, "member", seller);
  assert((await listed(me)).includes(id), "back");
  const farm = await page(seller);
  await asOwner();
  await db.query(`update horsegpt.listings set profile_id = $2 where id = $1`, [id, farm.id ?? farm]);
  await mute(me, "profile", farm.id ?? farm);
  assert(!(await listed(me)).includes(id), "gone when I mute the page it was posted from");
});

const flip = async (on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $1 where key = 'mute_everywhere'`, [on]); };
await check("with the switch off, saved mutes do nothing, no new one can be saved, and turning it on brings them back", async () => {
  const [seller, me] = [await member(), await member()];
  const id = await ad(seller);
  await asOwner();
  const chat = (await one(`insert into horsegpt.barnline_threads (member_a, member_b) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid)) returning id`, [seller, me])).id;
  await mute(me, "chat", chat);
  await mute(me, "member", seller);
  await flip(false);
  assert((await listed(me)).includes(id), "the ad shows while it is off");
  await as("authenticated", me);
  await mustFail(`insert into horsegpt.muted_places (target_kind, target_id) values ('group', $1)`, [chat], /row-level security/);
  await unmute(me, "member", seller);
  await notify(me, seller, "new_message", "thread", chat);
  assert((await notices(me, "new_message")) === 1, "told while it is off");
  await flip(true);
  await notify(me, seller, "new_message", "thread", chat);
  assert((await notices(me, "new_message")) === 1, "quiet again");
});

await check("my mute list names groups and chats; nobody can read or make another member's mutes; odd kinds are refused", async () => {
  const [me, other] = [await member(), await member()];
  const g = await makeGroup(me);
  await asOwner();
  const chat = await one(`insert into horsegpt.barnline_threads (member_a, member_b) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid)) returning id`, [me, other]);
  await mute(me, "group", g.id);
  await mute(me, "chat", chat.id);
  const list = await rows(`select * from horsegpt.social_my_mutes()`);
  assert(list.find((m) => m.target_kind === "group")?.slug === g.slug, "the group and its address");
  assert(/^Chat with /.test(list.find((m) => m.target_kind === "chat")?.name), "who the chat is with");
  await mustFail(`insert into horsegpt.muted_places (target_kind, target_id) values ('planet', gen_random_uuid())`);
  await mustFail(`insert into horsegpt.muted_places (muter, target_kind, target_id) values ('${other}', 'group', '${g.id}')`);
  await mustFail(`select horsegpt.muted_place('${other}', 'thread', '${chat.id}')`, [], /permission denied/);
  await as("authenticated", other);
  assert((await rows(`select * from horsegpt.mutes`)).length === 0, "the other person can't see they were muted");
});

await finish();

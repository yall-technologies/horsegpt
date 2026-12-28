// The social feed's second part: who hears what and how often, what a group's admins look at first, and what an account that isn't active can do. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_more_rules.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/profiles_social-helpers.mjs";
import { befriend, card, enter, group, ids, rules, same, setting, val } from "./harness/social-helpers.mjs";

const run = async (uid, sql, args = []) => { await enter(uid); return val(sql, args); };
const refused = async (uid, sql, args, why) => { await enter(uid); await mustFail(sql, args, why); };
const told = async (uid, kind) => { await asOwner(); return val("select count(*)::int from horsegpt.notifications where user_id = $1 and kind = $2", [uid, kind]); };
const people = async (n) => { const out = []; for (let i = 0; i < n; i++) out.push(await member()); return out; };
const FRIEND = "select horsegpt.friend_ask($1, $2)", PART = "select horsegpt.post_part($1, $2, $3)", LIVE = "select horsegpt.live_do($1, $2)", REPLAY = "select horsegpt.live_replay_set($1, $2, 60)", WRITE = "select horsegpt.post_write_more($1)";
const soon = new Date(Date.now() + 36e5).toISOString(), link = (x) => `https://www.youtube.com/watch?v=${x.repeat(11)}`;
const state = async (id) => { await asOwner(); return val("select state from horsegpt.posts where id = $1", [id]); };

await check("a friend request taken back counts toward the day, and asking again is told once the days in Admin have passed", async () => {
  const [a, b, c, d, e] = await people(5); await setting("friend_asks_per_day", 3);
  const asked = async () => (await enter(b), (await db.query("select user_id from horsegpt.my_friend_asks()")).rows.length);
  for (let i = 0; i < 4; i++) { await run(a, FRIEND, [b, "ask"]); same(await asked(), 1, "waiting"); await run(a, FRIEND, [b, "take_back"]); same(await asked(), 0, "gone from their list"); }
  same(await told(b, "friend_asked"), 1, "told once");
  await refused(b, FRIEND, [a, "yes"], /HG_NOT_FOUND/);
  for (const x of [c, d]) { await run(a, FRIEND, [x, "ask"]); await run(a, FRIEND, [x, "take_back"]); }
  await refused(a, FRIEND, [e, "ask"], /HG_RATE_LIMIT/);
  same(await told(e, "friend_asked"), 0, "past the limit");
  await asOwner(); await db.query("update horsegpt.friend_asks set asked_at = now() - interval '6 days' where from_id = $1", [a]);
  await run(a, FRIEND, [b, "ask"]); same(await told(b, "friend_asked"), 1, "six days on"); await run(a, FRIEND, [b, "take_back"]);
  await asOwner(); await db.query("update horsegpt.friend_asks set asked_at = now() - interval '8 days' where from_id = $1", [a]);
  await run(a, FRIEND, [b, "ask"]); same(await told(b, "friend_asked"), 2, "eight days on");
  await run(b, FRIEND, [a, "yes"]); await asOwner(); same(await val("select horsegpt.are_friends($1, $2)", [a, b]), true, "and a yes still makes friends");
});

await check("in a group that looks at posts first, a live's changed link and a replay wait for an admin; a change that changes nothing doesn't", async () => {
  const [boss, writer, reader] = await people(3), g = await group(boss, { people: [writer, reader] }); await rules(boss, g, { approve: true });
  const id = randomUUID(), send = (who, live, post = {}) => run(who, WRITE, [{ id, body: "Sample live", audience: "group", ref: g, ...post, extras: { live: { kind: "together", link: link("a"), starts_at: soon, ...live } } }]);
  const approve = () => run(boss, "select horsegpt.post_do($1, 'approve')", [id]), sees = async () => (await ids(reader, "group", { ref: g })).includes(id);
  same([await send(writer), await approve(), await sees()], ["waiting", "live", true], "first look");
  same([await send(writer), await sees()], ["live", true], "sent again as it was");
  same([await send(writer, { link: link("b") }), await state(id), await sees()], ["waiting", "waiting", false], "another link"); await approve();
  same(await send(writer, { link: link("b"), questions: true }), "waiting", "questions"); await approve();
  same(await send(writer, { link: link("b"), questions: true, starts_at: new Date(Date.now() + 72e5).toISOString() }), "waiting", "another time"); await approve();
  await run(writer, LIVE, [id, "start"]); await run(writer, LIVE, [id, "end"]); same(await state(id), "live", "over");
  const file = `${writer}/${id}/replay.mp4`; same([await run(writer, REPLAY, [id, file]), await state(id), await sees()], ["waiting", "waiting", false], "the replay");
  same(await told(boss, "group_post_waiting"), 5, "its admin hears each time"); await approve();
  same([await run(writer, REPLAY, [id, file]), await sees(), (await card(reader, id)).more.file.path], ["live", true, file], "looked at, and the same file again");
  // An admin's own live, and one outside a group, go straight up.
  const own = randomUUID(), open = randomUUID();
  for (const [who, post, x] of [[boss, { audience: "group", ref: g }, own], [writer, { audience: "everyone" }, open]]) {
    const at = (l) => run(who, WRITE, [{ id: x, body: "Sample live", ...post, extras: { live: { kind: "together", link: link(l), starts_at: soon } } }]);
    same([await at("a"), await at("b")], ["live", "live"], "link"); await run(who, LIVE, [x, "start"]); await run(who, LIVE, [x, "end"]);
    same([await run(who, REPLAY, [x, `${who}/${x}/replay.mp4`]), await state(x)], ["live", "live"], "replay");
  }
});

await check("a guest on a live hears once, and again only after a no", async () => {
  const [host, guest] = await people(2); await befriend(host, guest); const id = randomUUID();
  await run(host, WRITE, [{ id, body: "Barn talk", audience: "everyone", extras: { live: { kind: "sound", starts_at: soon } } }]);
  const ask = (what = "ask_speaker") => run(host, PART, [id, what, guest]);
  await ask(); await ask(); await ask(); same(await told(guest, "live_asked"), 1, "still thinking");
  await run(host, PART, [id, "out", guest]); await ask(); same(await told(guest, "live_asked"), 1, "taken off and asked anew");
  await run(guest, PART, [id, "no", null]); await ask(); same(await told(guest, "live_asked"), 2, "after a no");
  await ask("ask_moderator"); await ask("ask_moderator"); same(await told(guest, "live_asked"), 3, "the chat is its own question");
  await run(guest, PART, [id, "yes", null]); await ask(); same(await told(guest, "live_asked"), 3, "already on it");
});

for (const status of ["frozen", "banned", "closed"]) await check(`an account that is ${status} changes nothing and tells nobody`, async () => {
  const [a, pal, guest, fan] = await people(4); for (const x of [pal, guest, fan]) await befriend(a, x);
  const g = await group(a, { people: [pal] }), folder = await run(a, "select horsegpt.set_save('folder', 'Trailers')"), id = randomUUID(), over = randomUUID();
  await run(a, WRITE, [{ id, body: "Barn talk", audience: "everyone", extras: { live: { kind: "sound", starts_at: soon } } }]); await run(fan, PART, [id, "remind", null]);
  await run(a, WRITE, [{ id: over, body: "Last week", audience: "everyone", extras: { live: { kind: "sound", starts_at: soon } } }]); await run(a, LIVE, [over, "start"]); await run(a, LIVE, [over, "end"]);
  await run(pal, WRITE, [{ id: randomUUID(), body: "x", audience: "everyone", extras: {} }]); const theirs = await run(pal, "select id from horsegpt.posts where author = $1 limit 1", [pal]);
  await run(fan, "select horsegpt.note_write($1, 'This was the 2024 show')", [theirs]); await asOwner(); const note = await val("select id from horsegpt.post_notes where post_id = $1", [theirs]);
  await asOwner(); const said = await val("insert into horsegpt.post_comments (post_id, author, body) values ($1, $2, 'Nice one') returning id", [id, fan]);
  await db.query("select set_config('horsegpt.allow_status_change', 'on', true)"); await db.query("update horsegpt.accounts set status = $2 where user_id = $1", [a, status]);
  for (const [sql, args] of [
    ["select horsegpt.set_person($1, $2, true)", [folder, pal]], ["select horsegpt.set_put($1, $2, true)", [folder, id]], ["select horsegpt.set_drop($1)", [folder]],
    [PART, [id, "ask_speaker", guest]], [PART, [id, "ask_moderator", guest]], [LIVE, [id, "start"]], [REPLAY, [over, `${a}/${over}/replay.mp4`]],
    ["select horsegpt.note_do($1, 'helpful')", [note]], ["select horsegpt.comment_do($1, 'pin')", [said]], ["select horsegpt.group_more_set($1, false, true, '{}')", [g]], ["select horsegpt.group_keep($1, true)", [g]],
    [WRITE, [{ id, body: "Changed", audience: "everyone", extras: {} }]],
  ]) await refused(a, sql, args, /Sign in first/);
  same([await told(pal, "folder_shared"), await told(guest, "live_asked"), await told(fan, "live_now")], [0, 0, 0], "nobody hears");
});

await check("a post beside another carries how that video was set to play, its own sound off and the sound put on it", async () => {
  const [a, b] = await people(2), hum = randomUUID(), first = randomUUID(), second = randomUUID(), file = (u, id, n) => `${u}/${id}/${n}`;
  await run(a, WRITE, [{ id: hum, body: "Hum", audience: "everyone", extras: { file: { path: file(a, hum, "hum.m4a"), kind: "sound", name: "Hum", seconds: 3 } } }]);
  await run(a, WRITE, [{ id: first, body: "Run", audience: "everyone", media: [file(a, first, "run.mp4")], extras: { clip: { muted: true, end: 2 }, sound_of: hum } }]);
  await run(b, WRITE, [{ id: second, body: "Mine", audience: "everyone", media: [file(b, second, "run.mp4")], extras: { beside: first, beside_how: "after" } }]);
  const { path, long, clip, sound_path } = (await card(b, second)).more.beside;
  same([path, long, clip.muted, clip.end, sound_path], [file(a, first, "run.mp4"), false, true, 2, file(a, hum, "hum.m4a")], "beside");
});

await check("a repost carries how the first video was set to play, and a sound its reader may not hear stays out", async () => {
  const [a, b, c] = await people(3), [hum, shut, own, first, second, third, plain] = Array.from({ length: 7 }, () => randomUUID()), file = (u, id, n) => `${u}/${id}/${n}`;
  const sound = (id) => ({ file: { path: file(a, id, "hum.m4a"), kind: "sound", name: "Hum", seconds: 3 } }), quoted = async (who, id) => (await card(who, id)).quote;
  const repost = async (of) => { const id = randomUUID(); await run(b, WRITE, [{ id, body: "Look", audience: "everyone", quote: of, extras: {} }]); return id; };
  await run(a, WRITE, [{ id: hum, body: "Hum", audience: "everyone", extras: sound(hum) }]); await run(a, WRITE, [{ id: shut, body: "Hum", audience: "everyone", extras: sound(shut) }]);
  await run(a, WRITE, [{ id: first, body: "Run", audience: "everyone", media: [file(a, first, "run.mp4")], extras: { clip: { muted: true, start: 1 }, sound_of: hum } }]);
  await run(a, WRITE, [{ id: second, body: "Run", audience: "everyone", media: [file(a, second, "run.mp4")], extras: { clip: { muted: true }, sound_path: file(a, second, "voice.m4a") } }]);
  await run(a, WRITE, [{ id: third, body: "Run", audience: "everyone", media: [file(a, third, "run.mp4")], extras: { clip: { muted: true }, sound_of: shut } }]);
  await run(a, WRITE, [{ id: plain, body: "Run", audience: "everyone", media: [file(a, plain, "run.mp4")], extras: {} }]);
  const [r1, r2, r3, r4] = [await repost(first), await repost(second), await repost(third), await repost(plain)];
  const one = await quoted(c, r1); same([one.clip, one.sound_path], [{ muted: true, start: 1 }, file(a, hum, "hum.m4a")], "a sound from another post");
  same((await quoted(c, r2)).sound_path, file(a, second, "voice.m4a"), "a sound of its own");
  same((await quoted(c, r3)).sound_path, file(a, shut, "hum.m4a"), "while that post is open");
  await run(a, "select horsegpt.post_do($1, 'archive')", [shut]);
  const three = await quoted(c, r3); same([three.clip, three.sound_path], [{ muted: true }, undefined], "its sound shut, still quiet");
  const four = await quoted(c, r4); same(["clip" in four, "sound_path" in four], [false, false], "nothing set");
  await run(a, "select horsegpt.post_do($1, 'archive')", [first]); same(await quoted(c, r1), { gone: true }, "gone with its post");
});

await check("a folder shared, deleted and made again tells the same person once in the days Admin sets", async () => {
  const [a, pal, other, b] = await people(4); for (const x of [pal, other]) await befriend(a, x); await befriend(b, pal);
  const share = async (who, to) => { const f = await run(who, "select horsegpt.set_save('folder', $1)", [`Trailers ${randomUUID().slice(0, 8)}`]); await run(who, "select horsegpt.set_person($1, $2, true)", [f, to]); return f; };
  for (let i = 0; i < 4; i++) await run(a, "select horsegpt.set_drop($1)", [await share(a, pal)]);
  same(await told(pal, "folder_shared"), 1, "one word for four folders");
  const last = await share(a, pal); same(await run(pal, "select id from horsegpt.set_cards('folder', null, $1)", [last]), last, "it is in their list all the same");
  await share(a, other); same(await told(other, "folder_shared"), 1, "somebody else hears");
  await share(b, pal); same(await told(pal, "folder_shared"), 2, "and from somebody else");
  await asOwner(); await db.query("update horsegpt.notifications set created_at = now() - interval '8 days' where user_id = $1", [pal]);
  await share(a, pal); same(await told(pal, "folder_shared"), 3, "after the days are up");
});
await finish();

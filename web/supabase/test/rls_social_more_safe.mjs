// Members under 18, posts without a name and a live's stream: what the social feed's second part must never let through. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_more_safe.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate, linkParent, member } from "./harness/profiles_social-helpers.mjs";
import { befriend, card, enter, follow, group, ids, same, setting, val } from "./harness/social-helpers.mjs";

const run = async (uid, sql, args = []) => { await enter(uid); return val(sql, args); };
const refused = async (uid, sql, args, why) => { await enter(uid); await mustFail(sql, args, why); };
const list = async (uid, sql, args = []) => { await enter(uid); return (await db.query(sql, args)).rows; };
const flag = async (key, on) => { await asOwner(); await db.query("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]); };
const more = async (uid, extras, post = {}) => { const id = post.id ?? randomUUID(); await run(uid, "select horsegpt.post_write_more($1)", [{ id, body: "Sample words", audience: "everyone", ...post, extras }]); return id; };
const kid = (age = 15) => member({ is_18_plus: false, birth_date: birthDate(age) });
const linked = async (parent, teen) => { await asOwner(); await linkParent(parent, teen); };
const told = async (who, kind) => { await asOwner(); return (await db.query("select title, body from horsegpt.notifications where user_id = $1 and kind = $2", [who, kind])).rows; };
const folder = (uid, name = "Trailers", about = null) => run(uid, "select horsegpt.set_save('folder', $1, $2)", [name, about]);
const PERSON = "select horsegpt.set_person($1, $2, $3)", PART = "select horsegpt.post_part($1, $2, $3)", SETS = "select name, about, asked, people from horsegpt.set_cards('folder', null, $1)";
const live = (extra = {}) => ({ live: { kind: "sound", starts_at: new Date().toISOString(), ...extra } });
const nameless = async () => { const [boss, writer, reader] = [await member(), await member({ first_name: "Sampson", last_name: "Hidden" }), await member()], club = await group(boss, { people: [writer, reader] }); await run(boss, "select horsegpt.group_more_set($1, false, true, '{}')", [club]); return { boss, writer, reader, club, at: { audience: "group", ref: club } }; };

await check("a shared folder never carries words from an adult to somebody under 18 they may not message", async () => {
  const [adult, teen, pal, mum] = [await member(), await kid(), await member(), await member()];
  await follow(adult, teen); const mine = await folder(adult, "Private words", "More private words");
  await refused(adult, PERSON, [mine, teen, true], /HG_FOLDER_AGE/);
  same([await told(teen, "folder_shared"), await list(teen, SETS, [mine])], [[], []], "nothing reaches them");
  // Not through a third person's folder either.
  await linked(mum, teen); await befriend(mum, teen); await befriend(mum, pal);
  const family = await folder(mum); await run(mum, PERSON, [family, teen, true]); await refused(mum, PERSON, [family, pal, true], /HG_FOLDER_AGE/);
  // A folder shut its words again when the two may no longer message.
  await follow(teen, adult); await run(adult, PERSON, [mine, teen, true]); same((await list(teen, SETS, [mine])).length, 1, "with a linked parent and a follow back");
  await enter(teen); await db.query("delete from horsegpt.follows where follower = $1 and target_id = $2", [teen, adult]);
  same(await list(teen, SETS, [mine]), [], "after the teen stops following");
});

await check("whoever left a shared folder is asked once, and is back only with their yes", async () => {
  const [me, pal, other] = [await member(), await member(), await member()]; await befriend(me, pal); await befriend(me, other);
  const f = await folder(me, "Trailers", "Blue ones"), open = async (u) => (await list(u, SETS, [f]))[0];
  await run(me, PERSON, [f, pal, true]); await run(pal, PERSON, [f, pal, false]); same(await open(pal), undefined, "left");
  await refused(pal, PERSON, [f, pal, true], /HG_NOT_YOURS/);
  await run(me, PERSON, [f, pal, true]); await run(me, PERSON, [f, pal, true]);
  same([await told(pal, "folder_shared"), await told(pal, "folder_asked")].map((r) => r.length), [1, 1], "one word each");
  same(await open(pal), { name: "Trailers", about: null, asked: true, people: null }, "only the question");
  same((await open(me)).people.map((p) => p.asked), [true], "its owner sees who hasn't answered");
  await refused(pal, "select horsegpt.set_put($1, $2, true)", [f, await more(pal, {})], /HG_NOT_YOURS/);
  await run(pal, PERSON, [f, pal, true]); same((await open(pal)).about, "Blue ones", "said yes");
  await run(pal, PERSON, [f, pal, false]); await run(me, PERSON, [f, pal, true]); await run(pal, PERSON, [f, pal, false]);
  await refused(me, PERSON, [f, pal, true], /HG_LEFT/);
  // Taken off and put back by its owner: no second notice.
  await run(me, PERSON, [f, other, true]); await run(me, PERSON, [f, other, false]); same(await open(other), undefined, "taken off"); await run(me, PERSON, [f, other, true]);
  same([(await open(other)).asked, (await told(other, "folder_shared")).length], [false, 1], "back, told once");
});

await check("no note without a name goes on a post by somebody under 18, or where comments are shut", async () => {
  const [adult, teen, grown] = [await member(), await kid(), await member()], NOTE = "select horsegpt.note_write($1, 'Sample note', 'https://example.com/me')";
  const theirs = await more(teen, {}), shut = await more(grown, {}, { who_comments: "nobody" }), open = await more(grown, {});
  await refused(adult, NOTE, [theirs], /HG_CLOSED/); await refused(adult, NOTE, [shut], /HG_CLOSED/); await run(adult, NOTE, [open]);
  same([(await card(adult, theirs)).more.can_note, (await card(adult, shut)).more.can_note, (await card(adult, open)).more.can_note], [undefined, undefined, true], "where the box shows");
  // One left from before a birthday was put right stays with its writer.
  await asOwner(); await db.query("insert into horsegpt.post_notes (post_id, author, body) values ($1, $2, 'Older note')", [theirs, adult]);
  const read = async (u) => (await list(u, "select body from horsegpt.note_cards($1)", [theirs])).length;
  same([await read(teen), await read(grown), await read(adult)], [0, 0, 1], "who reads an older one");
});

await check("a post without a name can't be put in its writer's own series or podcast, before or after", async () => {
  const { writer, reader, at } = await nameless(), series = await run(writer, "select horsegpt.set_save('series', 'Sampson rides')"), PUT = "select horsegpt.set_put($1, $2, true)";
  const id = await more(writer, { anonymous: true }, at); await refused(writer, PUT, [series, id], /HG_NOT_FOUND/);
  const named = await more(writer, {}, at); await run(writer, PUT, [series, named]); same((await card(reader, named)).more.sets.length, 1, "with a name");
  await run(writer, "select horsegpt.comment_write($1, 'Mine')", [named]);
  const name = (await card(reader, named)).author_name; await asOwner(); await db.query("insert into horsegpt.notifications (user_id, category, kind, title, actor, ref_kind, ref_id) values ($1, 'comments', 'sample', $4, $2, 'post', $3)", [reader, writer, named, `${name} posted`]);
  await more(writer, { anonymous: true }, { ...at, id: named });
  const c = await card(reader, named); same([c.author_name, c.author, c.more.sets, (await ids(reader, "set", { ref: series })).length], ["A group member", null, undefined, 0], "after the name came off");
  same((await run(reader, "select horsegpt.comment_cards($1)", [named])).poster, false, "their earlier comment isn't marked as the writer's");
  await asOwner(); same((await db.query("select title, actor from horsegpt.notifications where ref_id = $1 and kind = 'sample'", [named])).rows, [{ title: "A group member posted", actor: null }], "older notices");
  same((await db.query("select count(*)::int n from horsegpt.notifications where ref_id = $1 and actor = $2 and kind <> 'comment'", [named, writer])).rows[0].n, 0, "no notice points at them");
});

await check("a post without a name lends no sound or video, and borrows none only its writer can use", async () => {
  const { writer, reader, club, at } = await nameless(), id = randomUUID(), sound = `group/${club}/${id}/a.m4a`;
  await more(writer, { anonymous: true, sound_path: sound }, { ...at, id });
  for (const key of ["sound_of", "beside"]) await refused(writer, "select horsegpt.post_write_more($1)", [{ id: randomUUID(), body: "x", audience: "everyone", extras: { [key]: id } }], /HG_NO_REMIX/);
  const own = await more(writer, {}, { audience: "followers" });
  await refused(writer, "select horsegpt.post_write_more($1)", [{ id: randomUUID(), body: "x", ...at, extras: { anonymous: true, beside: own } }], /HG_NO_REMIX/);
  // Used while it still had a name: the link goes when the name does.
  const lent = await more(writer, {}, at), uses = await more(writer, { sound_of: lent, beside: lent });
  await more(writer, { anonymous: true }, { ...at, id: lent });
  const c = (await card(reader, uses)).more; same([c.sound_of, c.sound_path, c.beside], [undefined, undefined, { gone: true }], "nothing leads back");
  same([await ids(reader, "sound", { ref: lent }), await ids(reader, "beside", { ref: lent })], [[], []], "and no list does");
});

await check("a linked parent reads what is said in the teen's group, but not who wrote a post without a name", async () => {
  const { writer, club, at } = await nameless(); await asOwner(); const [teen, mum] = [await kid(), await member()]; await linked(mum, teen); await run(teen, "select horsegpt.group_join($1)", [club]);
  await more(writer, { anonymous: true }, { ...at, body: "secret words" }); await more(writer, {}, { ...at, body: "signed words" });
  const seen = (await list(mum, "select detail from horsegpt.guardian_teen_activity($1)", [teen])).map((r) => r.detail).filter((d) => d.endsWith("words")).sort();
  same([seen[0], /^Sampson/.test(seen[1])], ["A group member: secret words", true], "both posts, one name");
});

await check("only our server says where a live plays from, only while phones may go live, and one stream is one person's", async () => {
  const [host, other, viewer] = [await member(), await member(), await member()], id = await more(host, live()), theirs = await more(other, live());
  const SET = "select horsegpt.live_stream_set($1, $2, $3, $4)", url = "https://example.com/watch", talking = async () => (await card(viewer, id)).more.live.talking[0].watch;
  await flag("social_live_phone", true);
  await refused(host, SET, [host, id, "s1", url], /permission denied/);
  const server = async (args) => { await asOwner(); await as("service_role", null); await db.query(SET, args); }, no = async (args, why) => { await asOwner(); await as("service_role", null); await mustFail(SET, args, why); };
  await no([viewer, id, "s1", url], /HG_NOT_YOURS/); await server([host, id, "s1", url]); same(await talking(), url, "on air");
  await no([other, theirs, "s1", url], /HG_NOT_YOURS/);
  await server([host, id, null, null]); same(await talking(), undefined, "off air");
  await flag("social_live_phone", false); await no([host, id, "s2", url], /HG_CLOSED/);
});

await check("every two people on a live may message each other, and an age above 13 needs a birthday", async () => {
  const [teen, mum, friend, plain] = [await kid(), await member(), await kid(16), await member({ is_18_plus: false })];
  await linked(mum, teen); await befriend(teen, mum); await befriend(teen, friend);
  const id = await more(teen, live()); await run(teen, PART, [id, "ask_speaker", mum]); await refused(teen, PART, [id, "ask_speaker", friend], /HG_GUEST_AGE/); await refused(teen, PART, [id, "ask_moderator", friend], /HG_GUEST_AGE/);
  await run(teen, PART, [id, "out", mum]); await run(teen, PART, [id, "ask_speaker", friend]); await run(friend, PART, [id, "yes", null]);
  await setting("live_min_age", 14); const start = [{ id: randomUUID(), body: "x", audience: "everyone", extras: live() }], WRITE = "select horsegpt.post_write_more($1)";
  await refused(plain, WRITE, start, /HG_LIVE_BIRTHDAY/); await setting("live_min_age", 16); await refused(teen, WRITE, start, /HG_LIVE_AGE/);
  await setting("live_min_age", 13); await run(plain, WRITE, start);
});

await check("a helper can hide a comment on the live they help with, but not its host's, and nothing more", async () => {
  const [host, helper, guest, rude] = [await member(), await member(), await member(), await member()]; await befriend(host, helper); await befriend(host, guest);
  const id = await more(host, live()), DO = "select horsegpt.comment_do($1, $2)", say = (u) => run(u, "select horsegpt.comment_write($1, 'Sample')", [id]);
  const [bad, own] = [await say(rude), await say(host)];
  await run(host, PART, [id, "ask_moderator", helper]); await refused(helper, DO, [bad, "tuck"], /HG_NOT_YOURS/);
  await run(helper, PART, [id, "yes", null]); same((await card(helper, id)).more.live.helps, true, "said yes"); await run(helper, DO, [bad, "tuck"]);
  same((await list(guest, "select horsegpt.comment_cards($1) as c", [id])).map((r) => r.c.id), [own], "gone for others");
  await refused(helper, DO, [own, "tuck"], /HG_NOT_YOURS/); await refused(helper, DO, [own, "pin"], /HG_NOT_YOURS/); await refused(rude, DO, [own, "tuck"], /HG_NOT_YOURS/);
  // A guest who talks and helps keeps both.
  await run(host, PART, [id, "ask_speaker", guest]); await run(guest, PART, [id, "yes", null]); await run(host, PART, [id, "ask_moderator", guest]);
  const l = (await card(guest, id)).more.live; same([l.my_part, l.my_said, l.helps], ["speaker", "yes", true], "both");
});

await check("the map says about where, never the spot, however small the box", async () => {
  const [me, other] = [await member(), await member()]; await more(me, { lat: 35.123456, lng: -101.654321 }, { place: "Home" });
  const at = (s, w, n, e) => list(other, "select lat, lng from horsegpt.map_spots($1, $2, $3, $4) where kind = 'post'", [s, w, n, e]);
  same([await at(35, -102, 36, -101), await at(35.1234, -101.6544, 35.1235, -101.6543)], [[{ lat: 35.12, lng: -101.65 }], []], "to about a mile");
  same((await list(me, "select lat from horsegpt.my_places()"))[0].lat, 35.123456, "my own list keeps it");
});

await check("two who were friends once can ask again; a no stays a no", async () => {
  const [a, b, c] = [await member(), await member(), await member()], ask = (x, y, what) => run(x, "select horsegpt.friend_ask($1, $2)", [y, what]);
  await ask(a, b, "ask"); await ask(b, a, "yes"); await enter(b); await db.query("delete from horsegpt.follows where follower = $1 and target_id = $2", [b, a]);
  await ask(a, b, "ask"); await ask(a, b, "ask"); same([(await list(b, "select by_me from horsegpt.my_friend_asks()")).length, (await told(b, "friend_asked")).length], [1, 2], "asked afresh, once");
  await ask(a, c, "ask"); await ask(c, a, "no"); await ask(a, c, "ask"); same((await told(c, "friend_asked")).length, 1, "after a no");
});

await check("a linked parent sees friend requests, shared folders, lives and notes, and hears about a phone button", async () => {
  const [mum, teen, adult, pal] = [await member(), await kid(), await member({ first_name: "Avery" }), await kid(16)]; await linked(mum, teen); await befriend(teen, adult); await befriend(teen, pal);
  await asOwner(); const stranger = await member({ first_name: "Quinn" }); await run(stranger, "select horsegpt.friend_ask($1, 'ask')", [teen]);
  const f = await folder(adult, "Saddle photos", "For Saturday"); await run(adult, PERSON, [f, teen, true]); await run(teen, PERSON, [await folder(teen, "Colts"), pal, true]);
  const show = await more(pal, live(), { body: "Barn talk" }); await run(pal, PART, [show, "ask_speaker", teen]); await run(teen, PART, [show, "yes", null]);
  await run(teen, PART, [await more(teen, live(), { body: "My talk" }), "ask_moderator", pal]);
  const post = await more(adult, {}); await run(teen, "select horsegpt.note_write($1, 'It was 2024')", [post]);
  const ACT = "select kind, detail from horsegpt.guardian_feed_activity($1)", rows = await list(mum, ACT, [teen]), has = (kind, words) => rows.some((r) => r.kind === kind && words.every((w) => r.detail.includes(w)));
  same([has("friend_request_received", ["Quinn", "no answer yet"]), has("folder_received", ["Avery", "Saddle photos", "For Saturday"]), has("folder", ["Colts"]), has("part_received", ["to talk on a live", "said yes", "Barn talk"]), has("part", ["help with their live chat", "My talk"]), has("note", ["It was 2024"])], Array(6).fill(true), JSON.stringify(rows));
  await refused(adult, ACT, [teen], /HG_NOT_PARENT/); await refused(teen, ACT, [teen], /HG_NOT_PARENT/);
  const links = (uid, rowsOf) => run(uid, "select horsegpt.links_save(null, $1::jsonb)", [JSON.stringify(rowsOf)]), call = { kind: "call", label: "Call me", url: "tel:+15550100" };
  await links(teen, [{ label: "Site", url: "https://example.com" }]); same((await told(mum, "child_shared_numbers")).length, 0, "a web link");
  await links(teen, [call]); await links(teen, [call, { label: "Site", url: "https://example.com" }]); await links(adult, [call]);
  const heard = await told(mum, "child_shared_numbers"); same([heard.length, / put phone numbers on a page$/.test(heard[0]?.title)], [1, true], "a phone button, once");
});

// This list is written again by more than one app: whoever does it next must keep every kind of line in it.
await check("a linked parent's older list still holds every kind of line", async () => {
  await asOwner(); const src = await val("select prosrc from pg_proc where oid = 'horsegpt.guardian_teen_activity(uuid, integer)'::regprocedure");
  const kinds = ["follows", "followed_by", "post", "comment", "comment_received", "group_message", "group_message_received", "direct_message", "direct_message_received", "money_request", "money_request_received", "money_sent", "money_received"];
  const from = ["follows f", "posts p", "post_comments c", "group_messages g", "group_posts p", "barn_messages m", "dm_messages d", "barnline_messages b", "cash_requests r", "cash_transfers c"];
  same([kinds.filter((k) => !src.includes(`'${k}'`)), from.filter((t) => !src.includes(t))], [[], []], "missing");
});
await finish();

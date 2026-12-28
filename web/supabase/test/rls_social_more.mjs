// What the social feed adds (20261227010000 to 010300): who sees a members-only post or group, posts without a name, lives, folders and notes.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_more.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, birthDate, member, page } from "./harness/profiles_social-helpers.mjs";
import { befriend, card, enter, follow, ids, same, sees, setting, val, write } from "./harness/social-helpers.mjs";

const flag = async (key, on) => { await asOwner(); await db.query("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]); };
const run = async (uid, sql, args = []) => { await enter(uid); return val(sql, args); };
const more = async (uid, extras, post = {}) => {
  const id = post.id ?? randomUUID();
  await run(uid, "select horsegpt.post_write_more($1)", [{ id, body: "Sample words", audience: "everyone", ...post, extras }]);
  await asOwner(); await db.query("update horsegpt.posts set created_at = clock_timestamp() where id = $1 and state = 'live' and created_at = now()", [id]);
  return id;
};
const plan = async (uid) => { await enter(uid); await db.query("select horsegpt.learn_creator_plan_set(900, 'Weekly training notes', true)"); };
const pays = async (who, creator, status = "active", until = "30 days") => { await asOwner(); await db.query("insert into horsegpt.learn_memberships (member_id, creator_id, monthly_cents, status, started_at, current_period_end) values ($1, $2, 900, $3, now(), now() + $4::interval)", [who, creator, status, until]); };
const group = async (owner, extra = "") => { await asOwner(); const id = randomUUID(); await db.query(`insert into horsegpt.groups (id, owner_id, slug, name, join_rule) values ($1, $2, $3, 'Sample group', 'open')`, [id, owner, `sample-${id.slice(0, 8)}`]);
  await db.query("insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values ($1, $2, 'owner', 'active', now()) on conflict do nothing", [id, owner]); if (extra) await db.query(`update horsegpt.groups set ${extra} where id = $1`, [id]); return id; };
const join = (uid, g) => run(uid, "select horsegpt.group_join($1)", [g]);
const part = (uid, post, what, who = null) => run(uid, "select horsegpt.post_part($1, $2, $3)", [post, what, who]);

await check("a members-only post shows to its writer, to who pays and to admins, and to nobody else by any door", async () => {
  const [star, fan, late, gone, stranger, staff] = [await member(), await member(), await member(), await member(), await member(), await admin()];
  await follow(stranger, star); await plan(star);
  await enter(star); await mustFail("select horsegpt.post_write_more($1)", [{ id: randomUUID(), body: "x", audience: "everyone", extras: { members_only: true } }], /HG_NO_PLAN/);
  await flag("social_memberships", true);
  const file = `${star}/p/lesson.mp4`, photo = `${star}/p/1.jpg`;
  const id = await more(star, { members_only: true, file: { path: file, kind: "video", name: "Lesson", seconds: 60 } }, { media: [photo] });
  await pays(fan, star); await pays(late, star, "past_due", "-1 day"); await pays(gone, star, "canceled");
  same([await sees(star, id), await sees(fan, id), await sees(late, id), await sees(gone, id), await sees(stranger, id), await sees(staff, id)], [true, true, true, false, false, true], "who sees it");
  same([await ids(stranger, "following"), await ids(stranger, "everyone"), await ids(stranger, "author", { ref: star }), await ids(fan, "members", { ref: star })], [[], [], [], [id]], "lists");
  same(await run(stranger, "select count(*)::int from horsegpt.posts where id = $1", [id]), 0, "the table itself");
  same([await run(stranger, "select horsegpt.post_media_ok($1)", [photo]), await run(stranger, "select horsegpt.post_file_ok($1)", [file]), await run(fan, "select horsegpt.post_file_ok($1)", [file])], [false, false, true], "files");
  await flag("social_memberships", false);
  same([await sees(fan, id), await sees(stranger, id)], [true, false], "switched off, nothing opens and who paid keeps it");
  await more(star, { members_only: true }, { id, body: "Still for members" });
  await more(star, {}, { id, body: "For all now" });
  same(await sees(stranger, id), true, "opened to all by its writer");
});

await check("a group for paying members: price first, no way in without paying, closed again when it lapses, admins stay", async () => {
  const [owner, helper, fan, free, inside] = [await member(), await member(), await member(), await member(), await member()];
  const g = await group(owner); await join(inside, g); await join(helper, g);
  await asOwner(); await db.query("update horsegpt.group_members set role = 'admin' where user_id = $1", [helper]);
  const set = "select horsegpt.group_more_set($1, true, false, '{}')";
  await flag("social_memberships", true);
  await enter(owner); await mustFail(set, [g], /HG_NO_PLAN/);
  await plan(owner); await plan(helper);
  await enter(helper); await mustFail(set, [g], /HG_NOT_YOURS/);
  await run(owner, set, [g]);
  const id = await write(owner, { audience: "group", ref: g });
  await pays(fan, owner);
  same([await join(fan, g), await sees(fan, id), await sees(helper, id), await sees(inside, id)], ["active", true, true, false], "who is in");
  await enter(free); await mustFail("select horsegpt.group_join($1)", [g], /HG_MEMBERS_FIRST/);
  await enter(inside); same(await val("select horsegpt.in_group($1)", [g]), false, "a member from before the price is out of the chat too");
  await asOwner(); await db.query("update horsegpt.learn_memberships set status = 'canceled' where member_id = $1", [fan]);
  same(await sees(fan, id), false, "lapsed");
});

await check("a post without a name says who wrote it only to the group's admins and staff, and its writer can't give themselves away in the comments", async () => {
  const [owner, writer, reader, staff] = [await member(), await member(), await member(), await admin()];
  const g = await group(owner); await join(writer, g); await join(reader, g);
  await enter(writer); await mustFail("select horsegpt.post_write_more($1)", [{ id: randomUUID(), body: "x", audience: "group", ref: g, extras: { anonymous: true } }], /HG_NO_NAMELESS/);
  await run(owner, "select horsegpt.group_more_set($1, false, true, array['Feed'])", [g]);
  const id = await more(writer, { anonymous: true, topic: "Feed" }, { audience: "group", ref: g });
  const seen = await card(reader, id);
  same([seen.author, seen.author_name, seen.nameless, JSON.stringify(seen).includes(writer)], [null, "A group member", true, false], "to a reader");
  same([(await card(owner, id)).author, (await card(staff, id)).author, (await card(writer, id)).mine], [writer, writer, true], "to admins and the writer");
  same(await run(reader, "select horsegpt.post_author($1)", [id]), null, "asked directly");
  await asOwner(); same((await db.query("select count(*)::int n from horsegpt.notifications where ref_id = $1 and actor = $2", [id, writer])).rows[0].n, 0, "alerts");
  await enter(writer); await mustFail("select horsegpt.comment_write($1, 'me')", [id], /HG_CLOSED/);
  same(await ids(reader, "topicof", { ref: g, key: "Feed" }), [id], "its topic");
  await more(writer, {}, { id, audience: "group", ref: g, body: "Changed" });
  same((await card(reader, id)).author, null, "an edit never puts the name back");
});

await check("a live: reminders go out when it starts, guests are asked, an adult and a child are never put on one together, and it ends by itself", async () => {
  const [host, fan, guest, teen] = [await member(), await member(), await member(), await member({ is_18_plus: false, birth_date: birthDate(15) })];
  await befriend(host, guest); await befriend(host, teen);
  const id = await more(host, { live: { kind: "sound", questions: true, starts_at: new Date(Date.now() + 3600e3).toISOString() } });
  await part(fan, id, "remind");
  same((await card(fan, id)).more.live.reminded, true, "asked for a reminder");
  await part(host, id, "ask_speaker", guest);
  await enter(host); await mustFail("select horsegpt.post_part($1, 'ask_speaker', $2)", [id, teen], /HG_GUEST_AGE/);
  const stream = "select horsegpt.live_stream_set($1, $2, 'a', 'https://example.com/a')"; await flag("social_live_phone", true);
  await asOwner(); await mustFail(stream, [guest, id], /HG_NOT_YOURS/);
  await part(guest, id, "yes"); await asOwner(); await db.query(stream, [guest, id]);
  await enter(fan); await mustFail("select horsegpt.live_do($1, 'start')", [id], /HG_NOT_YOURS/);
  await run(host, "select horsegpt.live_do($1, 'start')", [id]);
  await asOwner(); same((await db.query("select user_id from horsegpt.notifications where kind = 'live_now' and ref_id = $1", [id])).rows, [{ user_id: fan }], "told");
  const live = (await card(fan, id)).more.live;
  same([live.state, live.talking.length, live.talking.filter((t) => t.watch).length], ["live", 2, 1], "on air");
  await enter(fan); await mustFail("select horsegpt.post_part($1, 'out', $2)", [id, guest], /HG_NOT_YOURS/);
  await part(host, id, "out", guest);
  same((await card(fan, id)).more.live.talking.length, 1, "only the host takes a guest off");
  same([await ids(fan, "lives", { key: "live" }), await ids(fan, "lives", { key: "soon" })], [[id], []], "lists");
  await asOwner(); await db.query("update horsegpt.post_lives set started_at = now() - interval '13 hours'");
  same((await card(fan, id)).more.live.state, "ended", "nobody ended it");
  await setting("live_min_followers", 5);
  await enter(host); await mustFail("select horsegpt.post_write_more($1)", [{ id: randomUUID(), body: "x", audience: "everyone", extras: { live: {} } }], /HG_LIVE_FOLLOWERS/);
});

await check("files on a post without a name sit with the group, and nothing about the post points at its writer", async () => {
  const [boss, writer, reader, out] = [await member(), await member(), await member(), await member()];
  const g = await group(boss, "allow_anonymous = true"); await flag("social_anonymous", true);
  await join(writer, g); await join(reader, g);
  const id = randomUUID(), at = (who, n) => `${who}/${id}/${n}`, home = `group/${g}`, put = (bucket, name) => db.query("insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]);
  await enter(out); await mustFail("insert into storage.objects (bucket_id, name) values ('post-media', $1)", [at(home, "1.jpg")], /row-level security/);
  await enter(writer); await put("post-media", at(home, "1.jpg")); await put("post-files", at(home, "call.m4a"));
  const post = (who) => ({ id, body: "x", audience: "group", ref: g, media: [at(who, "1.jpg")], extras: { anonymous: true, file: { path: at(who, "call.m4a"), kind: "sound" } } });
  await mustFail("select horsegpt.post_write_more($1)", [post(writer)], /HG_NOT_YOURS/);
  await run(writer, "select horsegpt.post_write_more($1)", [post(home)]);
  same([(await card(reader, id)).media, JSON.stringify(await card(reader, id)).includes(writer)], [[at(home, "1.jpg")], false], "to a reader");
  await enter(reader); same(Number(await val("select count(*) from storage.objects where name like $1", [`${home}/%`])), 2, "the files open");
  await enter(out); same(Number(await val("select count(*) from storage.objects where name like $1", [`${home}/%`])), 0, "outside");
  await enter(reader); same(JSON.stringify((await db.query("select * from horsegpt.notifications where ref_id = $1", [id])).rows).includes(writer), false, "the notice");
});

await check("words written for paying members stay with them after the post opens to everybody, and what a post carries waits for a group's admin too", async () => {
  const [star, fan, other, boss] = [await member(), await member(), await member(), await member()];
  await flag("social_memberships", true); await plan(star); await pays(fan, star); await follow(other, star);
  await enter(other); await db.query("update horsegpt.follows set alerts = true where target_id = $1", [star]);
  const id = await more(star, { members_only: true }, { body: "the paid lesson" });
  await enter(other); same((await db.query("select title, body from horsegpt.notifications where ref_id = $1", [id])).rows.map((r) => r.body), [null], "the notice says no more than that there is one");
  await more(star, {}, { id, body: "open to all" });
  const older = async (who) => { await enter(who); return (await db.query("select body from horsegpt.post_edits where post_id = $1", [id])).rows.map((r) => r.body); };
  same([await older(fan), await older(other), await older(star)], [["the paid lesson"], [], ["the paid lesson"]], "older words");
  const g = await group(boss, "approve_posts = true, block_links = true"); await join(star, g); await join(fan, g);
  const two = await more(star, {}, { audience: "group", ref: g }); await run(boss, "select horsegpt.post_do($1, 'approve')", [two]);
  same(await sees(fan, two), true, "let in");
  await enter(star); await mustFail("select horsegpt.post_write_more($1)", [{ id: two, body: "Sample words", audience: "group", ref: g, extras: { captions: ["www.example.test"] } }], /HG_NO_LINKS/);
  await more(star, { more_media: [`${star}/p/9.jpg`] }, { id: two, audience: "group", ref: g });
  same(await sees(fan, two), false, "waits again");
});

await check("a page's live and its notices go out under the page's name", async () => {
  const [owner, fan, guest] = [await member(), await member(), await member()];
  const farm = await page(owner, "farm", "members"); await befriend(owner, guest);
  const id = await more(owner, { live: { kind: "video", link: "https://example.test/v", starts_at: new Date(Date.now() + 3600e3).toISOString() } }, { page: farm });
  await part(fan, id, "remind"); await part(owner, id, "ask_speaker", guest);
  await run(owner, "select horsegpt.live_do($1, 'start')", [id]);
  const seen = await card(fan, id);
  same([seen.more.live.talking.map((t) => t.name), JSON.stringify(seen).includes(owner)], [["Test Page"], false], "the card");
  for (const who of [fan, guest]) { await enter(who); const n = (await db.query("select title, actor from horsegpt.notifications where ref_id = $1", [id])).rows; same([n.length, n[0].actor, n[0].title.startsWith("Test Page")], [1, null, true], "the notice"); }
});

await check("another member's sound or video is used only when everybody may see it and they allow it", async () => {
  const [a, b] = [await member(), await member()];
  const open = await more(a, { sound_path: `${a}/p/call.m4a` }), shut = await more(a, { no_remix: true }), few = await write(a, { audience: "followers" });
  const used = await more(b, { sound_of: open, beside: open, beside_how: "side" }, { media: [`${b}/p/run.mp4`] });
  same([await ids(b, "sound", { ref: open }), await ids(b, "beside", { ref: open }), (await card(b, used)).more.sound_path], [[used, open], [used], `${a}/p/call.m4a`], "used");
  await enter(b);
  for (const x of [{ sound_of: shut }, { beside: few }, { beside: randomUUID() }]) await mustFail("select horsegpt.post_write_more($1)", [{ id: randomUUID(), body: "x", audience: "everyone", extras: x }], /HG_NO_REMIX/);
  await mustFail("select horsegpt.post_write_more($1)", [{ id: randomUUID(), body: "x", audience: "everyone", extras: { file: { path: `${a}/p/x.pdf`, kind: "document" } } }], /HG_NOT_YOURS/);
  await setting("post_photos_max", 12); await enter(b);
  await mustFail("select horsegpt.post_write_more($1)", [{ id: randomUUID(), body: "x", audience: "everyone", media: [`${b}/1.jpg`], extras: { more_media: Array.from({ length: 12 }, (_, i) => `${b}/${i}.jpg`) } }], /HG_TOO_MANY_FILES/);
});

await check("a shared folder is its people's only, a series is everybody's, and a post in either keeps its own rule", async () => {
  const [me, pal, other] = [await member(), await member(), await member()];
  await befriend(me, pal);
  const [open, mine] = [await write(me), await write(me, { audience: "only_me" })];
  const folder = await run(me, "select horsegpt.set_save('folder', 'Trailers')"), series = await run(me, "select horsegpt.set_save('series', 'Colt diary')");
  for (const s of [folder, series]) for (const p of [open, mine]) await run(me, "select horsegpt.set_put($1, $2, true)", [s, p]);
  await enter(pal); await mustFail("select horsegpt.set_put($1, $2, true)", [folder, open], /HG_NOT_YOURS/);
  await run(me, "select horsegpt.set_person($1, $2, true)", [folder, pal]);
  same([await ids(pal, "set", { ref: folder }), await ids(other, "set", { ref: folder }), await ids(other, "set", { ref: series }), (await ids(me, "set", { ref: series })).length], [[open], [], [open], 2], "who sees what");
  await enter(other); await mustFail("select horsegpt.set_put($1, $2, true)", [series, open], /HG_NOT_YOURS/);
  await run(pal, "select horsegpt.set_person($1, $2, false)", [folder, pal]);
  same(await ids(pal, "set", { ref: folder }), [], "left it");
});

await check("a friend request follows one way, a yes makes friends, a no says nothing", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const friends = async (x, y) => { await asOwner(); return val("select horsegpt.are_friends($1, $2)", [x, y]); };
  const ask = (x, y, what) => run(x, "select horsegpt.friend_ask($1, $2)", [y, what]);
  await ask(a, b, "ask"); await ask(a, c, "ask");
  same((await (async () => { await enter(b); return db.query("select user_id, by_me from horsegpt.my_friend_asks()"); })()).rows, [{ user_id: a, by_me: false }], "waiting");
  await ask(b, a, "yes"); await ask(c, a, "no");
  same([await friends(a, b), await friends(a, c)], [true, false], "after");
  await asOwner(); same((await db.query("select kind from horsegpt.notifications where user_id = $1 and kind like 'friend%'", [a])).rows, [{ kind: "friend_yes" }], "only the yes is told");
});

await check("a note shows once enough members on both sides find it helpful", async () => {
  const [poster, fan, one, two, three] = [await member(), await member(), await member(), await member(), await member()];
  await follow(fan, poster); await setting("note_votes_min", 2);
  const id = await write(poster);
  await run(one, "select horsegpt.note_write($1, 'This was the 2024 show', 'https://example.com/show')", [id]);
  await enter(one); const note = (await db.query("select id from horsegpt.note_cards($1)", [id])).rows[0].id;
  await run(two, "select horsegpt.note_do($1, 'helpful')", [note]); await run(three, "select horsegpt.note_do($1, 'helpful')", [note]);
  same((await card(poster, id)).more.note, undefined, "one side only");
  await run(fan, "select horsegpt.note_do($1, 'helpful')", [note]);
  same((await card(poster, id)).more.note, { body: "This was the 2024 show", source: "https://example.com/show" }, "both sides");
  await enter(poster); await mustFail("select horsegpt.note_do($1, 'hide')", [note], /HG_NOT_YOURS/);
  await asOwner(); const staff = await admin(), heard = async () => { await asOwner(); return (await db.query("select user_id, actor, link from horsegpt.notifications where kind = 'note_reported' and ref_id = $1 and user_id = any($2)", [note, [staff, one, poster]])).rows; };
  await run(poster, "select horsegpt.note_do($1, 'report')", [note]); await run(fan, "select horsegpt.note_do($1, 'report')", [note]);
  same(await heard(), [{ user_id: staff, actor: null, link: `/feed/${id}` }], "staff hear once, without who said it, and its writer isn't told");
  await run(staff, "select horsegpt.note_do($1, 'hide')", [note]); same((await card(poster, id)).more.note, undefined, "hidden by staff");
});

await check("boosts run out, links are checked, a young member's check-in stays off the map, and time is my own", async () => {
  const [me, a, teen] = [await member(), await member(), await member({ is_18_plus: false, birth_date: birthDate(15) })];
  await setting("boosts_per_week", 1);
  const [x, y] = [await write(a), await write(a)];
  same(await run(me, "select horsegpt.post_boost($1)", [x]), 0, "one left none");
  await enter(me); await mustFail("select horsegpt.post_boost($1)", [y], /HG_BOOSTS_USED/);
  await mustFail("select horsegpt.links_save(null, $1::jsonb)", [JSON.stringify([{ label: "Bad", url: "javascript:alert(1)" }])], /HG_BAD_LINK/);
  await run(me, "select horsegpt.links_save(null, $1::jsonb)", [JSON.stringify([{ label: "Entry form", url: "https://example.com/e", kind: "enter" }])]);
  await enter(a); same((await db.query("select kind, label from horsegpt.link_list($1)", [me])).rows, [{ kind: "enter", label: "Entry form" }], "links");
  await more(me, { lat: 35.1, lng: -101.1 }, { place: "Sample Arena" }); await more(teen, { lat: 35.2, lng: -101.2 }, { place: "School barn" });
  const spots = async (uid) => { await enter(uid); return (await db.query("select name from horsegpt.map_spots(35, -102, 36, -101) where kind = 'post' order by 1")).rows.map((r) => r.name); };
  same([await spots(a), await spots(teen)], [["Sample Arena"], ["Sample Arena", "School barn"]], "the map");
  await run(me, "select horsegpt.day_add(90)");
  same([await run(me, "select seconds from horsegpt.my_time()"), await run(a, "select count(*)::int from horsegpt.social_days")], [90, 0], "time");
});

await check("somebody named on a post is asked first, and it shows on their page once they say yes", async () => {
  const [me, pal] = [await member(), await member()];
  await befriend(me, pal);
  const id = await more(me, { with: [pal] });
  same([await ids(me, "author", { ref: pal }), (await card(pal, id)).more.asked_me], [[], true], "asked");
  await part(pal, id, "yes");
  same([await ids(me, "author", { ref: pal }), (await card(me, id)).more.with.length], [[id], 1], "said yes");
});
await finish();

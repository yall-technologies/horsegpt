// The social feed's lists, choices and comments (20261225130200, 130300): each list holds what it says, and a member's own choices work without telling anybody.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_feed.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/profiles_social-helpers.mjs";
import { befriend, card, enter, feed, follow, ids, same, setting, val, write } from "./harness/social-helpers.mjs";

const say = async (uid, post, body, parent = null) => { await enter(uid); return val("select horsegpt.comment_write($1, $2, $3)", [post, body, parent]); };
const comments = async (uid, post, sort = "oldest") => { await enter(uid); return (await db.query("select horsegpt.comment_cards($1, $2) as c", [post, sort])).rows.map((r) => r.c); };
const act = async (uid, id, what) => { await enter(uid); await db.query("select horsegpt.comment_do($1, $2)", [id, what]); };
const choose = async (uid, ...a) => { await enter(uid); await db.query("select horsegpt.feed_choice_set($1, $2, $3, $4)", a); };

await check("each tab holds its own posts, newest first", async () => {
  const [me, friend, star, stranger] = [await member(), await member(), await member(), await member()];
  await befriend(me, friend); await follow(me, star);
  await choose(me, "favorite", "member", star, true);
  await enter(friend); same(Number(await val("select count(*) from horsegpt.feed_choices")), 0, "a favorite is nobody else's business");
  const [f, s, x] = [await write(friend, { body: "from a friend" }), await write(star, { body: "a #barrels run", media: [`${star}/p/run.mp4`] }), await write(stranger, { body: "hauling to the futurity", place: "Sample Arena" })];
  same(await ids(me, "following"), [s, f], "following");
  same(await ids(me, "friends"), [f], "friends");
  same(await ids(me, "favorites"), [s], "favorites");
  same((await ids(me, "everyone")).slice(0, 3), [x, s, f], "everyone");
  same(await ids(me, "topic", { key: "barrels,reining" }), [s], "topic");
  same([await ids(me, "search", { key: "futurity" }), await ids(me, "search", { key: "sample arena" }), await ids(me, "search", { key: "nothinghere" })], [[x], [x], []], "search");
  same(await ids(me, "videos"), [s], "videos");
  await enter(me);
  await db.query("select horsegpt.post_keep($1, 'Ideas')", [x]);
  same([await ids(me, "saved"), await ids(me, "saved", { key: "Ideas" }), await ids(me, "saved", { key: "Other" }), await ids(star, "saved")], [[x], [x], [], []], "saved");
  await choose(stranger, "follow_topic", "topic", "#Barrels", true);
  const mine = await feed(stranger, "following");
  same(mine.map((c) => [c.id, c.reason]), [[x, null], [s, "You follow #barrels"]], "a followed tag");
});

await check("For you puts friends and liked tags first, then pages through without repeats, and its weights are Admin's", async () => {
  const [me, friend, other, third] = [await member(), await member(), await member(), await member()];
  await befriend(me, friend);
  const [f, t, plain] = [await write(friend, { body: "friend" }), await write(other, { body: "#reiningx slide" }), await write(third, { body: "plain" })];
  await setting("feed_weight_new", 0);
  await choose(me, "more_topic", "topic", "reiningx", true);
  const all = await ids(me, "foryou");
  same(all.filter((x) => [f, t, plain].includes(x)), [f, t, plain], "order");
  same([...await ids(me, "foryou", { limit: 2 }), ...await ids(me, "foryou", { skip: 2, limit: 2 })], all.slice(0, 4), "pages");
  await setting("feed_weight_friend", 0); await setting("feed_weight_follow", 0);
  same((await ids(me, "foryou")).filter((x) => [f, t, plain].includes(x))[0], t, "weights changed");
  await choose(me, "less_topic", "topic", "reiningx", true);
  await enter(me);
  same((await db.query("select choice from horsegpt.my_feed_choices()")).rows, [{ choice: "less_topic" }], "less replaces more");
});

await check("snooze, hide and not interested leave the lists but not the post itself, and end when told", async () => {
  const [me, a, b] = [await member(), await member(), await member()];
  await befriend(me, a); await follow(me, b);
  const [one, two] = [await write(a), await write(b)];
  await choose(me, "not_for_me", "post", two, true);
  same([await ids(me, "following"), Boolean(await card(me, two))], [[one], true], "not interested");
  await choose(me, "snooze", "member", a, true);
  same(await ids(me, "following"), [], "snoozed");
  await asOwner(); await db.query("update horsegpt.feed_choices set until = now() - interval '1 minute' where choice = 'snooze' and user_id = $1", [me]);
  same(await ids(me, "following"), [one], "snooze over");
  await choose(me, "hide", "member", a, true);
  await enter(me);
  same([await ids(me, "friends"), (await db.query("select user_id from horsegpt.my_people() where user_id = $1", [a])).rows.length], [[], 0], "hidden from my circle");
  await enter(a);
  same(Number(await val("select count(*) from horsegpt.feed_choices")), 0, "they can't tell");
  await enter(me);
  await mustFail("select horsegpt.feed_choice_set('hide', 'topic', 'x1', true)", [], /HG_BAD_KIND/);
  await mustFail("select horsegpt.feed_choice_set('snooze', 'member', $1, true)", [me], /HG_BAD_KIND/);
});

await check("replies sit under their comment, a pinned one leads, and likes sort", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const post = await write(a);
  const [one, two] = [await say(b, post, "first"), await say(c, post, "second")];
  const reply = await say(a, post, "thanks", one);
  const deep = await say(c, post, "me too", reply);
  same((await comments(b, post)).map((x) => [x.id, x.parent_id]), [[one, null], [reply, one], [deep, one], [two, null]], "order");
  await act(b, two, "like");
  same((await comments(b, post, "top"))[0].id, two, "top");
  await act(a, one, "pin");
  same([(await comments(b, post, "top"))[0].id, (await comments(b, post, "newest"))[0].pinned], [one, true], "pinned");
  await enter(b);
  await mustFail("select horsegpt.comment_do($1, 'pin')", [two], /HG_NOT_YOURS/);
  await db.query("select horsegpt.comment_edit($1, 'first, edited')", [one]);
  same((await comments(c, post)).filter((x) => x.edited).map((x) => x.body), ["first, edited"], "edited");
  await enter(b);
  await mustFail("select horsegpt.comment_edit($1, 'x')", [two], /HG_NOT_YOURS/);
  await setting("comment_edit_minutes", 5);
  await db.query("update horsegpt.post_comments set created_at = now() - interval '10 minutes' where id = $1", [one]);
  await enter(b);
  await mustFail("select horsegpt.comment_edit($1, 'late')", [one], /HG_NOT_YOURS/);
  const elsewhere = await write(a);
  await enter(b);
  await mustFail("select horsegpt.comment_write($1, 'x', $2)", [elsewhere, one], /HG_NOT_FOUND/);
});

await check("a tucked comment and a restricted person's show only to them and the poster, in the table too", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const post = await write(a);
  const [bad, ok] = [await say(b, post, "rude"), await say(c, post, "nice")];
  const table = async (uid) => { await enter(uid); return (await db.query("select id from horsegpt.post_comments where post_id = $1 order by created_at", [post])).rows.map((r) => r.id); };
  await act(a, bad, "tuck");
  same([(await comments(c, post)).map((x) => x.id), await table(c), (await card(c, post)).comments], [[ok], [ok], 1], "others");
  same([(await comments(b, post)).length, (await comments(a, post)).length], [2, 2], "the two of them");
  await act(a, bad, "untuck");
  same((await comments(c, post)).length, 2, "back");
  await choose(a, "restrict", "member", b, true);
  await asOwner(); const before = Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = 'new_comment'", [a]));
  await say(b, post, "again");
  same([(await comments(c, post)).length, (await table(c)).length, (await comments(b, post)).length], [1, 1, 3], "restricted");
  await asOwner();
  same(Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = 'new_comment'", [a])), before, "no alert");
});

await check("the poster picks who can comment, also when the table is written directly", async () => {
  const [a, fan, other] = [await member(), await member(), await member()];
  await follow(fan, a);
  const [fans, none, story] = [await write(a, { who_comments: "followers" }), await write(a, { who_comments: "nobody" }), await write(a, { kind: "story" })];
  await say(fan, fans, "hi");
  await enter(other);
  for (const id of [fans, none, story]) {
    await mustFail("select horsegpt.comment_write($1, 'x')", [id], /HG_CLOSED/);
    await mustFail("insert into horsegpt.post_comments (post_id, body) values ($1, 'x')", [id], /row-level security/);
  }
  same([(await card(other, fans)).can_comment, (await card(fan, fans)).can_comment, (await card(a, none)).can_comment], [false, true, true], "the card says so");
});

await check("several reactions make one unread line, and watch history is mine to clear", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const post = await write(a, { media: [`${a}/p/run.mp4`] });
  for (const u of [b, c]) { await enter(u); await db.query("insert into horsegpt.post_reactions (post_id, kind) values ($1, 'like')", [post]); }
  await asOwner();
  same(Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = 'new_reaction'", [a])), 1, "one line");
  await enter(b);
  await db.query("select horsegpt.posts_seen(array[$1]::uuid[], 12, true, true)", [post]);
  const history = async () => (await db.query("select horsegpt.my_watch_history() as c")).rows.map((r) => r.c.id);
  same(await history(), [post], "watched");
  await enter(a);
  const n = await val("select horsegpt.social_numbers()");
  same([n.reached, n.reactions, n.watched_seconds, n.top[0].id, JSON.stringify(n).includes(b)], [1, 2, 12, post, false], "my numbers name nobody");
  await enter(b);
  await db.query("select horsegpt.watch_history_clear()");
  same(await history(), [], "cleared");
});

await check("a hashtag trends once enough different people used it, and private posts never count", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await write(a, { body: "#samplecup" }); await write(a, { body: "#samplecup again" }); await write(b, { body: "#samplecup", audience: "friends" });
  const trending = async () => { await enter(c); return (await db.query("select topic, people from horsegpt.topics_trending() where topic = 'samplecup'")).rows; };
  same(await trending(), [], "one person isn't a trend");
  await write(b, { body: "#SampleCup" });
  same(await trending(), [{ topic: "samplecup", people: 2 }], "two are");
  await asOwner(); await as("anon");
  await mustFail("select * from horsegpt.topics_trending()", [], /permission denied/);
});

await check("a horse's or show's page lists the posts that tag it, only to people who may see them", async () => {
  const [me, reader, stranger] = [await member(), await member(), await member()];
  await befriend(me, reader); await enter(me);
  const horse = await val("insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Tagged') returning id", [me]);
  const [open, close, plain] = [await write(me, { body: "for all" }), await write(me, { body: "for friends", audience: "friends" }), await write(me, { body: "no tag" })];
  await enter(me);
  for (const id of [open, close]) await db.query("insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'animal', $2)", [id, horse]);
  await db.query("insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'member', $2)", [plain, me]);
  same([await ids(reader, "about", { ref: horse }), await ids(stranger, "about", { ref: horse }), await ids(reader, "about", { ref: me })], [[close, open], [open], []], "about");
  await asOwner();
  const show = await val("select gen_random_uuid()");
  await db.query("update horsegpt.posts set share_kind = 'event', share_ref = $2, share_snapshot = '{}' where id = $1", [plain, show]);
  await follow(stranger, show, "event");
  same([await ids(stranger, "about", { ref: show }), await ids(stranger, "following")], [[plain], [plain]], "a show's card");
  await enter(me); await db.query("select horsegpt.post_do($1, 'archive')", [open]);
  same(await ids(stranger, "about", { ref: horse }), [], "put away");
});

await finish();

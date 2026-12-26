// The social feed's posts (20261225130000 to 130300): who sees what, on every list, and what each member can do. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_posts.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, member, page } from "./harness/profiles_social-helpers.mjs";
import { befriend, card, doTo, enter, feed, follow, ids, same, sees, setting, val, write } from "./harness/social-helpers.mjs";

const direct = async (uid, id) => { await enter(uid); return Number(await val("select count(*) from horsegpt.posts where id = $1", [id])); };

await check("friends, a list and only me each show a post to exactly those people, on every way to reach it", async () => {
  const [a, friend, fan, listed, other] = [await member(), await member(), await member(), await member(), await member()];
  await befriend(a, friend); await follow(fan, a); await befriend(a, listed);
  await enter(a);
  const list = await val("select horsegpt.social_list_save('Show friends')");
  await db.query("select horsegpt.social_list_put($1, $2, true)", [list, listed]);
  const forFriends = await write(a, { audience: "friends" });
  const forList = await write(a, { audience: "list", ref: list });
  const mine = await write(a, { audience: "only_me" });
  const fans = await write(a, { audience: "followers" });
  for (const [who, want] of [[friend, [1, 0, 0, 1]], [listed, [1, 1, 0, 1]], [fan, [0, 0, 0, 1]], [other, [0, 0, 0, 0]], [a, [1, 1, 1, 1]]]) {
    same([await sees(who, forFriends), await sees(who, forList), await sees(who, mine), await sees(who, fans)].map(Number), want, "seen");
    same(await val("select array[horsegpt.can_see_post($1), horsegpt.can_see_post($2), horsegpt.can_see_post($3)]::int[]", [forFriends, forList, mine]), want.slice(0, 3), "can see");
  }
  same([await direct(friend, forFriends), await direct(other, forFriends)], [0, 0], "the table itself stays closed");
  await enter(listed);
  await db.query("select horsegpt.social_lists_leave($1)", [a]);
  same(await sees(listed, forList), false, "left the list");
  await enter(friend);
  same(Number(await val("select count(*) from horsegpt.social_lists")) + Number(await val("select count(*) from horsegpt.social_list_people")), 0, "nobody reads another's lists");
});

await check("a draft, a post for later, an archived and a deleted post show to nobody else, and come back whole", async () => {
  const [a, b] = [await member(), await member()];
  await follow(b, a);
  const soon = new Date(Date.now() + 3600e3).toISOString();
  const draft = await write(a, { state: "draft", poll: ["Yes", "No"], poll_days: 2 });
  const later = await write(a, { state: "scheduled", publish_at: soon });
  const live = await write(a, { audience: "followers" });
  same([await sees(b, draft), await sees(b, later), await sees(b, live)], [false, false, true], "before");
  same([await ids(a, "drafts"), await ids(a, "scheduled"), await ids(b, "drafts")], [[draft], [later], []], "my shelves");
  same(await doTo(a, live, "archive"), "archived", "archive");
  same([await sees(b, live), await direct(b, live), await ids(a, "archive")], [false, 0, [live]], "archived");
  await doTo(a, live, "restore");
  same([await sees(b, live), await direct(b, live), (await card(a, live)).audience], [true, 1, "followers"], "restored");
  await doTo(a, live, "delete");
  same([await sees(b, live), await ids(a, "deleted"), await ids(a, "author", { ref: a })], [false, [live], []], "deleted");
  await enter(b);
  await mustFail("select horsegpt.post_do($1, 'restore')", [live], /HG_NOT_YOURS/);
  await write(a, { id: draft, state: "live", poll: ["Yes", "No"], poll_days: 2 });
  const c = await card(b, draft);
  same([c.poll.closed, c.poll.total, Math.round((Date.parse(c.poll.ends_at) - Date.now()) / 864e5)], [false, 0, 2], "draft poll opens when it goes up");
});

await check("a post for later goes up when its time comes, whoever opens a feed, and old deleted posts go", async () => {
  const [a, b] = [await member(), await member()];
  await follow(b, a);
  await enter(b);
  await db.query("update horsegpt.follows set alerts = true where target_id = $1", [a]);
  const id = await write(a, { state: "scheduled", publish_at: new Date(Date.now() + 3600e3).toISOString(), poll: ["A", "B"], poll_days: 3 });
  const gone = await write(a);
  await doTo(a, gone, "delete");
  await enter(b);
  await db.query("select horsegpt.posts_publish_due()");
  same(await sees(b, id), false, "not yet");
  await asOwner();
  await db.query("update horsegpt.posts set publish_at = now() - interval '1 minute' where id = $1", [id]);
  await db.query("update horsegpt.posts set state_at = now() - interval '40 days' where id = $1", [gone]);
  await enter(b);
  await db.query("select horsegpt.posts_publish_due()");
  same([await sees(b, id), await direct(b, id), (await card(b, id)).poll.closed, await ids(a, "deleted")], [true, 1, false, []], "up now");
  same(Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = 'new_post'", [a])), 0, "the writer isn't told");
  await asOwner();
  same(Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = 'new_post' and ref_id = $2", [b, id])), 1, "the bell");
  await enter(a);
  await mustFail("select horsegpt.post_write($1)", [{ body: "x", state: "scheduled", publish_at: new Date(Date.now() - 1000).toISOString() }], /HG_BAD_TIME/);
});

await check("a story shows for its hours, then only to its owner, unless it is in a highlight; only the owner sees who looked", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  await follow(b, a);
  const id = await write(a, { kind: "story", audience: "followers" });
  same([await sees(b, id), await sees(c, id), await direct(b, id)], [true, false, 0], "live");
  same([await ids(b, "following"), await ids(b, "everyone")], [[], []], "stories stay out of the feed");
  await enter(b);
  same((await db.query("select stories, unseen from horsegpt.story_tray() where owner = $1", [a])).rows, [{ stories: 1, unseen: 1 }], "the row");
  await db.query("select horsegpt.posts_seen(array[$1]::uuid[])", [id]);
  same((await db.query("select unseen from horsegpt.story_tray() where owner = $1", [a])).rows, [{ unseen: 0 }], "seen");
  same((await db.query("select user_id from horsegpt.story_viewers($1)", [id])).rows, [], "a viewer can't read the list");
  await enter(a);
  same((await db.query("select user_id from horsegpt.story_viewers($1)", [id])).rows, [{ user_id: b }], "the owner can");
  await enter(b);
  await mustFail("select horsegpt.story_highlight_set($1, 'Mine')", [id], /HG_NOT_YOURS/);
  await asOwner();
  await db.query("update horsegpt.posts set expires_at = now() - interval '1 hour' where id = $1", [id]);
  same([await sees(b, id), await ids(a, "mystories")], [false, [id]], "over");
  await db.query("select horsegpt.story_highlight_set($1, 'Fall shows')", [id]);
  same([await sees(b, id), await sees(c, id)], [true, false], "kept in a highlight");
});

await check("a page's post never says who wrote it, and only its owner and team admins can write one", async () => {
  const [owner, boss, staff, b] = [await member(), await member(), await member(), await member()];
  const farm = await page(owner, "farm", "members");
  await asOwner();
  await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active'), ($1, $3, 'staff', 'active')", [farm, boss, staff]);
  const id = await write(boss, { page: farm });
  const c = await card(b, id);
  same([c.author, c.author_name, c.page.id, JSON.stringify(c).includes(boss), await val("select horsegpt.post_author($1)", [id])], [farm, "Test Page", farm, false, null], "to a member");
  same([await direct(b, id), await ids(b, "author", { ref: boss }), await ids(b, "page", { ref: farm })], [0, [], [id]], "only on the page");
  await enter(staff);
  await mustFail("select horsegpt.post_write($1)", [{ body: "x", page: farm }], /HG_NOT_YOURS/);
  same(await ids(b, "following"), [], "not following");
  await follow(b, farm, "profile");
  same(await ids(b, "following"), [id], "following the page");
  await enter(owner);
  await db.query("insert into horsegpt.blocks (blocked) values ($1)", [b]);
  same(await sees(b, id), false, "blocked by the owner");
});

await check("nobody writes over, votes on or shares a post they can't see, and files stay in the writer's own folder", async () => {
  const [a, b] = [await member(), await member()];
  const id = await write(a, { audience: "only_me", poll: ["Yes", "No"] });
  await enter(b);
  await mustFail("select horsegpt.post_write($1)", [{ id, body: "mine now" }], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.poll_vote($1, 1)", [id], /HG_CLOSED/);
  await mustFail("select horsegpt.post_keep($1, 'Saved')", [id], /HG_NOT_FOUND/);
  await mustFail("select horsegpt.post_write($1)", [{ body: "look", quote: id }], /HG_NOT_FOUND/);
  await mustFail("select horsegpt.post_write($1)", [{ body: "x", media: [`${a}/p/1.jpg`] }], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.post_write($1)", [{ body: "x", media: [`${b}/../${a}/1.jpg`] }], /HG_NOT_YOURS/);
  await mustFail("insert into horsegpt.posts (body, circle) values ('x', 'everyone')", [], /permission denied/);
  await mustFail("insert into horsegpt.post_views (post_id, user_id) values ($1, $2)", [id, b], /permission denied/);
  await db.query("select horsegpt.posts_seen(array[$1]::uuid[])", [id]);
  same((await card(a, id)).views, 0, "a hidden post can't be marked seen");
  await asOwner(); await as("anon");
  await mustFail("select horsegpt.social_feed('everyone')", [], /permission denied/);
});

await check("a poll takes one vote each, shows totals after a vote, and stops at its end", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const id = await write(a, { poll: ["Barrels", "Poles", " "] });
  same([(await card(b, id)).poll.options, (await card(b, id)).poll.counts], [["Barrels", "Poles"], null], "before voting");
  await db.query("select horsegpt.poll_vote($1, 2)", [id]);
  await db.query("select horsegpt.poll_vote($1, 1)", [id]);
  same([(await card(b, id)).poll.counts, (await card(b, id)).poll.mine, (await card(a, id)).poll.total], [[1, 0], 1, 1], "changed my mind");
  await enter(c);
  same(Number(await val("select count(*) from horsegpt.post_votes")), 0, "who voted is private");
  await mustFail("select horsegpt.poll_vote($1, 3)", [id], /HG_CLOSED/);
  await asOwner(); await db.query("update horsegpt.posts set poll_ends_at = now() - interval '1 minute' where id = $1", [id]);
  await enter(c);
  await mustFail("select horsegpt.poll_vote($1, 1)", [id], /HG_CLOSED/);
  await mustFail("select horsegpt.post_write($1)", [{ body: "x", poll: ["a", "b", "c", "d", "e"] }], /HG_BAD_POLL/);
});

await check("an edit keeps the old words, follows the post's audience, and hashtags follow the new ones", async () => {
  const [a, b] = [await member(), await member()];
  const id = await write(a, { body: "Good run #Barrels #1 #barrels", audience: "followers" });
  same((await card(a, id)).topics, ["barrels"], "tags");
  await write(a, { id, body: "Great run #poles", audience: "followers" });
  const c = await card(a, id);
  same([c.body, c.topics, Boolean(c.edited_at), c.audience], ["Great run #poles", ["poles"], true, "followers"], "edited");
  same(await val("select body from horsegpt.post_edits where post_id = $1", [id]), "Good run #Barrels #1 #barrels", "kept");
  await enter(b);
  same(Number(await val("select count(*) from horsegpt.post_edits")), 0, "not to a stranger");
});

await check("sharing a post shows it inside, and stops when the first one closes", async () => {
  const [a, b, c] = [await member(), await member(), await member()];
  const first = await write(a, { body: "Clinic on Saturday" });
  const second = await write(b, { body: "Going!", quote: first });
  same([(await card(c, second)).quote.body, (await card(c, first)).reposts], ["Clinic on Saturday", 1], "inside");
  await doTo(a, first, "archive");
  same((await card(c, second)).quote, { gone: true }, "closed");
});

await check("pins stop at the Admin number, and a hidden post stays hidden through every shelf", async () => {
  const [a, b] = [await member(), await member()];
  await setting("posts_pinned_max", 1);
  const [one, two] = [await write(a, { body: "one" }), await write(a, { body: "two" })];
  await doTo(a, one, "pin");
  await mustFail("select horsegpt.post_do($1, 'pin')", [two], /HG_RATE_LIMIT/);
  same((await ids(b, "author", { ref: a }))[0], one, "pinned first");
  await db.query("select horsegpt.report_item('post', $1, 'spam', null)", [one]);
  await asOwner();
  const boss = await admin();
  const report = await val("select id from horsegpt.reports where target_id = $1", [one]);
  await enter(boss);
  await db.query("select horsegpt.admin_resolve_report($1, 'hide', null)", [report]);
  same([await sees(b, one), await ids(b, "author", { ref: a }), await sees(a, one)], [false, [two], true], "hidden");
  await doTo(a, one, "archive"); await doTo(a, one, "restore");
  same(await sees(b, one), false, "archiving doesn't undo an admin");
});

await check("likes and views can be hidden from others, and limits come from Admin", async () => {
  const [a, b] = [await member(), await member()];
  const id = await write(a, { hide_counts: true });
  await enter(b);
  await db.query("insert into horsegpt.post_reactions (post_id, kind) values ($1, 'love')", [id]);
  same([(await card(b, id)).reactions, (await card(a, id)).reactions, (await card(b, id)).views], [{}, { love: 1 }, null], "counts");
  await setting("post_length", 100);
  await enter(a);
  await mustFail("select horsegpt.post_write($1)", [{ body: "x".repeat(101) }], /HG_TOO_LONG/);
  await setting("stories_per_day", 1);
  await write(a, { kind: "story" });
  await mustFail("select horsegpt.post_write($1)", [{ body: "x", kind: "story" }], /HG_RATE_LIMIT/);
  same((await feed(a, "mystories")).length, 1, "one story");
});

await check("a shared card says what the record says, not what was sent", async () => {
  const [me, reader] = [await member(), await member()];
  await enter(me);
  const show = await val("insert into horsegpt.events (owner_id, name, slug, starts_on, status) values ($1, 'Sample Card Show', 'sample-card-show', current_date, 'draft') returning id", [me]);
  const forged = { share_kind: "event", share_ref: show, share_snapshot: { name: "Forged", slug: "forged" } };
  const id = await write(me, { ...forged, body: "" });
  same((await card(reader, id)).share_snapshot.name, "Sample Card Show", "the show's own name");
  await enter(me);
  await mustFail("select horsegpt.post_write($1)", [{ ...forged, body: "x", share_kind: "result" }], /HG_NOT_FOUND/);
  await mustFail("insert into horsegpt.posts (author, body, audience, share_kind, share_ref, share_snapshot) values ($1, 'x', 'everyone', 'result', gen_random_uuid(), '{\"place\": 1}')", [me], /HG_NOT_FOUND/);
});

await finish();

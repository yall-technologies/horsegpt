// A post that goes up, comes back or changes later follows the rules of that day, not of the day it was written. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_posts_later.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member, page } from "./harness/profiles_social-helpers.mjs";
import { doTo, enter, group, rules, same, sees, val, write } from "./harness/social-helpers.mjs";

const state = async (id) => { await asOwner(); return val("select state || '/' || coalesce(circle, audience) from horsegpt.posts where id = $1", [id]); };
const later = () => new Date(Date.now() + 3600e3).toISOString();
/** The post's time comes, and somebody else opens a feed. */
const due = async (id, by) => {
  await asOwner(); await db.query("update horsegpt.posts set publish_at = now() - interval '1 minute' where id = $1", [id]);
  await enter(by); await db.query("select horsegpt.posts_publish_due()");
};
const hire = async (farm, who, role = "admin") => { await asOwner(); await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, $3, 'active')", [farm, who, role]); };
const leave = async (farm, who) => { await asOwner(); await db.query("delete from horsegpt.org_members where profile_id = $1 and user_id = $2", [farm, who]); };
const leaveGroup = async (id, who) => { await enter(who); await db.query("select horsegpt.group_leave($1)", [id]); };
const people = async () => [await member(), await member(), await member()];
const told = async (who, kind) => { await asOwner(); return Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = $2", [who, kind])); };

await check("a post from Recently deleted comes back as what it was", async () => {
  const [a, b] = await people();
  for (const kind of ["post", "story"]) {
    const draft = await write(a, { state: "draft", kind });
    await doTo(a, draft, "delete"); await doTo(a, draft, "delete"); await doTo(a, draft, "restore");
    same([await sees(b, draft), await state(draft)], [false, "draft/everyone"], `a ${kind} draft`);
  }
  const timed = await write(a, { state: "scheduled", publish_at: later() });
  await doTo(a, timed, "delete"); await doTo(a, timed, "restore");
  same([await sees(b, timed), await state(timed)], [false, "draft/everyone"], "a scheduled post");
  const live = await write(a);
  await doTo(a, live, "archive"); await doTo(a, live, "delete"); await doTo(a, live, "restore");
  same([await sees(b, live), await state(live)], [false, "archived/everyone"], "an archived post");
  await doTo(a, live, "restore"); same(await sees(b, live), true, "and up again");
  await doTo(a, live, "delete"); await doTo(a, live, "restore"); same(await sees(b, live), true, "a live post");
});

await check("a group post comes back up only while its writer is in the group", async () => {
  const [boss, a, b] = await people(); const club = await group(boss, { people: [a, b] });
  const id = await write(a, { audience: "group", ref: club });
  await doTo(a, id, "archive"); await leaveGroup(club, a); await doTo(a, id, "restore");
  same([await sees(b, id), await state(id)], [false, "draft/group"], "after leaving");
});

await check("a scheduled group post goes up only while its writer is in the group, and the writer is told", async () => {
  const [boss, a, b] = await people(); const club = await group(boss, { people: [a, b] });
  const post = { audience: "group", ref: club, state: "scheduled", publish_at: later() };
  const stays = await write(b, post); await due(stays, a); same(await sees(a, stays), true, "from somebody in it");
  const id = await write(a, post); await leaveGroup(club, a); await due(id, b);
  same([await sees(b, id), await state(id), await told(a, "post_not_up")], [false, "draft/group", 1], "after leaving");
});

await check("a scheduled group post waits when the group looks at posts first by then", async () => {
  const [boss, a, b] = await people(); const club = await group(boss, { people: [a, b] });
  const post = { audience: "group", ref: club, state: "scheduled", publish_at: later() };
  const id = await write(a, post), own = await write(boss, post);
  await rules(boss, club, { approve: true }); await due(id, b); await due(own, b);
  same([await sees(b, id), await state(id), await told(boss, "group_post_waiting")], [false, "waiting/group", 1], "a member's");
  same(await sees(b, own), true, "the owner's own");
  await doTo(boss, id, "approve"); same(await sees(b, id), true, "once approved");
});

await check("a group post with a link stays down once the group blocks links", async () => {
  const [boss, a, b] = await people(); const club = await group(boss, { people: [a, b] });
  const post = { audience: "group", ref: club, body: "see https://example.com/barn", state: "scheduled", publish_at: later() }, now = { ...post, state: "live", publish_at: null };
  const id = await write(a, post), own = await write(boss, post), plain = await write(a, { ...post, body: "no link here" });
  const old = await write(a, now), words = await write(a, { ...now, body: "still no link" });
  for (const x of [old, words]) await doTo(a, x, "archive");
  await rules(boss, club, { links: true });
  for (const x of [id, own, plain]) await due(x, b);
  same([await sees(b, id), await state(id), await told(a, "post_not_up")], [false, "draft/group", 1], "a member's scheduled link");
  same([await sees(b, own), await sees(b, plain)], [true, true], "the owner's link, and a post without one");
  for (const x of [old, words]) await doTo(a, x, "restore");
  same([await sees(b, old), await state(old), await sees(b, words)], [false, "draft/group", true], "put back from the archive");
});

await check("a page's scheduled post goes up only while its writer speaks for the page", async () => {
  const [owner, a, b] = await people(); const farm = await page(owner, "farm", "members"); await hire(farm, a);
  const post = { page: farm, state: "scheduled", publish_at: later() };
  const own = await write(owner, post); await due(own, b); same(await sees(b, own), true, "the owner's, put up while they are away");
  const id = await write(a, post); await leave(farm, a); await due(id, b);
  same([await sees(b, id), await state(id)], [false, "draft/everyone"], "after leaving");
});

await check("a page's live post is changed and pinned only by somebody who speaks for the page", async () => {
  const [owner, a, b] = await people(); const farm = await page(owner, "farm", "members"); await hire(farm, a);
  const id = await write(a, { page: farm, body: "fine" });
  await write(a, { id, body: "still fine" }); same(await val("select as_profile from horsegpt.posts where id = $1", [id]), farm, "an edit stays the page's");
  await mustFail("select horsegpt.post_write($1)", [{ id, body: "x", audience: "friends" }], /HG_NOT_YOURS/);
  await leave(farm, a); await enter(a);
  await mustFail("select horsegpt.post_write($1)", [{ id, body: "changed", audience: "everyone" }], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.post_do($1, 'pin')", [id], /HG_NOT_YOURS/);
  await asOwner(); same([await val("select body from horsegpt.posts where id = $1", [id]), await sees(b, id)], ["still fine", true], "the page's words");
});

await check("a live post moved into a group that looks at posts first waits there", async () => {
  const [boss, a, b] = await people(); const club = await group(boss, { people: [a, b] }); await rules(boss, club, { approve: true });
  const id = await write(a, { audience: "only_me", body: "same words" });
  await write(a, { id, audience: "group", ref: club, body: "same words" });
  same([await sees(b, id), await state(id), await told(boss, "group_post_waiting")], [false, "waiting/group", 1], "moved in");
  await doTo(boss, id, "approve"); await write(a, { id, audience: "group", ref: club, body: "same words" });
  same(await sees(b, id), true, "saved again with nothing changed");
});

await check("a page's or a farm team's archived post comes back up only while its writer belongs there", async () => {
  const [owner, a, b] = await people(); const farm = await page(owner, "farm", "members"); await hire(farm, a); await hire(farm, b, "staff");
  const one = await write(a, { page: farm }), two = await write(a, { audience: "team", ref: farm });
  for (const id of [one, two]) await doTo(a, id, "archive");
  await leave(farm, a);
  for (const id of [one, two]) await doTo(a, id, "restore");
  same([await sees(b, one), await sees(b, two), await state(one), await state(two)], [false, false, "draft/everyone", "draft/team"], "after leaving");
});

await finish();

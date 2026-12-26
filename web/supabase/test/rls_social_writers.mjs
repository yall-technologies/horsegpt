// Older words, a page's posts and a group's approval: who sees the words from before an edit, what a page's post says about its writer,
// and that an edit follows the same rules as a new post. Made-up people. Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_writers.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member, page } from "./harness/profiles_social-helpers.mjs";
import { befriend, card, doTo, enter, follow, group, rules, same, sees, val, write } from "./harness/social-helpers.mjs";

const older = async (uid, id) => { await enter(uid); return (await db.query("select body from horsegpt.post_edits where post_id = $1 order by body", [id])).rows.map((r) => r.body); };
const file = (name) => db.query("insert into storage.objects (bucket_id, name) values ('post-media', $1)", [name]);

await check("older words stay with the people they were written for", async () => {
  const [a, friend, stranger] = [await member(), await member(), await member()];
  await befriend(a, friend);
  const id = await write(a, { body: "1 for friends", audience: "friends" });
  await write(a, { id, body: "2 for everyone", audience: "everyone" });
  await write(a, { id, body: "3 for everyone", audience: "everyone" });
  same([await older(stranger, id), await older(friend, id), await older(a, id)], [["2 for everyone"], ["1 for friends", "2 for everyone"], ["1 for friends", "2 for everyone"]], "wider");
  await write(a, { id, body: "4 for me", audience: "only_me" });
  same([await older(friend, id), await older(a, id)], [[], ["1 for friends", "2 for everyone", "3 for everyone"]], "narrower");
  await enter(friend);
  await mustFail("select circle_ref from horsegpt.post_edits", [], /permission denied/);
});

await check("a farm team's older words stay with the team", async () => {
  const [a, mate, stranger] = [await member(), await member(), await member()];
  const farm = await page(a, "farm", "members");
  await asOwner();
  await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'staff', 'active')", [farm, mate]);
  const id = await write(a, { body: "gate code words", audience: "team", ref: farm });
  await write(a, { id, body: "open to all", audience: "everyone" });
  same([await older(stranger, id), await older(mate, id)], [[], ["gate code words"]], "team");
});

await check("a page's post, its photos, a repost and its notices never point at the writer", async () => {
  const [owner, boss, b, c] = [await member(), await member(), await member(), await member()];
  const farm = await page(owner, "farm", "members");
  await asOwner();
  await db.query("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active')", [farm, boss]);
  await befriend(b, boss); await follow(c, farm, "profile");
  await enter(c);
  await db.query("update horsegpt.follows set alerts = true where target_id = $1", [farm]);
  const id = randomUUID(), photo = `page/${farm}/${id}/1.jpg`;
  await enter(b);
  await mustFail("insert into storage.objects (bucket_id, name) values ('post-media', $1)", [photo], /row-level security/);
  await enter(boss);
  await file(photo);
  await mustFail("select horsegpt.post_write($1)", [{ body: "x", audience: "everyone", page: farm, media: [`${boss}/${id}/1.jpg`] }], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.post_write($1)", [{ body: "x", audience: "everyone", media: [photo] }], /HG_NOT_YOURS/);
  await write(boss, { id, page: farm, media: [photo] });
  const seen = await card(b, id), fan = await card(c, id);
  same([seen.media, seen.i_follow, seen.friends, JSON.stringify(seen).includes(boss)], [[photo], false, false, false], "a friend of the writer");
  same([fan.i_follow, fan.friends], [true, false], "a follower of the page");
  await enter(b);
  same(Number(await val("select count(*) from storage.objects where name = $1", [photo])), 1, "the photo opens");
  const again = await card(c, await write(b, { quote: id }));
  same([again.quote.media, JSON.stringify(again.quote).includes(boss)], [[photo], false], "in a repost");
  await enter(c);
  const notices = (await db.query("select * from horsegpt.notifications where ref_id = $1", [id])).rows;
  same([notices.length, notices[0].actor, JSON.stringify(notices).includes(boss)], [1, null, false], "the notice");
  // Muting the writer says nothing about the page.
  await enter(b);
  await db.query("insert into horsegpt.mutes (target_kind, target_id) values ('member', $1)", [boss]);
  same((await db.query("select x ->> 'id' as id from horsegpt.social_feed('everyone') x")).rows.some((r) => r.id === id), true, "muting");
});

await check("an edit follows its group's rules: words, links and photos", async () => {
  const [boss, a, b] = [await member(), await member(), await member()];
  const club = await group(boss, { people: [a, b] });
  await rules(boss, club, { approve: true, links: true });
  const id = randomUUID(), one = `${a}/${id}/1.jpg`, two = `${a}/${id}/2.jpg`, post = { id, audience: "group", ref: club, media: [one] };
  await enter(a); await file(one); await file(two);
  await write(a, post);
  await doTo(boss, id, "approve");
  same(await sees(b, id), true, "let in");
  await enter(a);
  for (const set of ["body = 'see https://example.test'", "media = '{}'", "audience = 'everyone'"]) await mustFail(`update horsegpt.posts set ${set} where id = '${id}'`, [], /permission denied/);
  await mustFail("select horsegpt.post_write($1)", [{ ...post, body: "Sample words", place: "www.example.test" }], /HG_NO_LINKS/);
  same((await db.query("delete from storage.objects where name = $1", [one])).rowCount, 0, "the photo they looked at stays");
  same((await db.query("delete from storage.objects where name = $1", [two])).rowCount, 1, "another file of mine goes");
  await enter(a); await file(two);
  await write(a, { ...post, media: [two] });
  same([await sees(b, id), await val("select state from horsegpt.posts where id = $1", [id])], [false, null], "a new photo waits");
});

await finish();

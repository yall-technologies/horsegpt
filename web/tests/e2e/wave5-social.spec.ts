import { test, expect, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Wave 5 social flows on the real database (feed, posts, comments, reactions, messages, reports, blocks, mutes,
// notification settings, who has me, hidden-post appeal, under-18 messaging rule). Each test signs up its own
// member through the app; other members it needs are made straight in the test database with made-up names.

type Seeded = { id: string; no: number; handle: string; email: string; name: string };

// A member made in the database (never signs in). Adult unless a birth date is given.
async function seedMember(first: string, birthDate?: string): Promise<Seeded> {
  const email = `${first.toLowerCase()}-${randomUUID().slice(0, 8)}@example.test`;
  const [inv] = await sql<{ code: string }>(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  const meta = { invite_code: inv.code, first_name: first, last_name: "Sample", residence_state: "TX", ...(birthDate ? { is_18_plus: false, birth_date: birthDate } : { is_18_plus: true }) };
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  const [a] = await sql<{ member_no: string; public_handle: string }>(`select member_no, public_handle from horsegpt.accounts where user_id = $1`, [id]);
  return { id, no: Number(a.member_no), handle: a.public_handle, email, name: `${first} S.` };
}
async function me(email: string) {
  // Member pages live at /members/<public handle>; the old numeric address is a 404 for other members.
  const [r] = await sql<{ id: string; member_no: string; public_handle: string }>(`select u.id, a.member_no, a.public_handle from auth.users u join horsegpt.accounts a on a.user_id = u.id where u.email = $1`, [email]);
  return { id: r.id, no: Number(r.member_no), handle: r.public_handle };
}
async function seedPost(author: string, body: string, audience = "everyone"): Promise<string> {
  // The phone and laptop runs share one database and the same wording; clear the earlier run's copy so the
  // feed shows exactly one post with this text.
  await sql(`delete from horsegpt.posts where body = $1`, [body]);
  const [p] = await sql<{ id: string }>(`insert into horsegpt.posts (author, body, audience) values ($1, $2, $3) returning id`, [author, body, audience]);
  return p.id;
}
async function seedPage(owner: string, name: string): Promise<{ id: string; slug: string }> {
  const slug = `sample-${randomUUID().slice(0, 8)}`;
  const [p] = await sql<{ id: string }>(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, $3) returning id`, [owner, slug, name]);
  return { id: p.id, slug };
}
async function secondMember(browser: Browser, tag: string): Promise<{ page: Page; email: string; close: () => Promise<void> }> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const email = await signUpMember(page, tag);
  return { page, email, close: () => ctx.close() };
}
const birth = (years: number) => { const d = new Date(); d.setFullYear(d.getFullYear() - years); d.setDate(d.getDate() - 2); return d.toISOString().slice(0, 10); };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("follow a page: its post shows in your feed with the reason", async ({ page }) => {
  const owner = await seedMember("Pageowner");
  const farm = await seedPage(owner.id, "Sample Follow Farm");
  const post = await seedPost(owner.id, "Open house at the farm on Saturday, everyone welcome.");
  await sql(`insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'profile', $2)`, [post, farm.id]);
  await signUpMember(page, "pagefan");
  await page.goto("/feed");
  await expect(page.getByText("Open house at the farm")).toHaveCount(0);
  await page.goto(`/profiles/${farm.slug}`);
  await page.getByRole("button", { name: /^Follow/ }).click();
  await expect(page.getByRole("button", { name: "Following" })).toBeVisible();
  await page.goto("/feed");
  await expect(page.getByText("Open house at the farm on Saturday")).toBeVisible();
  await expect(page.getByText("You follow Sample Follow Farm")).toBeVisible();
  await checkA11y(page, "feed-following");
});

test("Follow on the /u, /p and /e pages is saved, survives a reload, and can be undone", async ({ page }) => {
  const owner = await seedMember("Followed");
  const farm = await seedPage(owner.id, "Sample Saved Farm");
  const eventSlug = `sample-${randomUUID().slice(0, 8)}`;
  await sql(`insert into horsegpt.producer_applications (user_id, org_name, status, reviewed_at) values ($1, 'Sample Producer', 'approved', now())`, [owner.id]);
  // Publishing is checked against the signed-in member, so this one statement runs as the owner.
  const [event] = await sql<{ id: string }>(
    `with signed_in as materialized (select set_config('request.jwt.claims', json_build_object('sub', $1::uuid, 'role', 'authenticated')::text, true) c)
     insert into horsegpt.events (owner_id, name, slug, starts_on, status)
     select $1::uuid, 'Sample Saved Classic', $2, current_date + 5, 'published' from signed_in where c is not null returning id`, [owner.id, eventSlug]);
  const fan = await me(await signUpMember(page, "savedfan"));
  // An event has one page, and its Follow saves where the show's draw, up-next and results alerts are sent from.
  const saved = async (kind: string, id: string) =>
    (await sql(kind === "event" ? `select 1 from horsegpt.watches where owner_id = $1 and target_kind = $2 and event_id = $3`
      : `select 1 from horsegpt.follows where follower = $1 and target_kind = $2 and target_id = $3`, [fan.id, kind, id])).length;

  for (const t of [
    { path: `/u/${owner.handle}`, kind: "member", id: owner.id, follow: /^Follow /, following: /^Following/ },
    { path: `/p/${farm.slug}`, kind: "profile", id: farm.id, follow: /^Follow /, following: /^Following/ },
    // /e/ opens /events/, which also has Follow this show every year.
    { path: `/e/${eventSlug}`, kind: "event", id: event.id, follow: "Follow this show", following: "Following this show" },
  ]) {
    await page.goto(t.path);
    const follow = typeof t.follow === "string" ? page.getByRole("button", { name: t.follow, exact: true }) : page.getByRole("button", { name: t.follow });
    const following = typeof t.following === "string" ? page.getByRole("button", { name: t.following, exact: true }) : page.getByRole("button", { name: t.following });
    await follow.click();
    await expect(following).toBeVisible();
    await expect.poll(() => saved(t.kind, t.id)).toBe(1);
    await page.reload();
    await following.click();
    await expect(follow).toBeVisible();
    await expect.poll(() => saved(t.kind, t.id)).toBe(0);
  }
  await checkA11y(page, "event page follow");
  await page.goto(`/u/${fan.handle}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Follow/ })).toHaveCount(0);
});

test("post with a photo to followers: a follower sees it, a non-follower doesn't", async ({ page, browser }) => {
  const author = await signUpMember(page, "poster");
  const a = await me(author);
  await page.goto("/feed/new");
  await checkA11y(page, "compose");
  await page.getByLabel("Your post").fill("Followers only: new saddle pad test ride");
  await page.locator('input[type="file"]').setInputFiles({ name: "ride.png", mimeType: "image/png", buffer: PNG });
  await page.getByLabel(/My followers/).check();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  const postId = page.url().split("/").pop()!;
  await expect(page.getByText("Followers only: new saddle pad test ride")).toBeVisible();
  await expect(page.getByText("Seen by: Followers")).toBeVisible();
  const [row] = await sql<{ n: number }>(`select cardinality(media) n from horsegpt.posts where id = $1`, [postId]);
  expect(Number(row.n)).toBe(1);

  const other = await secondMember(browser, "watcher");
  await other.page.goto(`/feed/${postId}`);
  await expect(other.page.getByRole("heading", { name: "This post isn't here" })).toBeVisible();
  await other.page.goto(`/members/${a.handle}`);
  await other.page.getByRole("button", { name: /^Follow/ }).click();
  await expect(other.page.getByRole("button", { name: /Following/ })).toBeVisible();
  await other.page.goto(`/feed/${postId}`);
  await expect(other.page.getByText("Followers only: new saddle pad test ride")).toBeVisible();
  await expect(other.page.getByRole("img", { name: /Photo 1 from/ })).toBeVisible();
  await checkA11y(other.page, "post-follower");
  await other.close();
});

test("comment and react on a post; the author is told", async ({ page }) => {
  const author = await seedMember("Rider");
  const post = await seedPost(author.id, "First clean run on the new mare.");
  await signUpMember(page, "commenter");
  await page.goto("/feed?show=everyone");
  await page.getByRole("article").filter({ hasText: "First clean run on the new mare." }).getByRole("link", { name: /Comments/ }).click();
  await expect(page).toHaveURL(new RegExp(`/feed/${post}`));
  await page.getByLabel("Write a comment").fill("Lovely mare, well ridden!");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Lovely mare, well ridden!")).toBeVisible();
  await page.getByRole("button", { name: "Love it" }).click();
  await expect(page.getByRole("button", { name: /Love it/ })).toHaveAttribute("aria-pressed", "true");
  await checkA11y(page, "post-commented");
  const notes = await sql<{ kind: string }>(`select kind from horsegpt.notifications where user_id = $1 order by created_at`, [author.id]);
  expect(notes.map((n) => n.kind)).toEqual(expect.arrayContaining(["new_comment", "new_reaction"]));
});

test("message another member; a third member can't read the conversation", async ({ page, browser }) => {
  const friend = await seedMember("Friend");
  await signUpMember(page, "messager");
  await page.goto(`/messages/new?member=${friend.no}`);
  await checkA11y(page, "message-new-to");
  await page.getByLabel(/Message to/).fill("Are you hauling to the Abilene show?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const thread = page.url().split("/").pop()!;
  await expect(page.getByText("Are you hauling to the Abilene show?")).toBeVisible();
  await page.goto("/messages");
  await expect(page.getByRole("link", { name: /Friend/ })).toBeVisible();
  await checkA11y(page, "messages");
  const [n] = await sql<{ n: string }>(`select count(*) n from horsegpt_lockbox.dm_messages where thread_id = $1`, [thread]);
  expect(Number(n.n)).toBe(1);

  const third = await secondMember(browser, "outsider");
  await third.page.goto(`/messages/${thread}`);
  await expect(third.page.getByRole("heading", { name: "This conversation isn't here" })).toBeVisible();
  await expect(third.page.getByText("Are you hauling")).toHaveCount(0);
  await third.close();
});

test("under-18 rule: an adult can't start a message with a young rider who doesn't follow them", async ({ page }) => {
  const teen = await seedMember("Youth", birth(15));
  await signUpMember(page, "adult");
  await page.goto(`/messages/new?member=${teen.no}`);
  await expect(page.getByText(/Members under 18 only get messages from people they follow/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send", exact: true })).toHaveCount(0);
  await page.goto(`/members/${teen.handle}`);
  await expect(page.getByRole("link", { name: "Message", exact: true })).toHaveCount(0);
});

test("report a post: it shows in the admin reports queue", async ({ page, browser }) => {
  const spammer = await seedMember("Spammy");
  const post = await seedPost(spammer.id, "Cheap saddles, send a deposit to this number");
  await signUpMember(page, "reporter");
  await page.goto(`/feed/${post}?report=1`);
  await page.getByLabel("Spam or a scam").check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent.")).toBeVisible();
  await page.goto("/safety");
  await expect(page.getByText("Waiting for review")).toBeVisible();

  const admin = await secondMember(browser, "admin");
  await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = $1 on conflict do nothing`, [admin.email]);
  await admin.page.goto("/admin/reports");
  await expect(admin.page.getByText("Cheap saddles, send a deposit")).toBeVisible();
  await admin.close();
});

test("block a member: their posts go; undo in Safety brings them back", async ({ page }) => {
  const loud = await seedMember("Blockme");
  await seedPost(loud.id, "Post from the member who gets blocked");
  await signUpMember(page, "blocker");
  await page.goto("/feed?show=everyone");
  await expect(page.getByText("Post from the member who gets blocked")).toBeVisible();
  await page.goto(`/members/${loud.handle}`);
  await page.getByRole("button", { name: "Block this member" }).click();
  await page.getByRole("button", { name: /Tap again to block/ }).click();
  await expect(page.getByText("You blocked this member.").first()).toBeVisible();
  await page.goto("/feed?show=everyone");
  await expect(page.getByText("Post from the member who gets blocked")).toHaveCount(0);
  await page.goto("/safety");
  await checkA11y(page, "safety-blocked");
  await page.getByRole("button", { name: "Unblock" }).click();
  await page.goto("/feed?show=everyone");
  await expect(page.getByText("Post from the member who gets blocked")).toBeVisible();
});

test("mute a member: their posts leave the feed; unmute in Safety", async ({ page }) => {
  const chatty = await seedMember("Muteme");
  await seedPost(chatty.id, "Daily update from the chatty member");
  const email = await signUpMember(page, "muter");
  const m = await me(email);
  await sql(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [m.id, chatty.id]);
  await page.goto("/feed");
  await expect(page.getByText("Daily update from the chatty member")).toBeVisible();
  await page.goto(`/members/${chatty.handle}`);
  await page.getByRole("button", { name: "Mute", exact: true }).click();
  await expect(page.getByText(/You muted/)).toBeVisible();
  await page.goto("/feed");
  await expect(page.getByText("Daily update from the chatty member")).toHaveCount(0);
  await page.goto("/safety");
  await expect(page.getByRole("link", { name: chatty.name })).toBeVisible();
  await page.getByRole("button", { name: "Unmute", exact: true }).click();
  await page.goto("/feed");
  await expect(page.getByText("Daily update from the chatty member")).toBeVisible();
});

test("notification settings: turn on email for comments", async ({ page }) => {
  const email = await signUpMember(page, "prefs");
  const m = await me(email);
  await page.goto("/notifications/settings");
  await checkA11y(page, "notification-settings");
  await page.getByRole("checkbox", { name: /^Email ?: Comments$/ }).check();
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  const [p] = await sql<{ email: boolean }>(`select email from horsegpt.notification_prefs where user_id = $1 and category = 'comments'`, [m.id]);
  expect(p.email).toBe(true);
});

test("who has me: see the business that lists you and opt out of all", async ({ page }) => {
  const biz = await seedMember("Bizowner");
  const farm = await seedPage(biz.id, "Sample Boarding Barn");
  const email = await signUpMember(page, "client");
  const m = await me(email);
  await sql(`insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'client', 'active')`, [farm.id, m.id]);
  await page.goto("/safety/who-has-me");
  await expect(page.getByRole("link", { name: "Sample Boarding Barn" })).toBeVisible();
  await checkA11y(page, "who-has-me");
  await page.getByRole("button", { name: "Opt out of all businesses" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Sample Boarding Barn" })).toHaveCount(0);
  const [o] = await sql<{ n: string }>(`select count(*) n from horsegpt.contact_optouts where user_id = $1 and all_businesses`, [m.id]);
  expect(Number(o.n)).toBe(1);
});

test("hidden post: the author sees which rule and can appeal", async ({ page }) => {
  const email = await signUpMember(page, "hidden");
  const m = await me(email);
  const post = await seedPost(m.id, "Selling two saddle pads, message me");
  const reporter = await seedMember("Reporter");
  // as the database owner: a closed report and the post hidden the way admin_resolve_report does it
  await sql(`insert into horsegpt.reports (reporter, target_kind, target_id, target_owner, reason, status, resolved_at) values ($1, 'post', $2, $3, 'spam', 'hidden', now())`, [reporter.id, post, m.id]);
  await sql(`select set_config('horsegpt.allow_hide', 'on', false); update horsegpt.posts set hidden_at = now() where id = '${post}'`);
  await page.goto(`/feed/${post}`);
  await expect(page.getByText("Hidden: only you can see this post")).toBeVisible();
  await expect(page.getByText("Spam or a scam")).toBeVisible();
  await checkA11y(page, "post-hidden");
  await page.getByText("Ask us to look again", { exact: true }).click();
  await page.getByLabel(/Why should it come back/).fill("It was my own pads, not spam.");
  await page.getByRole("button", { name: "Send appeal" }).click();
  await expect(page.getByText("Appeal sent.")).toBeVisible();
  const [t] = await sql<{ n: string }>(`select count(*) n from horsegpt.support_tickets where user_id = $1 and subject like 'Appeal:%'`, [m.id]);
  expect(Number(t.n)).toBe(1);
});

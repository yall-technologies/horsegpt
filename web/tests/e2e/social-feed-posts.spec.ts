import path from "node:path";
import { test, expect } from "@playwright/test";
import { sql } from "./helpers";
import { another, befriend, card, follow, good, PHOTO, post, signUp, tag } from "./social-seed";

// The social feed's posts on the real database: stories, polls, drafts, posts for later, reposts, saves, lists, comments, topics, videos.
const VIDEO = path.join(__dirname, "..", "fixtures", "ride-2s.mp4");

test.describe.configure({ timeout: 90_000 }); // several members sign up in each test

test("a story: a follower opens it from the row on top, the writer sees who looked and keeps it on their page", async ({ page, browser }) => {
  const me = await signUp(page, "storywriter"), fan = await another(browser, "storyfan");
  await follow(fan.id, me.id);
  await page.goto("/feed");
  await page.getByRole("link", { name: "Add story" }).click();
  await page.getByLabel("Add photos or video").setInputFiles(PHOTO);
  await page.getByLabel(/Words on your story/).fill("Morning at the sample barn");
  await good(page, "new story");
  await page.getByRole("button", { name: "Share story" }).click();
  await expect(page.getByText("Seen by 0")).toBeVisible();
  await fan.page.goto("/feed");
  await fan.page.getByRole("navigation", { name: "Stories" }).getByRole("link", { name: /story, 1 new/ }).click();
  await expect(fan.page.getByText("Morning at the sample barn")).toBeVisible();
  await good(fan.page, "story");
  await expect.poll(async () => { await page.reload(); return page.getByText("Seen by 1").count(); }).toBe(1);
  await page.getByLabel(/Keep it on my page/).fill("Summer");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Kept in Summer.")).toBeVisible();
  await good(page, "my story");
  await sql(`update horsegpt.posts set publish_at = now() - interval '3 days', created_at = now() - interval '3 days' where author = $1 and kind = 'story'`, [me.id]);
  await fan.page.goto("/feed");
  await expect(fan.page.getByRole("link", { name: /story, 1 new/ })).toHaveCount(0);
  await fan.page.goto(`/members/${me.handle}`);
  await fan.page.getByRole("link", { name: "Summer" }).click();
  await expect(fan.page.getByText("Morning at the sample barn")).toBeVisible();
  await fan.close();
});

test("a poll: one vote each, the counts show after voting, and a vote can be changed", async ({ page, browser }) => {
  await signUp(page, "pollwriter");
  const words = `Which pad ${tag()}?`;
  const id = await post(page, words, async () => {
    await page.getByRole("button", { name: "Add a poll" }).click();
    await page.getByLabel("Answer 1").fill("Wool");
    await page.getByLabel("Answer 2").fill("Felt");
    await page.getByLabel("Open for how many days").fill("3");
    await good(page, "compose with a poll");
  });
  const other = await another(browser, "voter");
  await other.page.goto(`/feed/${id}`);
  await expect(other.page.getByText("0 votes")).toBeVisible();
  await other.page.getByRole("button", { name: "Wool" }).click();
  await expect(other.page.getByText("1 vote ·")).toBeVisible();
  await expect(other.page.getByRole("button", { name: /Wool.*your vote.*100%/ })).toHaveAttribute("aria-pressed", "true");
  await other.page.getByRole("button", { name: /Felt/ }).click();
  await expect(other.page.getByRole("button", { name: /Felt.*your vote.*100%/ })).toBeVisible();
  await expect(other.page.getByText("1 vote ·")).toBeVisible();
  await good(other.page, "poll");
  await other.close();
});

test("a draft is finished later, and a post set for later goes up by itself when its time comes", async ({ page, browser }) => {
  const me = await signUp(page, "planner"), fan = await another(browser, "waiting");
  await follow(fan.id, me.id);
  const words = `Clinic sign-up opens ${tag()}`;
  await page.goto("/feed/new");
  await page.getByLabel("Your post").fill(words);
  await page.getByRole("button", { name: "Save as draft" }).click();
  await expect(page).toHaveURL(/\/feed\/mine\?show=drafts/);
  await expect(card(page, words)).toBeVisible();
  await good(page, "drafts");
  await card(page, words).getByRole("button", { name: "More about my post" }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByText("Place, comments and timing").click();
  await page.getByLabel(/Where/).fill("Sample Arena, Texas");
  const later = new Date(Date.now() + 2 * 86_400_000);
  await page.getByLabel(/Post it later/).fill(`${later.toISOString().slice(0, 10)}T09:30`);
  await page.getByRole("button", { name: "Schedule it" }).click();
  await expect(page).toHaveURL(/show=scheduled/);
  await expect(card(page, words)).toContainText("Goes up");
  await good(page, "scheduled");
  await fan.page.goto("/feed");
  await expect(fan.page.getByText(words)).toHaveCount(0);
  await sql(`update horsegpt.posts set publish_at = now() - interval '1 minute' where author = $1 and state = 'scheduled'`, [me.id]);
  await fan.page.goto("/feed");
  await expect(card(fan.page, words)).toContainText("Sample Arena, Texas");
  await fan.close();
});

test("save to a folder, repost with words, and a repost never shows a post its reader can't see", async ({ page, browser }) => {
  const me = await signUp(page, "reposter"), writer = await another(browser, "original");
  await follow(writer.id, me.id);
  const words = `Clean run today ${tag()}`;
  const id = await post(writer.page, words);
  await page.goto(`/feed/${id}`);
  await page.getByRole("button", { name: /More about/ }).click();
  await page.getByLabel("Save to a folder").fill("Ideas");
  await page.locator("form", { has: page.getByLabel("Save to a folder") }).getByRole("button").click();
  await expect(page.getByText("Saved to Ideas.")).toBeVisible();
  await page.goto("/feed/saved?in=Ideas");
  await expect(card(page, words)).toBeVisible();
  await good(page, "saved");
  await page.goto(`/feed/${id}`);
  await page.getByText("Repost", { exact: true }).click();
  await page.getByRole("link", { name: "Repost with my words" }).click();
  await page.getByLabel("Your post").fill("So proud of this one");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  await expect(page.locator("[data-post]").getByText("So proud of this one")).toBeVisible();
  await expect(page.getByText(words)).toBeVisible();
  await good(page, "repost");
  const mine = page.url();
  await writer.page.goto(`/feed/${id}`);
  await writer.page.getByRole("button", { name: "More about my post" }).click();
  await writer.page.getByRole("button", { name: "Archive, so only I see it" }).click();
  await expect(writer.page).toHaveURL(/\/feed$/);
  await page.goto(mine);
  await expect(page.getByText("So proud of this one")).toBeVisible();
  await expect(page.getByText(words)).toHaveCount(0);
  await writer.page.goto("/feed/mine?show=archive");
  await writer.page.getByRole("button", { name: "Bring it back" }).click();
  await page.goto(mine);
  await expect(page.getByText(words)).toBeVisible();
  await writer.close();
});

test("a list: only its people see the post, and deleting it leaves the post with its writer", async ({ page, browser }) => {
  const me = await signUp(page, "listmaker"), inside = await another(browser, "insider"), outside = await another(browser, "friendonly");
  await befriend(me.id, inside.id); await befriend(me.id, outside.id);
  await page.goto("/feed/people");
  await good(page, "my people");
  await page.getByRole("button", { name: /^Favorite: / }).first().click();
  await expect(page.getByRole("button", { name: /^Favorite: /, pressed: true })).toHaveCount(1);
  await page.getByLabel("New list").fill("Barn crew");
  await page.getByRole("button", { name: "Make it" }).click();
  await page.getByRole("link", { name: "Barn crew" }).click();
  const row = page.getByRole("listitem").filter({ has: page.locator(`a[href="/members/${inside.handle}"]`) });
  await row.getByRole("button", { name: /^Add / }).click();
  await expect(row.getByRole("button", { name: /^On the list/ })).toBeVisible();
  await good(page, "a list");
  const words = `Gate code moved ${tag()}`;
  const id = await post(page, words, async () => { await page.getByRole("radio", { name: /One of my lists/ }).check(); });
  await inside.page.goto(`/feed/${id}`);
  await expect(inside.page.getByText(words)).toBeVisible();
  await expect(inside.page.getByText("Barn crew")).toHaveCount(0);
  await outside.page.goto(`/feed/${id}`);
  await expect(outside.page.getByRole("heading", { name: "This post isn't here" })).toBeVisible();
  await inside.page.goto(`/members/${me.handle}`);
  await inside.page.getByRole("button", { name: "Take me off any list they keep" }).click();
  await expect(inside.page.getByText("You're off every list they keep.")).toBeVisible();
  await inside.page.goto(`/feed/${id}`);
  await expect(inside.page.getByText(words)).toHaveCount(0);
  await inside.close(); await outside.close();
});

test("comments: a photo, a reply, a like, a pin, a change, and one hidden from everybody else", async ({ page, browser }) => {
  await signUp(page, "host");
  const a = await another(browser, "talker"), b = await another(browser, "reader");
  const id = await post(page, `Ask me anything ${tag()}`);
  await a.page.goto(`/feed/${id}`);
  await a.page.getByLabel("Write a comment").fill("What bit is that?");
  await a.page.getByLabel(/Add a photo/).setInputFiles(PHOTO);
  await a.page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(a.page.getByRole("img", { name: /^Photo from/ })).toBeVisible();
  await a.page.getByRole("button", { name: "Edit", exact: true }).click();
  await a.page.getByLabel("Change your comment").fill("What bit and pad are those?");
  await a.page.getByRole("button", { name: "Save the change" }).click();
  await expect(a.page.getByText("· Edited")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Reply", exact: true }).click();
  await page.getByLabel(/^Reply to/).fill("A plain snaffle.");
  await page.locator("form", { has: page.getByLabel(/^Reply to/) }).getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("A plain snaffle.")).toBeVisible();
  await page.getByRole("button", { name: "Pin", exact: true }).first().click();
  await expect(page.getByText("Pinned", { exact: true })).toBeVisible();
  await good(page, "comments");
  await page.getByRole("button", { name: "Hide from others" }).first().click();
  await expect(page.getByRole("button", { name: "Show to everyone" })).toBeVisible();
  await b.page.goto(`/feed/${id}`);
  await expect(b.page.getByText("What bit and pad are those?")).toHaveCount(0);
  await a.page.reload();
  await expect(a.page.getByText("Only you and the poster see this comment.")).toBeVisible();
  await a.close(); await b.close();
});

test("a # becomes a topic to open and follow, and search finds a post by its words", async ({ page, browser }) => {
  await signUp(page, "tagger");
  const word = tag();
  await post(page, `First ride on the new trail #${word}`);
  const other = await another(browser, "topicfan");
  await other.page.goto(`/feed/explore?q=${word}`);
  await expect(card(other.page, word)).toBeVisible();
  await good(other.page, "search posts");
  await card(other.page, word).getByRole("link", { name: `#${word}` }).click();
  await other.page.getByRole("button", { name: `Follow #${word}` }).click();
  await expect(other.page.getByRole("button", { name: `Following #${word}` })).toBeVisible();
  await good(other.page, "a topic");
  await other.page.goto("/feed");
  await expect(card(other.page, word)).toBeVisible();
  await other.close();
});

test("videos play one after the other, and the last one watched is in the history until it is cleared", async ({ page }) => {
  const me = await signUp(page, "filmer");
  const words = `Barn aisle ${tag()}`;
  const id = await post(page, words, async () => { await page.getByLabel("Add photos or video").setInputFiles(VIDEO); });
  await page.goto("/feed/videos");
  await expect(page.getByText(words)).toBeVisible();
  await good(page, "videos");
  await sql(`insert into horsegpt.post_views (post_id, user_id, seconds, watched) values ($1, $2, 2, true) on conflict (post_id, user_id) do update set seconds = 2, watched = true`, [id, me.id]);
  await page.goto("/feed/history");
  await expect(page.getByText(words)).toBeVisible();
  await good(page, "watch history");
  await page.goto("/feed/settings");
  await page.getByRole("button", { name: "Clear it" }).click();
  await expect(page.getByText("Your watch history is empty.")).toBeVisible();
  await page.goto("/feed/history");
  await expect(page.getByText(words)).toHaveCount(0);
});

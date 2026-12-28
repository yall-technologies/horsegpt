import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";
import { sql } from "./helpers";
import { another, card, follow, good, PHOTO, post, seedPage, signUp, tag } from "./social-seed";

// The social feed's pages, groups, contact sharing, settings and numbers on the real database.

test.describe.configure({ timeout: 90_000 }); // several members sign up in each test

test("contact: nothing is shared by following; a yes shares it, the owner can download it, and taking it back removes it", async ({ page, browser }) => {
  const owner = await signUp(page, "farmowner"), fan = await another(browser, "sharer");
  const farm = await seedPage(owner.id, "Sample Contact Farm");
  await follow(fan.id, farm.id, "profile");
  await page.goto(`/profiles/${farm.slug}/contacts`);
  await expect(page.getByText("Nobody has shared yet")).toBeVisible();
  await good(page, "contacts, empty");
  await fan.page.goto(`/profiles/${farm.slug}`);
  await fan.page.getByRole("button", { name: `Favorite: ${farm.name}` }).click();
  await expect(fan.page.getByRole("button", { name: `Favorite: ${farm.name}`, pressed: true })).toBeVisible();
  await fan.page.getByText(`Share your contact with ${farm.name}`).click();
  await fan.page.getByLabel("They may email me").check();
  await good(fan.page, "share contact");
  await fan.page.getByRole("button", { name: "Yes, share it" }).click();
  await expect(fan.page.getByText(`${farm.name} can see your name, cell and email.`)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Emails are fine, no texts")).toBeVisible();
  await good(page, "contacts");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download as a spreadsheet" }).click()]);
  const text = await readFile(await file.path(), "utf8");
  expect(text.split("\r\n")[0]).toBe("Name,Phone,Email,Shared on,Said yes to texts,Said yes to emails");
  expect(text).toContain("@example.test");
  expect((await fan.page.request.get(`/profiles/${farm.slug}/contacts/file`)).status()).toBe(404);
  await fan.page.goto("/safety/who-has-me");
  await expect(fan.page.getByText("You shared your contact")).toBeVisible();
  await fan.page.goto(`/profiles/${farm.slug}`);
  await fan.page.getByRole("button", { name: "Take it back" }).click();
  await expect(fan.page.getByText(`Share your contact with ${farm.name}`)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Nobody has shared yet")).toBeVisible();
  await fan.close();
});

test("posting as a page: it goes out under the page's name, and only its team gets the buttons", async ({ page, browser }) => {
  const owner = await signUp(page, "pagevoice"), fan = await another(browser, "pagereader");
  const farm = await seedPage(owner.id, "Sample Voice Farm");
  await follow(fan.id, farm.id, "profile");
  const words = `Stalls are open ${tag()}`;
  await page.goto(`/profiles/${farm.slug}`);
  await page.getByRole("link", { name: `Post as ${farm.name}` }).click();
  await expect(page.getByLabel("Post as")).toHaveValue(farm.id);
  await page.getByLabel("Your post").fill(words);
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByRole("heading", { name: farm.name })).toBeVisible();
  await fan.page.goto("/feed");
  await expect(card(fan.page, words).getByRole("link", { name: farm.name }).first()).toBeVisible();
  await fan.page.goto(`/profiles/${farm.slug}`);
  await expect(card(fan.page, words)).toBeVisible();
  await expect(fan.page.getByRole("link", { name: /^Post as/ })).toHaveCount(0);
  await good(fan.page, "page posts");
  await page.goto(`/feed/insights?page=${farm.id}`);
  await expect(page.getByRole("heading", { name: `How ${farm.name} is doing` })).toBeVisible();
  await good(page, "page numbers");
  await fan.close();
});

test("a photo on a draft of mine goes along when the draft becomes a page's post, and names only the page", async ({ page, browser }) => {
  const owner = await signUp(page, "pagephoto"), fan = await another(browser, "photofan");
  const farm = await seedPage(owner.id, "Sample Photo Farm"), words = `New arena sand ${tag()}`;
  await follow(fan.id, farm.id, "profile");
  await page.goto("/feed/new");
  await page.getByLabel("Your post").fill(words);
  await page.getByLabel("Add photos or video").setInputFiles(PHOTO);
  await page.getByRole("button", { name: "Save as draft" }).click();
  await expect(page).toHaveURL(/show=drafts/);
  const id = (await sql(`select id from horsegpt.posts where body = '${words}'`))[0].id;
  await page.goto(`/feed/new?edit=${id}`);
  await page.getByLabel("Post as").selectOption(farm.id);
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByRole("heading", { name: farm.name })).toBeVisible();
  await fan.page.goto(`/feed/${id}`);
  await expect(card(fan.page, words).locator("img").first()).toHaveAttribute("src", new RegExp(`/page/${farm.id}/`));
  expect(await fan.page.content()).not.toContain(owner.id);
  await fan.close();
});

test("a group that asks questions and looks at posts first", async ({ page, browser }) => {
  await signUp(page, "groupadmin");
  const name = `Sample Rules Club ${tag()}`;
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(name);
  await page.getByLabel(/ask/i).first().check();
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const url = new URL(page.url()).pathname;
  await page.getByText("Rules, questions and posting").click();
  await page.getByLabel("Group rules").fill("Be kind.");
  await page.getByLabel("Question 1").fill("What do you ride?");
  await page.getByLabel(/An admin looks at each post/).check();
  await good(page, "group rules");
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await expect(page.getByRole("link", { name: "Waiting posts" })).toBeVisible();
  const rider = await another(browser, "groupasker");
  await rider.page.goto(url);
  await rider.page.getByLabel("What do you ride?").fill("A sample mare");
  await good(rider.page, "ask to join");
  await rider.page.getByRole("button", { name: "Ask to join" }).click();
  await expect(rider.page.getByText(/asked to join/i).first()).toBeVisible();
  await page.goto(`${url}?show=members`);
  await expect(page.getByText("A sample mare")).toBeVisible();
  await good(page, "group members");
  await page.getByRole("button", { name: /approve|let in|accept|yes/i }).first().click();
  const words = `Hello from the new member ${tag()}`;
  await expect.poll(async () => { await rider.page.goto(url); return rider.page.getByLabel("Write a post for the group").count(); }).toBe(1);
  await rider.page.getByLabel("Write a post for the group").fill(words);
  await rider.page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(rider.page.getByText("A group admin puts it up after a look.")).toBeVisible();
  await page.goto(`${url}?show=waiting`);
  await good(page, "waiting posts");
  await card(page, words).getByRole("button", { name: /More about/ }).click();
  await page.getByRole("button", { name: "Put it up" }).click();
  await expect(card(page, words)).toHaveCount(0);
  await rider.page.goto(url);
  await expect(card(rider.page, words)).toBeVisible();
  await rider.close();
});

test("a group post can have a poll, and somebody outside the group never sees it", async ({ page, browser }) => {
  await signUp(page, "grouppoll");
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(`Sample Poll Club ${tag()}`);
  await page.getByLabel(/Anyone can join/).check();
  await page.getByRole("button", { name: "Start the group" }).click();
  await page.getByRole("link", { name: "Add photos, a poll or more" }).click();
  const words = `Which day suits ${tag()}?`;
  await page.getByLabel("Your post").fill(words);
  await page.getByRole("button", { name: "Add a poll" }).click();
  await page.getByLabel("Answer 1").fill("Friday");
  await page.getByLabel("Answer 2").fill("Sunday");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByRole("button", { name: "Friday" })).toBeVisible();
  const at = page.url(), other = await another(browser, "outsider");
  await other.page.goto(at);
  await expect(other.page.getByRole("heading", { name: "This post isn't here" })).toBeVisible();
  await other.page.goto("/feed?show=everyone");
  await expect(other.page.getByText(words)).toHaveCount(0);
  await other.close();
});

test("the three dots: a break from somebody, less of a topic, and both undone in Feed settings", async ({ page, browser }) => {
  const me = await signUp(page, "chooser"), loud = await another(browser, "loud");
  await follow(me.id, loud.id);
  const words = `Barn update ${tag()}`;
  await post(loud.page, words);
  await page.goto("/feed");
  await card(page, words).getByRole("button", { name: /More about/ }).click();
  await good(page, "post menu");
  await page.getByRole("button", { name: /^Take a break from/ }).click();
  await page.goto("/feed");
  await expect(page.getByText(words)).toHaveCount(0);
  await page.goto("/feed/settings");
  await expect(page.getByRole("heading", { name: "Taking a break from" })).toBeVisible();
  await page.getByLabel("Who can comment").selectOption("friends");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved. New posts start this way.")).toBeVisible();
  await good(page, "feed settings");
  await page.getByRole("button", { name: "Show again" }).click();
  await expect(page.getByRole("heading", { name: "Taking a break from" })).toHaveCount(0);
  await page.goto("/feed");
  await expect(card(page, words)).toBeVisible();
  await loud.close();
});

test("an edit shows it changed and what it said before; a deleted post can be brought back", async ({ page, browser }) => {
  await signUp(page, "editor");
  const first = `Ride at nine ${tag()}`, second = `Ride at ten ${tag()}`;
  const id = await post(page, first);
  await page.goto(`/feed/new?edit=${id}`);
  await expect(page.getByRole("heading", { level: 1, name: "Change your post" })).toBeVisible();
  await page.getByLabel("Your post").fill(second);
  await page.getByRole("button", { name: "Save the change" }).click();
  await expect(page.getByText(second)).toBeVisible();
  const other = await another(browser, "checker");
  await other.page.goto(`/feed/${id}`);
  await other.page.getByRole("link", { name: "Edited" }).click();
  await expect(other.page.getByText(first)).toBeVisible();
  await good(other.page, "changes to a post");
  await page.getByRole("button", { name: "More about my post" }).click();
  await page.getByRole("button", { name: "Delete this post" }).click();
  await page.getByRole("button", { name: "Tap again to delete the post" }).click();
  await expect(page).toHaveURL(/\/feed$/);
  await other.page.goto(`/feed/${id}`);
  await expect(other.page.getByRole("heading", { name: "This post isn't here" })).toBeVisible();
  await page.goto("/feed/mine?show=deleted");
  await good(page, "recently deleted");
  await page.getByRole("button", { name: "Bring it back" }).click();
  await expect(page.getByRole("button", { name: "Bring it back" })).toHaveCount(0); // saved, so it left the list
  await other.page.reload();
  await expect(other.page.getByText(second)).toBeVisible();
  await other.close();
});

test("a part Admin switches off leaves no button behind", async ({ page }) => {
  await signUp(page, "switches");
  const flags = ["social_stories", "social_videos", "social_explore", "social_insights", "social_schedule"];
  const flip = (on: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = any($2)`, [on, flags]);
  const stories = async () => { await page.goto("/feed"); await expect(page.getByRole("navigation", { name: "More of the feed" })).toBeVisible(); return page.getByRole("link", { name: "Add story" }).count(); };
  await flip(false);
  try {
    await expect.poll(stories, { timeout: 70_000, intervals: [2000] }).toBe(0);
    for (const name of ["Explore", "Videos", "My numbers"]) await expect(page.getByRole("navigation", { name: "More of the feed" }).getByRole("link", { name })).toHaveCount(0);
    await expect.poll(async () => { await page.goto("/feed/videos"); return page.getByText("Videos are switched off right now").count(); }, { timeout: 40_000, intervals: [2000] }).toBe(1);
  } finally { await flip(true); }
  // The running site keeps a switch for a few seconds, so wait until it is back before the next test needs it.
  await expect.poll(stories, { timeout: 70_000, intervals: [2000] }).toBe(1);
});

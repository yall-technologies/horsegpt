import { test, expect, type Page } from "@playwright/test";
import { sql } from "./helpers";
import { another, card, good, post, signUp, tag, type Someone } from "./social-seed";

// Friend requests and the newer parts of groups on the real database.

test.describe.configure({ timeout: 120_000 }); // several members sign up in each test

const PDF = { name: "sample-entry-form.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n") };

async function startGroup(page: Page, name: string): Promise<string> {
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(name);
  await page.getByLabel(/Anyone can join/).check();
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return new URL(page.url()).pathname;
}
async function join(who: Someone, url: string) {
  await who.page.goto(url);
  await who.page.getByRole("button", { name: "Join group" }).click();
  await expect(who.page.getByRole("button", { name: "Keep at the top" })).toBeVisible();
}
/** Topics and posts without a name, as the owner sets them. */
async function setMore(page: Page, topics: string[], nameless: boolean) {
  const box = page.locator("details", { has: page.getByLabel(/Topics to sort posts by/) });
  await box.locator("summary").click();
  await box.getByLabel(/Topics to sort posts by/).fill(topics.join("\n"));
  if (nameless) await box.getByLabel(/Let members post without their name/).check();
  await good(page, "group topics form");
  await box.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
}
/** A post in a group, written on the full form. */
async function groupPost(page: Page, url: string, words: string, more: () => Promise<void>) {
  await page.goto(url);
  await page.getByRole("link", { name: "Add photos, a poll or more" }).click();
  await page.getByLabel("Your post").fill(words);
  await more();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop() ?? "";
}
const friendRows = async (a: string, b: string) => sql(`select answered from horsegpt.friend_asks where from_id = $1 and to_id = $2`, [a, b]);

test("a friend request: asked from their page, a yes on My people, and both show as friends", async ({ page, browser }) => {
  const me = await signUp(page, "asker"), them = await another(browser, "asked");
  await page.goto(`/members/${them.handle}`);
  await page.getByRole("button", { name: /^Ask to be friends/ }).click();
  await expect(page.getByRole("button", { name: /^Friend request sent\. Take it back/ })).toBeVisible();
  await good(page, "friend request sent");
  await them.page.goto("/feed/people");
  const asks = them.page.getByRole("region", { name: "Friend requests" });
  await expect(asks.getByText("Wants to be friends")).toBeVisible();
  await good(them.page, "friend requests");
  await asks.getByRole("button", { name: /^Yes/ }).click();
  await expect(them.page.getByRole("heading", { name: "Friend requests" })).toHaveCount(0);
  await expect(them.page.getByRole("listitem").filter({ has: them.page.locator(`a[href="/members/${me.handle}"]`) }).getByText("Friend", { exact: true })).toBeVisible();
  await them.page.goto(`/members/${me.handle}`);
  await expect(them.page.getByText("You’re friends")).toBeVisible();
  await page.goto(`/members/${them.handle}`);
  await expect(page.getByText("You’re friends")).toBeVisible();
  await page.goto("/feed/people");
  await expect(page.getByRole("listitem").filter({ has: page.locator(`a[href="/members/${them.handle}"]`) }).getByText("Friend", { exact: true })).toBeVisible();
  await them.close();
});

test("a friend request answered no: nothing waits, nobody is friends and nothing is told", async ({ page, browser }) => {
  const me = await signUp(page, "asker2"), them = await another(browser, "refuser");
  await page.goto(`/members/${them.handle}`);
  await page.getByRole("button", { name: /^Ask to be friends/ }).click();
  await expect(page.getByRole("button", { name: /^Friend request sent/ })).toBeVisible();
  await them.page.goto("/feed/people");
  await them.page.getByRole("region", { name: "Friend requests" }).getByRole("button", { name: /^No/ }).click();
  await expect(them.page.getByRole("heading", { name: "Friend requests" })).toHaveCount(0);
  await them.page.goto(`/members/${me.handle}`);
  await expect(them.page.getByRole("button", { name: /^Ask to be friends/ })).toBeVisible();
  await expect(them.page.getByText("You’re friends")).toHaveCount(0);
  await page.goto("/feed/people");
  await expect(page.getByRole("heading", { name: "Friend requests" })).toHaveCount(0);
  await page.goto(`/members/${them.handle}`);
  await expect(page.getByText("You’re friends")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Friend request sent/ })).toHaveCount(0);
  expect(await sql(`select 1 from horsegpt.notifications where user_id = $1 and kind like 'friend%'`, [me.id])).toHaveLength(0);
  expect(await friendRows(me.id, them.id)).toEqual([{ answered: "no" }]);
  await them.close();
});

test("group topics: a member posts under one and filters by it", async ({ page, browser }) => {
  await signUp(page, "topicowner");
  const url = await startGroup(page, `Sample Topic Club ${tag()}`);
  await setMore(page, ["Practice days", "Hauling"], false);
  const rider = await another(browser, "topicrider");
  await join(rider, url);
  const haul = `Trailer leaving early ${tag()}`, plain = `Just saying hello ${tag()}`;
  await groupPost(rider.page, url, haul, async () => { await rider.page.getByLabel("Topic").selectOption("Hauling"); });
  await groupPost(rider.page, url, plain, async () => undefined);
  await rider.page.goto(url);
  const topics = rider.page.getByRole("list", { name: "Topics" });
  await expect(card(rider.page, plain)).toBeVisible();
  await topics.getByRole("link", { name: "Hauling" }).click();
  await expect(rider.page).toHaveURL(/topic=Hauling/);
  await expect(card(rider.page, haul)).toBeVisible();
  await expect(card(rider.page, plain)).toHaveCount(0);
  await good(rider.page, "group topic");
  await topics.getByRole("link", { name: "Practice days" }).click();
  await expect(rider.page.getByRole("heading", { name: "Nothing about Practice days yet" })).toBeVisible();
  await topics.getByRole("link", { name: "All" }).click();
  await expect(card(rider.page, plain)).toBeVisible();
  await rider.close();
});

test("a post without a name: another member and the owner's notification never say who wrote it", async ({ page, browser }) => {
  const owner = await signUp(page, "quietowner");
  const url = await startGroup(page, `Sample Quiet Club ${tag()}`);
  await setMore(page, [], true);
  await page.getByText("Rules, questions and posting").click();
  await page.getByLabel(/An admin looks at each post/).check();
  await page.locator("details", { has: page.getByLabel("Group rules") }).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "Waiting posts" })).toBeVisible();
  const writer = await another(browser, "quietwriter"), reader = await another(browser, "quietreader");
  const first = `Zed${tag()}`, last = `Hidden${tag()}`;
  await sql(`update horsegpt.accounts set first_name = $2, last_name = $3, name_display = 'full' where user_id = $1`, [writer.id, first, last]);
  await join(writer, url);
  await join(reader, url);
  const words = `Is anybody else sore about the fees ${tag()}`;
  const id = await groupPost(writer.page, url, words, async () => {
    await writer.page.getByLabel(/Post without my name/).check();
    await good(writer.page, "post without a name");
  });
  const secrets = [first, last, writer.handle, writer.id];
  const clean = async (who: Page, where: string) => {
    const html = await who.content();
    for (const s of secrets) expect(html.includes(s), `${where} has ${s}`).toBe(false);
  };
  await page.goto(`${url}?show=waiting`);
  await card(page, words).getByRole("button", { name: /More about/ }).click();
  await page.getByRole("button", { name: "Put it up" }).click();
  await expect(card(page, words)).toHaveCount(0);
  await reader.page.goto(url);
  await expect(card(reader.page, words).getByText("A group member").first()).toBeVisible();
  await clean(reader.page, "the group page");
  await good(reader.page, "a post without a name");
  await reader.page.goto(`/feed/${id}`);
  await expect(card(reader.page, words)).toBeVisible();
  await clean(reader.page, "the post's own page");
  await reader.page.goto("/feed");
  await clean(reader.page, "the reader's feed");
  // Last, so everything another member sees is checked even when this one fails.
  await page.goto("/notifications");
  await expect(page.getByText(/A post is waiting in/).first()).toBeVisible();
  await clean(page, "the owner's notifications");
  expect(await sql(`select 1 from horsegpt.notifications where user_id = $1 and (title like '%' || $2 || '%' or coalesce(body, '') like '%' || $2 || '%')`, [owner.id, first])).toHaveLength(0);
  await writer.close(); await reader.close();
});

test("a file shared to a group is listed in the group's files", async ({ page, browser }) => {
  await signUp(page, "fileowner");
  const url = await startGroup(page, `Sample Paper Club ${tag()}`);
  const rider = await another(browser, "filerider");
  await join(rider, url);
  await rider.page.goto(`${url}?show=files`);
  await expect(rider.page.getByRole("heading", { name: "No files yet" })).toBeVisible();
  const words = `This month's entry form ${tag()}`;
  await groupPost(rider.page, url, words, async () => {
    await rider.page.locator('input[type="file"][accept*="pdf"]').setInputFiles(PDF);
    await expect(rider.page.getByText(`File: ${PDF.name}`)).toBeVisible();
  });
  await page.goto(url);
  await page.getByRole("link", { name: "Files", exact: true }).click();
  await expect(card(page, words).getByRole("link", { name: PDF.name })).toBeVisible();
  await good(page, "group files");
  const loose = `Not for the club ${tag()}`;
  await post(rider.page, loose);
  await page.reload();
  await expect(card(page, loose)).toHaveCount(0);
  await rider.close();
});

import { test, expect, type Page } from "@playwright/test";
import { another, befriend, card, follow, good, PHOTO, post, signUp, tag } from "./social-seed";

// What a post can carry, on the real database: lives, series, podcasts, shared folders, stickers, labels and edits.

test.describe.configure({ timeout: 90_000 }); // several members sign up in each test

/** A short silent sound, made here. */
function wav(): Buffer {
  const rate = 8000, out = Buffer.alloc(44 + rate, 128);
  out.write("RIFF", 0); out.writeUInt32LE(36 + rate, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate, 28);
  out.writeUInt16LE(1, 32); out.writeUInt16LE(8, 34); out.write("data", 36); out.writeUInt32LE(rate, 40);
  return out;
}
const soon = () => `${new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)}T09:30`;
const menu = async (page: Page, row: string) => {
  await page.getByRole("button", { name: /^More about/ }).first().click();
  await page.getByRole("link", { name: row }).click();
};

test("a live by link: reminded, a guest says yes, it starts, the guest is taken off, it ends", async ({ page, browser }) => {
  const host = await signUp(page, "livehost"), fan = await another(browser, "livefan"), guest = await another(browser, "liveguest");
  await follow(fan.id, host.id);
  await befriend(host.id, guest.id);
  await page.route(/youtube/, (r) => r.fulfill({ contentType: "text/html", body: "<title>video</title>" }));
  await fan.page.route(/youtube/, (r) => r.fulfill({ contentType: "text/html", body: "<title>video</title>" }));
  const words = `Arena walk through ${tag()}`;
  await page.goto("/feed/new?as=live");
  await page.getByLabel("Your post").fill(words);
  await page.getByLabel("Link to the video").fill("https://www.youtube.com/watch?v=sampleVid01");
  await page.getByLabel(/^Starts/).fill(soon());
  await page.getByRole("radio", { name: /Everyone on HorseGPT/ }).check();
  await good(page, "new live");
  await page.getByRole("button", { name: "Plan the live" }).click();
  await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop() ?? "";
  await expect(page.getByText("Coming up")).toBeVisible();

  await fan.page.goto("/feed/lives");
  await fan.page.getByRole("navigation", { name: "Which lives" }).getByRole("link", { name: "Coming up" }).click();
  await card(fan.page, words).getByRole("button", { name: "Remind me" }).click();
  await expect(card(fan.page, words).getByRole("button", { name: "Reminder is on" })).toBeVisible();
  await good(fan.page, "lives coming up");

  await page.getByText("Ask a guest or a helper").click();
  await page.getByLabel("Somebody you follow or who follows you").selectOption(guest.id);
  await page.getByRole("button", { name: "Ask to talk" }).click();
  await expect(page.getByText("Asked. They show here once they say yes.")).toBeVisible();
  await guest.page.route(/youtube/, (r) => r.fulfill({ contentType: "text/html", body: "<title>video</title>" }));
  await guest.page.goto(`/feed/${id}`);
  await expect(guest.page.getByText("asked you to talk on this live.")).toBeVisible();
  await guest.page.getByRole("button", { name: "Yes", exact: true }).click();
  await expect(guest.page.getByText("asked you to talk on this live.")).toHaveCount(0);

  await page.reload();
  await page.getByRole("button", { name: "Start the live" }).click();
  await expect(page.getByText("Live now")).toBeVisible();
  await good(page, "my live");
  await fan.page.goto("/feed/lives");
  await expect(card(fan.page, words).getByText("Live now")).toBeVisible();
  await card(fan.page, words).getByRole("link", { name: "Join" }).click();
  await expect(fan.page).toHaveURL(new RegExp(`/feed/${id}$`));
  await expect(fan.page.getByRole("region", { name: /^Live video from/ }).getByText(/^With .+, .+/)).toBeVisible();
  await expect(fan.page.getByRole("link", { name: "Open on YouTube" })).toBeVisible();
  await good(fan.page, "watching a live");

  await page.getByText("Ask a guest or a helper").click();
  await page.getByLabel("Somebody you follow or who follows you").selectOption(guest.id);
  await page.getByRole("button", { name: "Take them off" }).click();
  await expect(page.getByText("Taken off.")).toBeVisible();
  await fan.page.reload();
  await expect(fan.page.getByText(/^With /)).toHaveCount(0);
  await page.getByRole("button", { name: "End the live" }).click();
  await page.getByRole("button", { name: "Tap again to end it for everyone" }).click();
  await expect(page.getByText("Ended", { exact: true })).toBeVisible();
  await fan.page.reload();
  await expect(fan.page.getByText("Ended", { exact: true })).toBeVisible();
  await expect(fan.page.getByRole("link", { name: "Watch it on YouTube" })).toBeVisible();
  await fan.close(); await guest.close();
});

test("a series and a podcast: made, a post put in, and another member opens them", async ({ page, browser }) => {
  await signUp(page, "maker");
  const reader = await another(browser, "listener");
  let keep = "";
  for (const [show, kind] of [["series", "Series"], ["podcast", "Podcast"]] as const) {
    const words = `${kind} part one ${tag()}`, name = `Sample ${show} ${tag()}`;
    const id = await post(page, words, async () => {
      if (show === "podcast") await page.getByLabel("Add a file").setInputFiles({ name: "sample-talk.wav", mimeType: "audio/wav", buffer: wav() });
    });
    await page.goto(`/feed/sets?show=${show}`);
    await page.getByText("Make a new one").click();
    await page.getByLabel("Name", { exact: true }).fill(name);
    await page.getByLabel(/What it.s about/).fill("A sample diary");
    await page.getByRole("button", { name: "Make it" }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
    await page.goto(`/feed/${id}`);
    await menu(page, "Put in a shared folder, series or podcast");
    await page.getByRole("button", { name: `Put it in ${name}` }).click();
    await expect(page.getByRole("button", { name: `Take it out of ${name}` })).toBeVisible();
    keep = page.url();
    await reader.page.goto(`/feed/sets?show=${show}`);
    await reader.page.getByRole("link", { name: new RegExp(name) }).click();
    await expect(reader.page.getByText("A sample diary")).toBeVisible();
    await expect(card(reader.page, words)).toBeVisible();
    if (show === "podcast") await expect(card(reader.page, words).getByLabel(/^Sound from/)).toBeVisible();
    await good(reader.page, `a ${show}`);
    await reader.page.goto(`/feed/${id}`);
    await expect(reader.page.getByRole("link", { name: `${kind}: ${name}` })).toBeVisible();
  }
  await page.goto(keep); // last: the walk above is checked even while this screen breaks a rule
  await expect(page.getByRole("button", { name: /^Take it out of / }).first()).toBeVisible();
  await good(page, "keep a post");
  await reader.close();
});

test("a shared folder: only the person it is shared with opens it", async ({ page, browser }) => {
  const me = await signUp(page, "folderowner"), mate = await another(browser, "foldermate"), out = await another(browser, "folderout");
  await befriend(me.id, mate.id);
  const words = `Hauling tips ${tag()}`, name = `Sample folder ${tag()}`;
  const id = await post(page, words);
  await page.goto(`/feed/${id}/keep`);
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("What is it?").selectOption("folder");
  await page.getByRole("button", { name: "Make it" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  const folder = page.url();
  await expect(card(page, words)).toBeVisible();
  await page.getByText("Sharing, name and delete").click();
  await page.getByLabel("Share it with").selectOption(mate.id);
  await page.locator("form", { has: page.getByLabel("Share it with") }).getByRole("button", { name: "Share", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Stop sharing/ })).toBeVisible();
  await good(page, "my shared folder");
  await mate.page.goto("/feed/sets?show=folder");
  await mate.page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(card(mate.page, words)).toBeVisible();
  await good(mate.page, "a shared folder");
  await out.page.goto(folder);
  await expect(out.page.getByRole("heading", { name: "That isn't here any more" })).toBeVisible();
  await mate.close(); await out.close();
});

test("stickers on a story: a follower sees the countdown, the link and the question", async ({ page, browser }) => {
  const me = await signUp(page, "stickers"), fan = await another(browser, "stickerfan");
  await follow(fan.id, me.id);
  const stories = [
    { kind: "countdown", words: "Finals are close", label: "Sample finals night" },
    { kind: "link", words: "Entries are open", label: "Sample entry page" },
    { kind: "question", words: "Trailer talk", label: "Ask me about hauling" },
  ];
  for (const s of stories) {
    await page.goto("/feed/new?as=story");
    await page.getByLabel(/Words on your story/).fill(s.words);
    await page.getByRole("radio", { name: /Everyone on HorseGPT/ }).check();
    await page.getByLabel("Add to the story").selectOption(s.kind);
    await page.getByLabel("What it says").fill(s.label);
    if (s.kind === "countdown") await page.getByLabel("Counts down to").fill(soon());
    if (s.kind === "link") await page.getByLabel("Web address").fill("https://entries.example.test/show");
    if (s.kind === "countdown") await good(page, "story with a sticker");
    await page.getByRole("button", { name: "Share story" }).click();
    await expect(page).not.toHaveURL(/\/feed\/new/);
  }
  await fan.page.emulateMedia({ reducedMotion: "reduce" }); // stories wait for a tap
  await fan.page.goto(`/feed/stories/${me.id}?n=0`);
  await expect(fan.page.getByText("Sample finals night")).toBeVisible();
  await expect(fan.page.getByText("Sample finals night").locator("..")).toContainText(/\d/);
  await good(fan.page, "countdown sticker");
  await fan.page.getByRole("link", { name: "Next" }).click();
  await expect(fan.page.getByRole("link", { name: "Sample entry page" })).toHaveAttribute("href", "https://entries.example.test/show");
  await fan.page.getByRole("link", { name: "Next" }).click();
  await expect(fan.page.getByText("Ask me about hauling")).toBeVisible();
  await good(fan.page, "question sticker");
  await fan.page.getByRole("link", { name: "Answer in a message" }).click();
  await expect(fan.page).toHaveURL(/\/messages/);
  await fan.close();
});

test("labels: made with AI, paid partnership and colored words show to a reader", async ({ page, browser }) => {
  await signUp(page, "labeler");
  const words = `New sample pad ${tag()}`;
  const id = await post(page, words, async () => {
    await page.getByText("More for this post").click();
    await page.getByRole("radio", { name: "Teal" }).check();
    await page.getByLabel("Paid partnership with").fill("Sample Tack Co");
    await page.getByLabel("Some of it was made with AI").check();
    await good(page, "compose with labels");
  });
  const reader = await another(browser, "labelreader");
  await reader.page.goto(`/feed/${id}`);
  const post1 = card(reader.page, words);
  await expect(post1.getByText("Paid partnership with Sample Tack Co")).toBeVisible();
  await expect(post1.getByText("Made with AI in part")).toBeVisible();
  await expect(post1.locator(".bg-teal").filter({ hasText: words })).toBeVisible();
  await good(reader.page, "labelled post");
  await reader.close();
});

test("a changed photo description reaches the reader", async ({ page, browser }) => {
  await signUp(page, "describer");
  const words = `Sample sunset ${tag()}`;
  const id = await post(page, words, async () => {
    await page.getByLabel("Add photos or video").setInputFiles(PHOTO);
    await page.getByRole("textbox", { name: /^Describe / }).fill("A sample gate");
  });
  const reader = await another(browser, "looker");
  await reader.page.goto(`/feed/${id}`);
  await expect(reader.page.getByRole("img", { name: "A sample gate" })).toBeVisible();
  await page.goto(`/feed/new?edit=${id}`);
  await page.getByRole("textbox", { name: /^Describe / }).fill("A sample gate at sunset");
  await page.getByRole("button", { name: "Save the change" }).click();
  await expect(page).toHaveURL(new RegExp(`/feed/${id}$`));
  await reader.page.reload();
  await expect(reader.page.getByRole("img", { name: "A sample gate at sunset" })).toBeVisible();
  await good(reader.page, "edited photo post");
  await reader.close();
});

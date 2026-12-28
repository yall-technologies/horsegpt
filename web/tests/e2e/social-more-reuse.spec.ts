import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { another, befriend, card, good, post, signUp, tag } from "./social-seed";
import { sql } from "./helpers";

// Small things a writer counts on: a post written for a series lands in it, a photo changed after a failed try goes up changed, and "Use this sound" shows only where it works.
const PHOTO_FILE = path.join(__dirname, "..", "fixtures", "horse-photo.jpg");
test.describe.configure({ timeout: 90_000 }); // several members sign up in each test

/** A tenth of a second of a silent sound, made here. */
function wav(): Buffer {
  const rate = 8000, size = rate / 10, out = Buffer.alloc(44 + size, 128);
  out.write("RIFF", 0); out.writeUInt32LE(36 + size, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate, 28);
  out.writeUInt16LE(1, 32); out.writeUInt16LE(8, 34); out.write("data", 36); out.writeUInt32LE(size, 40);
  return out;
}
const postIt = (page: Page) => page.getByRole("button", { name: "Post", exact: true }).click();

test("Write a post for it, on a series: the post says where it goes and is in the series once it is up", async ({ page }) => {
  await signUp(page, "serieswriter");
  const name = `Sample diary ${tag()}`, words = `Day one ${tag()}`;
  await page.goto("/feed/sets?show=series");
  await page.getByText("Make a new one").click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Make it" }).click();
  await page.getByRole("heading", { name }).waitFor();
  const series = page.url();
  await page.getByRole("link", { name: "Write a post for it" }).click();
  await expect(page.getByText(`Goes into ${name}`)).toBeVisible();
  await good(page, "a post for a series");
  await page.getByLabel("Your post").fill(words);
  await postIt(page);
  await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  await page.goto(series);
  await expect(card(page, words)).toBeVisible();
});

test("a photo turned after the first try failed goes up the way it looks now", async ({ page }) => {
  await signUp(page, "turner");
  const words = `Sample turned photo ${tag()}`, sent: string[] = [];
  page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/object/post-media/")) sent.push(decodeURIComponent(r.url().split("/post-media/")[1])); });
  await page.route("**/api/posts", (r) => r.fulfill({ status: 503, json: { error: "Try again in a minute." } }), { times: 1 });
  await page.goto("/feed/new");
  await page.getByLabel("Your post").fill(words);
  await page.getByLabel("Add photos or video").setInputFiles(PHOTO_FILE);
  const tile = page.getByRole("img", { name: "horse-photo.jpg" }), shown = () => tile.getAttribute("src");
  await expect(tile).toBeVisible();
  await postIt(page);
  await expect(page.getByText("Try again in a minute.")).toBeVisible();
  expect(sent).toHaveLength(1);
  const before = await shown();
  await page.getByRole("button", { name: "Rotate" }).click();
  await expect.poll(shown).not.toBe(before);
  await postIt(page);
  await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  const [p] = await sql<{ media: string[] }>("select media from horsegpt.posts where id = $1", [page.url().split("/").pop()]);
  expect(sent).toHaveLength(2);
  expect(sent[1]).not.toBe(sent[0]);
  expect(p.media).toEqual([sent[1]]);
});

test("Use this sound shows on a sound everybody can hear, and not on one shared with friends", async ({ page, browser }) => {
  const maker = await signUp(page, "hummer"), pal = await another(browser, "humpal");
  await befriend(maker.id, pal.id);
  const attach = async () => { await page.getByLabel("Add a file").setInputFiles({ name: "sample-hum.wav", mimeType: "audio/wav", buffer: wav() }); };
  const open = await post(page, `Sample open hum ${tag()}`, attach);
  const close = await post(page, `Sample friends hum ${tag()}`, async () => { await attach(); await page.getByRole("radio", { name: /^My friends/ }).check(); });
  await pal.page.goto(`/feed/sound/${open}`);
  await expect(pal.page.getByRole("link", { name: "Use this sound" })).toBeVisible();
  await pal.page.goto(`/feed/sound/${close}`);
  await expect(pal.page.getByLabel(/^Sound from/).first()).toBeVisible();
  await expect(pal.page.getByRole("link", { name: "Use this sound" })).toHaveCount(0);
  await pal.close();
});

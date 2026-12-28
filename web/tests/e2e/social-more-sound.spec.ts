import path from "node:path";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { sql } from "./helpers";
import { another, card, good, post, signUp, tag } from "./social-seed";

// A video whose writer turned its own sound off stays quiet wherever it plays, and the sound put on it is heard instead.
const VIDEO = path.join(__dirname, "..", "fixtures", "ride-2s.mp4");
test.describe.configure({ timeout: 90_000 }); // several members sign up in each test

/** One second of a quiet hum, made here. */
function wav(): Buffer {
  const rate = 8000, out = Buffer.alloc(44 + rate, 128);
  out.write("RIFF", 0); out.writeUInt32LE(36 + rate, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate, 28);
  out.writeUInt16LE(1, 32); out.writeUInt16LE(8, 34); out.write("data", 36); out.writeUInt32LE(rate, 40);
  return out;
}
const addVideo = (page: Page) => page.getByLabel("Add photos or video").setInputFiles(VIDEO);
const silent = (l: Locator) => l.evaluate((v: HTMLMediaElement) => v.muted);
const soundOn = (l: Locator) => l.evaluate((v: HTMLMediaElement) => { v.muted = false; });
const at = (l: Locator) => l.evaluate((v: HTMLMediaElement) => v.currentTime);
const ownSoundOff = async (page: Page) => { await page.getByText("Trim, speed, words and sound").click(); await page.getByLabel(/^Turn the video.s own sound off/).check(); };
const startAtOne = async (page: Page) => {
  const video = page.getByLabel("The video you're changing");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(1);
  await video.evaluate((v: HTMLVideoElement) => new Promise<void>((done) => { v.onseeked = () => done(); v.currentTime = 1; }));
  await page.getByRole("button", { name: "Start here" }).click();
};
const sampleHum = (page: Page) => post(page, `Sample hum ${tag()}`, () => page.getByLabel("Add a file").setInputFiles({ name: "sample-hum.wav", mimeType: "audio/wav", buffer: wav() }));
/** Plays as its writer set it: from the first second on, its own sound off for good, with the sound put on it. */
async function asSet(box: Locator) {
  const video = box.locator("video"), voice = box.locator("audio");
  await expect(video).toHaveCount(1);
  expect(await silent(video)).toBe(true);
  await expect(video).toHaveAttribute("src", /#t=1(\.|$)/);
  await soundOn(video);
  await expect.poll(() => silent(video)).toBe(true);
  await expect(voice).toHaveAttribute("src", /post-files/);
  expect(await silent(voice)).toBe(false);
}
async function send(page: Page, words: string, more: () => Promise<void>) {
  await page.getByLabel("Your post").fill(words);
  await page.getByRole("radio", { name: /Everyone on HorseGPT/ }).check();
  await more();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
}

test("in the list of videos, turning the sound on leaves a video alone whose own sound was turned off, and plays the sound put on it", async ({ page, browser }) => {
  await signUp(page, "quieter");
  const hum = await sampleHum(page);
  const quiet = `Sample quiet run ${tag()}`, plain = `Sample loud run ${tag()}`;
  await page.goto(`/feed/new?sound=${hum}`);
  await send(page, quiet, async () => { await addVideo(page); await ownSoundOff(page); });
  await post(page, plain, () => addVideo(page));
  const viewer = await another(browser, "viewer"), row = (words: string) => viewer.page.getByRole("article").filter({ hasText: words });
  await viewer.page.goto("/feed/videos");
  const loud = row(plain).locator("video"), still = row(quiet).locator("video"), voice = row(quiet).locator("audio");
  expect([await silent(loud), await silent(still)]).toEqual([true, true]);
  await soundOn(loud);
  await expect(viewer.page.getByText("Videos start without sound")).toHaveCount(0);
  await expect.poll(() => silent(loud)).toBe(false);
  expect(await silent(still)).toBe(true);
  expect(await silent(voice)).toBe(false);
  await still.scrollIntoViewIfNeeded();
  await still.evaluate((v: HTMLVideoElement) => { v.dataset.voiced = ""; const a = v.parentElement?.querySelector("audio"); a?.addEventListener("play", () => { v.dataset.voiced = "yes"; }); v.pause(); return v.play(); });
  await expect(still).toHaveAttribute("data-voiced", "yes");
  await soundOn(still);
  await expect.poll(() => silent(still)).toBe(true);
  await row(quiet).getByRole("button", { name: "Turn the sound off" }).click();
  await expect.poll(async () => [await silent(voice), await silent(loud)]).toEqual([true, true]);
  await good(viewer.page, "videos with sound put on them");
  await viewer.close();
});

test("two runs one after the other: the one whose own sound was turned off stays quiet, and each plays the way it was set", async ({ page, browser }) => {
  await signUp(page, "firstrun");
  const first = `Sample first run ${tag()}`, second = `Sample second run ${tag()}`;
  const id = await post(page, first, async () => {
    await addVideo(page); await ownSoundOff(page);
    const video = page.getByLabel("The video you're changing");
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(1);
    await video.evaluate((v: HTMLVideoElement) => new Promise<void>((done) => { v.onseeked = () => done(); v.currentTime = 1; }));
    await page.getByRole("button", { name: "End here" }).click();
  });
  const other = await another(browser, "nextrun");
  await other.page.goto(`/feed/new?beside=${id}`);
  await other.page.getByLabel("How they play").selectOption({ label: "Theirs first, then mine" });
  await send(other.page, second, () => addVideo(other.page));
  const runs = card(other.page, second).locator("video"), theirs = runs.nth(0), mine = runs.nth(1);
  await expect(runs).toHaveCount(2);
  expect([await silent(theirs), await silent(mine)]).toEqual([true, false]);
  await soundOn(theirs);
  await expect.poll(() => silent(theirs)).toBe(true);
  await card(other.page, second).getByRole("button", { name: "Play both" }).click();
  await expect.poll(() => at(mine), { timeout: 15_000 }).toBeGreaterThan(0.2);
  expect(await at(theirs)).toBeLessThan(1.6);
  await good(other.page, "two runs one after the other");
  await other.close();
});

test("a repost plays the video the way its first writer set it", async ({ page, browser }) => {
  await signUp(page, "firstwriter");
  const hum = await sampleHum(page), words = `Sample set run ${tag()}`, again = `Sample repost ${tag()}`;
  await page.goto(`/feed/new?sound=${hum}`);
  await send(page, words, async () => { await addVideo(page); await ownSoundOff(page); await startAtOne(page); });
  const id = page.url().split("/").pop(), other = await another(browser, "reposter");
  await other.page.goto(`/feed/${id}`);
  await asSet(card(other.page, words));
  await other.page.goto(`/feed/new?quote=${id}`);
  await send(other.page, again, async () => undefined);
  await asSet(card(other.page, again));
  await good(other.page, "a repost of a video with sound put on it");
  await other.close();
});

test("a run's own page plays the video the way its writer set it", async ({ page, browser }) => {
  await sql(`delete from horsegpt.result_videos`);
  await signUp(page, "runwriter");
  const hum = await sampleHum(page);
  await page.goto("/results/event/barrel/962");
  await page.getByRole("link", { name: /^(About|Watch) this run$/ }).first().click();
  await page.getByRole("link", { name: "Add a video" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add a video of this run" })).toBeVisible();
  await page.goto(`${page.url()}&sound=${hum}`);
  // This page was opened by its address: a file picked before it is ready is lost, and picking the same one again changes nothing, so empty it first.
  await expect(async () => { await page.getByLabel("Add photos or video").setInputFiles([]); await addVideo(page); await expect(page.getByText("Trim, speed, words and sound")).toBeVisible({ timeout: 3_000 }); }).toPass();
  await ownSoundOff(page); await startAtOne(page);
  await page.getByRole("radio", { name: /Everyone on HorseGPT/ }).check();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByTestId("run-videos").locator("video")).toHaveCount(1);
  const other = await another(browser, "runwatcher");
  await other.page.goto(page.url());
  await asSet(other.page.getByTestId("run-videos"));
  await good(other.page, "a run with a video that has sound put on it");
  await other.close();
});

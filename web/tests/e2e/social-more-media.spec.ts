import path from "node:path";
import { test, expect, type Page } from "@playwright/test";
import { another, card, good, post, signUp, tag } from "./social-seed";

// Sounds, files and videos on a post, on the real database.
const VIDEO = path.join(__dirname, "..", "fixtures", "ride-2s.mp4");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

test.describe.configure({ timeout: 90_000 }); // several members sign up in each test

/** A short silent sound, made here. */
function wav(): Buffer {
  const rate = 8000, out = Buffer.alloc(44 + rate, 128);
  out.write("RIFF", 0); out.writeUInt32LE(36 + rate, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate, 28);
  out.writeUInt16LE(1, 32); out.writeUInt16LE(8, 34); out.write("data", 36); out.writeUInt32LE(rate, 40);
  return out;
}
const attach = (page: Page, name: string, mimeType: string, buffer: Buffer) => page.getByLabel("Add a file").setInputFiles({ name, mimeType, buffer });
const addVideo = (page: Page) => page.getByLabel("Add photos or video").setInputFiles(VIDEO);
const openMenu = (page: Page) => page.getByRole("button", { name: /^More about/ }).first().click();

test("a sound and a document on a post: another member gets the player and the document's link", async ({ page, browser }) => {
  await signUp(page, "attacher");
  const soundWords = `Sample voice note ${tag()}`, docWords = `Sample feed chart ${tag()}`;
  const sound = await post(page, soundWords, async () => {
    await attach(page, "sample-note.wav", "audio/wav", wav());
    await expect(page.getByText(/^Sound: sample-note\.wav/)).toBeVisible();
    await good(page, "compose with a sound");
  });
  const doc = await post(page, docWords, async () => {
    await attach(page, "sample-chart.pdf", "application/pdf", PDF);
    await expect(page.getByText("File: sample-chart.pdf")).toBeVisible();
  });
  const reader = await another(browser, "filereader");
  await reader.page.goto(`/feed/${sound}`);
  const player = card(reader.page, soundWords).getByLabel(/^Sound from/);
  await expect(player).toBeVisible();
  await expect.poll(() => player.evaluate((a: HTMLAudioElement) => a.duration)).toBeCloseTo(1, 0);
  await good(reader.page, "sound post");
  await reader.page.goto(`/feed/${doc}`);
  const link = card(reader.page, docWords).getByRole("link", { name: "sample-chart.pdf" });
  await expect(link).toBeVisible();
  const got = await reader.page.request.get((await link.getAttribute("href")) ?? "");
  expect(got.status()).toBe(200);
  expect((await got.body()).equals(PDF)).toBe(true);
  await good(reader.page, "document post");
  await reader.close();
});

test("a sound used on another member's video, listed on the sound's page", async ({ page, browser }) => {
  await signUp(page, "soundmaker");
  const first = `Sample hoofbeats ${tag()}`, second = `My run to that sound ${tag()}`;
  const id = await post(page, first, async () => { await attach(page, "sample-beat.wav", "audio/wav", wav()); });
  const other = await another(browser, "sounduser");
  await other.page.goto(`/feed/sound/${id}`);
  await other.page.getByRole("link", { name: "Use this sound" }).click();
  await other.page.getByLabel("Your post").fill(second);
  await other.page.getByRole("radio", { name: /Everyone on HorseGPT/ }).check();
  await addVideo(other.page);
  await other.page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(other.page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  await other.page.getByRole("link", { name: /^Sound from / }).click();
  await expect(other.page).toHaveURL(new RegExp(`/feed/sound/${id}$`));
  await expect(card(other.page, second)).toBeVisible();
  await good(other.page, "a sound");
  await other.close();
});

test("a video with a start, an end, a speed and words plays that way, and another video goes beside it", async ({ page, browser }) => {
  await signUp(page, "clipper");
  const words = `Sample slow turn ${tag()}`, reply = `Mine beside yours ${tag()}`;
  const id = await post(page, words, async () => {
    await addVideo(page);
    await page.getByText("Trim, speed, words and sound").click();
    const video = page.getByLabel("The video you're changing");
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(1);
    const seek = (to: number) => video.evaluate((v: HTMLVideoElement, t) => new Promise<void>((done) => { v.onseeked = () => done(); v.currentTime = t; }), to);
    await seek(0.5);
    await page.getByRole("button", { name: "Start here" }).click();
    await page.getByLabel("Words on the video").fill("Look at the first turn");
    await page.getByRole("button", { name: "Add here" }).first().click();
    await seek(1.5);
    await page.getByRole("button", { name: "End here" }).click();
    await page.getByLabel("Speed").selectOption({ label: "Half speed" });
    await expect(page.getByText("Plays from 0:01 to 0:02")).toBeVisible();
    await good(page, "trim and speed");
  });
  const other = await another(browser, "besider");
  await other.page.goto(`/feed/${id}`);
  const played = card(other.page, words).getByLabel(/^Video from/);
  await expect(played).toHaveAttribute("src", /#t=0\.5$/);
  await expect.poll(() => played.evaluate((v: HTMLVideoElement) => v.playbackRate)).toBe(0.5);
  await expect.poll(() => played.evaluate((v: HTMLVideoElement) => Array.from(v.textTracks[0]?.cues ?? []).map((c) => (c as VTTCue).text).join())).toBe("Look at the first turn");
  await good(other.page, "clipped video");
  await openMenu(other.page);
  await other.page.getByRole("link", { name: "Put my video beside it" }).click();
  await other.page.getByLabel("Your post").fill(reply);
  await other.page.getByRole("radio", { name: /Everyone on HorseGPT/ }).check();
  await addVideo(other.page);
  await other.page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(other.page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  await expect(card(other.page, reply).getByRole("button", { name: "Start both together" })).toBeVisible();
  await good(other.page, "two videos side by side");
  await page.goto(`/feed/${id}`);
  await openMenu(page);
  await page.getByRole("link", { name: "Videos put beside it" }).click();
  await expect(card(page, reply)).toBeVisible();
  await good(page, "videos beside it");
  await other.close();
});

test("a video its writer keeps to themselves offers nobody the beside buttons", async ({ page, browser }) => {
  await signUp(page, "keeper");
  const words = `Sample private pattern ${tag()}`;
  const id = await post(page, words, async () => {
    await addVideo(page);
    await page.getByText("More for this post").click();
    await page.getByLabel(/Don.t let others use its sound or video/).check();
  });
  const other = await another(browser, "wouldbe");
  await other.page.goto(`/feed/${id}`);
  await openMenu(other.page);
  await expect(other.page.getByRole("link", { name: "Feed settings" })).toBeVisible();
  await expect(other.page.getByRole("link", { name: "Put my video beside it" })).toHaveCount(0);
  await expect(other.page.getByRole("link", { name: "Videos put beside it" })).toHaveCount(0);
  await other.close();
});

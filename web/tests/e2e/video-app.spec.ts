import { test, expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// The video app from end to end: add a run and mark it by hand, mark the turns, who sees it, compare, a clip, the lists,
// a report and the staff page. Every name is made up. The video is a drawn horse (scripts/make-run-clock-video.mjs).
const VIDEO = path.join(__dirname, "..", "fixtures", "run-clock-synthetic.mp4");
const PROOF = process.env.PROOF_DIR ?? "test-results/proof/video-app";
const ARENA = "Sample River Arena";
test.use({ actionTimeout: 30_000 });
const RUN_PAGE = /\/video\/([0-9a-f-]{36})$/;

async function shot(page: Page, info: TestInfo, name: string) {
  if (process.env.CI) return;
  mkdirSync(PROOF, { recursive: true });
  // The page scrolls inside itself, so the window is made as tall as the page for the picture.
  const size = page.viewportSize()!;
  const tall = await page.locator("#main").evaluate((m) => m.scrollHeight);
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, tall + 200) });
  await page.screenshot({ path: path.join(PROOF, `${name}-${info.project.name}.png`) });
  await page.setViewportSize(size);
}
const idOf = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;
/** A run this member may not see: the page says it isn't there, and nothing about the run is in what the server sent. */
async function expectNoRun(page: Page, id: string) {
  const sent = await (await page.request.get(`/video/${id}`)).text();
  expect(sent).not.toContain("Sample Comet");
  expect(sent).not.toContain(ARENA);
  await page.goto(`/video/${id}`);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
}
async function addHorse(owner: string, name: string) {
  return (await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, breed) values ($1, $2, 'Quarter Horse') returning id`, [owner, name]))[0].id;
}
/** Another run of the same member and horse, saved through the app's own database function with a video already sent. */
async function moreRun(owner: string, from: string, change: Record<string, unknown>) {
  const [old] = await sql<{ video_path: string; poster_path: string; animal: string }>(
    `select t.video_path, r.poster_path, r.animal_id animal from horsegpt.video_runs r join horsegpt.training_logs t on t.id = r.log_id where r.log_id = $1`, [from]);
  const run = { ...old, pattern: "barrels", size: "standard", arena: ARENA, start_ms: 800, finish_ms: 4300, video_ms: 3500, splits: [900, 800, 900, 900], ...change };
  const [row] = await sql<{ id: string }>(
    `select horsegpt.video_run_save(case when set_config('request.jwt.claims', $1, false) is not null then $2::jsonb end) id`, [JSON.stringify({ sub: owner, role: "authenticated" }), JSON.stringify(run)]);
  return row.id;
}
/** Adds the video from the phone's files and marks the start and finish by hand. */
async function addByHand(page: Page, horse: string) {
  await page.goto("/video/record");
  await expect(page.getByRole("heading", { name: "Film a run", exact: true })).toBeVisible();
  await page.getByLabel("Add from this phone").setInputFiles(VIDEO);
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.getByLabel("Your video", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mark start and finish by hand" }).click();
  const at = page.getByLabel(/^At .* seconds in the video$/);
  await expect(at).toHaveAttribute("max", /^[4-9]/);
  await at.fill("0.8");
  await page.getByRole("button", { name: "Mark the start here" }).click();
  await at.fill("4.1");
  await page.getByRole("button", { name: "Mark the finish here" }).click();
  await page.getByLabel("Horse", { exact: true }).selectOption(horse);
  await page.getByLabel("Arena", { exact: true }).fill(ARENA);
}
async function member(browser: Browser, info: TestInfo, tag: string) {
  const context = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  const email = await signUpMember(page, tag);
  return { page, email, id: await idOf(email), close: () => context.close() };
}

test("a rider adds a run, marks it, compares it, makes a clip, and staff can take it down", async ({ browser }, info) => {
  test.setTimeout(420_000);
  const rider = await member(browser, info, "vrider");
  const { page } = rider;
  const horse = await addHorse(rider.id, "Sample Comet");

  await page.goto("/video");
  await expect(page.getByRole("heading", { name: "Your first run" })).toBeVisible();
  await checkA11y(page, "video-home-empty");
  await shot(page, info, "01-home-empty");

  await addByHand(page, horse);
  await checkA11y(page, "video-hand-mark");
  await shot(page, info, "02-hand-mark");
  await page.getByRole("button", { name: "Save the run and its video" }).click();
  await page.getByRole("link", { name: "See the run" }).click({ timeout: 60_000 });
  await expect(page).toHaveURL(RUN_PAGE);
  const log = RUN_PAGE.exec(page.url())![1];
  await expect(page.getByRole("heading", { name: "Sample Comet", exact: true })).toBeVisible();

  // Mark the three turns by the nose. The splits fill in, and the video stays where it was.
  const video = page.getByLabel("Video of the run");
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(0);
  const address = await video.getAttribute("src");
  await page.getByRole("button", { name: "Mark the crossings" }).click();
  for (const [turn, ms] of [[1, 1600], [2, 2400], [3, 3300]]) {
    await page.getByRole("button", { name: new RegExp(`^Barrel ${turn} · Nose`) }).click();
    await page.getByLabel("Place in the video").fill(String(ms));
    await page.getByRole("button", { name: "Set here", exact: true }).click();
    await expect(page.getByRole("button", { name: new RegExp(`^Barrel ${turn} · Nose.*Set at`) })).toBeVisible();
  }
  await expect(video).toHaveAttribute("src", address!);
  expect(await video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(3);
  await expect(page.getByRole("table", { name: /Split times/ })).toBeVisible();
  const [run] = await sql<{ n: number }>(`select cardinality(splits_ms) n from horsegpt.video_runs where log_id = $1`, [log]);
  expect(run.n).toBe(4);
  await page.getByRole("button", { name: "Mark the crossings" }).click();

  // A comment, then a reply under it.
  await page.getByLabel(/^Comment at/).fill("Sit up sooner here");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("Sit up sooner here")).toBeVisible();
  await page.getByRole("button", { name: /^Reply to/ }).click();
  await page.getByRole("textbox", { name: /^Reply to/ }).fill("Next time I will");
  await page.getByRole("button", { name: "Send reply" }).click();
  await expect(page.getByText("Next time I will")).toBeVisible();

  // The official time counts over the one from the video.
  await page.getByLabel("Type the official time, in seconds").fill("3.250");
  await page.getByRole("button", { name: "Save time" }).click();
  await expect(page.getByText("The official time is on this run.")).toBeVisible();
  await expect(page.getByText("Official time", { exact: true }).first()).toBeVisible();
  await checkA11y(page, "video-run");
  await shot(page, info, "03-run");
  await page.goto(`/video/${log}/scorecard`);
  await expect(page.getByRole("button", { name: /Print/ })).toBeVisible();
  await checkA11y(page, "video-scorecard");
  await shot(page, info, "04-scorecard");

  // A second run of the same horse: the two play together, and each leg is compared.
  const second = await moreRun(rider.id, log, {});
  await page.goto(`/video/compare?a=${second}&b=${log}`);
  await expect(page.getByRole("heading", { name: "Leg by leg" })).toBeVisible();
  const play = page.getByRole("button", { name: "Play", exact: true });
  await expect(play).toBeEnabled({ timeout: 20_000 });
  await play.click();
  await expect.poll(() => page.locator("video").first().evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 15_000 }).toBeGreaterThan(1.5);
  await page.getByRole("button", { name: "One over the other" }).click();
  await checkA11y(page, "video-compare");
  await shot(page, info, "05-compare");

  // A clip made on the phone.
  await page.goto(`/video/reels?run=${log}`);
  await page.getByRole("button", { name: "Set the blur at this moment" }).click();
  await expect(page.getByText("1 tap set.")).toBeVisible();
  await page.getByRole("button", { name: "Make the clip", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Your clip" })).toBeVisible({ timeout: 90_000 });
  const clip = page.getByLabel("Your finished clip");
  await expect.poll(() => clip.evaluate((v: HTMLVideoElement) => v.videoHeight), { timeout: 20_000 }).toBe(1920);
  await checkA11y(page, "video-reels");
  await shot(page, info, "06-reels");

  // The rider's own lists, and the horse's page.
  await page.goto("/video");
  await expect(page.getByRole("heading", { name: "Best run, same horse and pattern" })).toBeVisible();
  await checkA11y(page, "video-home");
  await shot(page, info, "07-home");
  await page.goto("/video/library?q=river");
  await expect(page.getByRole("link", { name: /Sample Comet/ })).toHaveCount(2);
  await checkA11y(page, "video-library");
  await shot(page, info, "08-library");
  await page.goto("/video/library?q=nothinglikeit");
  await expect(page.getByText("No runs match")).toBeVisible();
  await page.goto(`/horses/a-${horse}?tab=photos`);
  await expect(page.getByRole("heading", { name: "Runs on video" })).toBeVisible();
  await expect(page.locator('section[aria-labelledby="horse-runs"] a[href^="/video/"]').first()).toBeVisible();
  await shot(page, info, "09-horse");

  // Another member sees the open run, not the one kept to the rider, and tells staff about it.
  await page.goto(`/video/${second}`);
  await page.getByLabel("Who sees this run", { exact: true }).selectOption({ label: "Only me" });
  await page.getByRole("button", { name: "Save who sees it" }).click();
  await expect(page.getByText("This run is now set to Only me.")).toBeVisible();
  const other = await member(browser, info, "vother");
  await other.page.goto("/video/everyone?q=river");
  await expect(other.page.locator(`a[href="/video/${log}"]`)).toBeVisible();
  await expect(other.page.locator(`a[href="/video/${second}"]`)).toHaveCount(0);
  await checkA11y(other.page, "video-everyone");
  await shot(other.page, info, "10-everyone");
  await other.page.goto("/video/arenas?q=river");
  await shot(other.page, info, "11-arenas");
  await other.page.getByRole("link", { name: /Sample River Arena/ }).click();
  await expect(other.page.getByText("These are not official results.", { exact: false })).toBeVisible();
  await expect(other.page.locator(`a[href="/video/${log}"]`)).toBeVisible();
  await checkA11y(other.page, "video-arena");
  await shot(other.page, info, "12-arena");
  await expectNoRun(other.page, second);
  await other.page.goto(`/video/${log}`);
  await expect(other.page.getByRole("button", { name: "Mark the crossings" })).toHaveCount(0);
  await expect(other.page.getByRole("button", { name: "Save details" })).toHaveCount(0);
  await other.page.getByText("Report this run").click();
  await other.page.getByLabel("What is wrong?").selectOption("animal_welfare");
  await other.page.getByRole("button", { name: "Send report" }).click();
  await expect(other.page.getByText(/thank|staff|report/i).last()).toBeVisible();
  await shot(other.page, info, "13-run-other");

  // Staff take it down, then put it back.
  const boss = await member(browser, info, "vstaff");
  await sql(`insert into horsegpt.admins (user_id, role) values ($1, 'owner') on conflict do nothing`, [boss.id]);
  try {
    await boss.page.goto("/admin/video");
    const report = boss.page.locator("li", { hasText: "Sample Comet" }).filter({ hasText: "Animal welfare" }).first();
    await report.getByLabel(/reason/i).fill("Checked in a test");
    await report.getByRole("button", { name: "Take down" }).click();
    await expect(boss.page.getByRole("heading", { name: "Runs taken down" })).toBeVisible();
    await expect.poll(async () => (await sql<{ h: boolean }>(`select hidden_at is not null h from horsegpt.video_runs where log_id = $1`, [log]))[0].h).toBe(true);
    await expectNoRun(other.page, log);
    await page.goto(`/video/${log}`);
    await expect(pageAlert(page).first()).toContainText("Staff took this run down");
    await boss.page.goto("/admin/video");
    await checkA11y(boss.page, "video-admin");
    await shot(boss.page, info, "14-admin-reports");
    const down = boss.page.locator("li", { hasText: "taken down" }).filter({ hasText: "Sample Comet" }).first();
    await down.getByLabel(/reason/i).fill("Checked again in a test");
    await down.getByRole("button", { name: "Put it back" }).click();
    await expect.poll(async () => (await sql<{ h: boolean }>(`select hidden_at is not null h from horsegpt.video_runs where log_id = $1`, [log]))[0].h).toBe(false);
    for (const tab of ["models", "patterns", "events", "clips", "claims"]) {
      await boss.page.goto(`/admin/video?tab=${tab}`);
      await expect(boss.page.getByRole("heading", { name: "Video app" })).toBeVisible();
      await checkA11y(boss.page, `video-admin-${tab}`);
      await shot(boss.page, info, `15-admin-${tab}`);
    }
  } finally {
    await sql(`delete from horsegpt.admins where user_id = $1`, [boss.id]);
  }
  await Promise.all([rider.close(), other.close(), boss.close()]);
});

test("with no signal the run waits on the phone, and goes out when the signal is back", async ({ browser }, info) => {
  test.setTimeout(180_000);
  const rider = await member(browser, info, "vqueue");
  const horse = await addHorse(rider.id, "Sample Drift");
  const { page } = rider;
  await addByHand(page, horse);
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Save the run and its video" }).click();
  await expect(page.getByText(/waits? on this phone|kept on this phone|saved on this phone/i).first()).toBeVisible();
  await shot(page, info, "16-waiting");
  await page.context().setOffline(false);
  await expect(page.getByText("A waiting run was sent.")).toBeVisible({ timeout: 60_000 });
  const rows = await sql<{ arena: string }>(`select arena from horsegpt.video_runs where owner_id = $1`, [rider.id]);
  expect(rows).toEqual([{ arena: ARENA }]);
  await rider.close();
});

import { test, expect } from "@playwright/test";
import { checkA11y, pageAlert, sql } from "./helpers";
import { ARENA, addByHand, addHorse, expectNoRun, member, moreRun, saveByHand, shot } from "./video-helpers";

// The video app from end to end: add a run and mark it by hand, mark the turns, who sees it, compare, a clip, the lists,
// a report and the staff page.
test.use({ actionTimeout: 30_000 });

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
  const log = await saveByHand(page);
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

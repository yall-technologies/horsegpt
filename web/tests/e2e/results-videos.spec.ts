import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// A video on a published run, and the picture to share for a run, horse and show (made-up names).
const VIDEO = path.join(__dirname, "..", "fixtures", "ride-2s.mp4");
const PNG_START = "89504e47";
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

async function openRun(page: Page) {
  await page.goto("/results/event/barrel/962");
  await page.getByRole("link", { name: /^(About|Watch) this run$/ }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: /1st, TESSA QUILLAN/ })).toBeVisible();
}

test("a member puts a video on a run, another member watches it, and only its owner takes it off", async ({ page, browser }) => {
  test.slow();
  await sql(`delete from horsegpt.result_videos`);
  await signUpMember(page, "video-mine");
  await openRun(page);
  const run = page.url();
  await expect(page.getByText("No video of this run yet.")).toBeVisible();
  await page.getByRole("link", { name: "Add a video" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Add a video of this run" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Post", exact: true })).toBeDisabled(); // words alone are not a video
  await page.getByLabel("Add photos or video").setInputFiles(VIDEO);
  await page.getByRole("radio", { name: /Everyone on HorseGPT/ }).check();
  await fits(page);
  await checkA11y(page, "add a video of a run");
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page).toHaveURL(run);
  const mine = page.getByTestId("run-videos").getByRole("listitem").first();
  await expect(mine.locator("video")).toHaveAttribute("src", /post-media/);
  await expect(mine).toContainText("Everyone");
  await fits(page);
  await checkA11y(page, "a run with a video");
  await page.getByRole("link", { name: "Open my post" }).click();
  await page.getByRole("link", { name: "See this run's result" }).click();
  await expect(page).toHaveURL(run);

  const other = await (await browser.newContext()).newPage();
  await signUpMember(other, "video-other");
  await other.goto("/results/event/barrel/962");
  await other.getByRole("link", { name: "Watch this run" }).first().click();
  await expect(other.getByTestId("run-videos").locator("video")).toHaveCount(1);
  await expect(other.getByRole("button", { name: "Take it off this run" })).toHaveCount(0);
  await expect(other.getByRole("link", { name: "Comment or report" })).toBeVisible();

  await page.getByRole("button", { name: "Take it off this run" }).click();
  await expect(page.getByText("No video of this run yet.")).toBeVisible();
  await other.reload();
  await expect(other.getByText("No video of this run yet.")).toBeVisible();
});

test("a video for only me stays mine, and a made-up run takes none", async ({ page, browser }) => {
  test.slow();
  await sql(`delete from horsegpt.result_videos`);
  await signUpMember(page, "video-private");
  await openRun(page);
  const run = page.url();
  await page.getByRole("link", { name: "Add a video" }).click();
  await page.getByLabel("Add photos or video").setInputFiles(VIDEO);
  await page.getByRole("radio", { name: /Only me/ }).check();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByTestId("run-videos").locator("video")).toHaveCount(1);
  const other = await (await browser.newContext()).newPage();
  await signUpMember(other, "video-stranger");
  await other.goto(run);
  await expect(other.getByText("No video of this run yet.")).toBeVisible();
  await page.goto("/feed/new?run=not-a-run");
  await expect(page.getByText("We can't find that run")).toBeVisible();
});

test("a run, a horse and a show each have a picture to save, and a made-up one has none", async ({ page }) => {
  await signUpMember(page, "picture");
  for (const at of [null, "/results/horse/barrel/sample%20quick%20dash", "/results/event/barrel/962"]) {
    if (at) await page.goto(at); else await openRun(page);
    await page.getByRole("button", { name: "Picture to share" }).click();
    await expect(page.getByRole("img", { name: /^Picture of / })).toBeVisible();
    await expect(page.getByRole("link", { name: "Save picture" })).toHaveAttribute("download", "horsegpt-result.png");
    await fits(page);
  }
  await checkA11y(page, "picture to share");
  const got = await page.request.get("/results/picture/horse/barrel/sample%20quick%20dash");
  expect((await got.body()).subarray(0, 4).toString("hex")).toBe(PNG_START);
  expect((await page.request.get("/results/picture/run/not-a-run")).status()).toBe(404);
  expect((await page.request.get("/results/picture/season/barrel/962")).status()).toBe(404);
});

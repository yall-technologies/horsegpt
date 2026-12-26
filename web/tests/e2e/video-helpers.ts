import { expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { signUpMember, sql } from "./helpers";

// Shared by the video app's browser tests. Every name is made up. The video is a drawn horse (scripts/make-run-clock-video.mjs).
const VIDEO = path.join(__dirname, "..", "fixtures", "run-clock-synthetic.mp4");
const PROOF = process.env.PROOF_DIR ?? "test-results/proof/video-app";
export const ARENA = "Sample River Arena";
export const RUN_PAGE = /\/video\/([0-9a-f-]{36})$/;

export async function shot(page: Page, info: TestInfo, name: string) {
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
export async function expectNoRun(page: Page, id: string) {
  const sent = await (await page.request.get(`/video/${id}`)).text();
  expect(sent).not.toContain("Sample Comet");
  expect(sent).not.toContain(ARENA);
  await page.goto(`/video/${id}`);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
}
export async function addHorse(owner: string, name: string) {
  return (await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, breed) values ($1, $2, 'Quarter Horse') returning id`, [owner, name]))[0].id;
}
/** Another run of the same member and horse, saved through the app's own database function with a video already sent. */
export async function moreRun(owner: string, from: string, change: Record<string, unknown>) {
  const [old] = await sql<{ video_path: string; poster_path: string; animal: string }>(
    `select t.video_path, r.poster_path, r.animal_id animal from horsegpt.video_runs r join horsegpt.training_logs t on t.id = r.log_id where r.log_id = $1`, [from]);
  const run = { ...old, pattern: "barrels", size: "standard", arena: ARENA, start_ms: 800, finish_ms: 4300, video_ms: 3500, splits: [900, 800, 900, 900], ...change };
  const [row] = await sql<{ id: string }>(
    `select horsegpt.video_run_save(case when set_config('request.jwt.claims', $1, false) is not null then $2::jsonb end) id`, [JSON.stringify({ sub: owner, role: "authenticated" }), JSON.stringify(run)]);
  return row.id;
}
/** Adds the video from the phone's files and marks the start and finish by hand. */
export async function addByHand(page: Page, horse: string) {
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
export async function member(browser: Browser, info: TestInfo, tag: string) {
  const context = await browser.newContext({ ...info.project.use, baseURL: info.project.use.baseURL });
  const page = await context.newPage();
  const email = await signUpMember(page, tag);
  return { page, email, id: await idOf(email), close: () => context.close() };
}
/** Saves a run by hand and answers with its page id. The page is left on the run. */
export async function saveByHand(page: Page) {
  await page.getByRole("button", { name: "Save the run and its video" }).click();
  await page.getByRole("link", { name: "See the run" }).click({ timeout: 60_000 });
  await expect(page).toHaveURL(RUN_PAGE);
  return RUN_PAGE.exec(page.url())![1];
}

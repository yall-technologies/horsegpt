import { test, expect, type Page, type TestInfo } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { signUpMember, sql } from "./helpers";

// Video AI that times a barrel run from the video itself (Kinnon, Dec 16): every real frame is read in the
// browser, the member marks the timer line at the start and finish, and the clock runs nose-to-nose.
// Fixture: tests/fixtures/run-clock-synthetic.mp4 (scripts/make-run-clock-video.mjs) - a panning camera and a
// shaded "horse" crossing the line going in at 0.833 s and coming home at 4.167 s: the true run time is 3.333 s.

const FIX = path.join(__dirname, "..", "fixtures");
const PROOF = process.env.PROOF_DIR ?? "test-results/proof/run-clock";

async function shot(page: Page, info: TestInfo, name: string) {
  if (process.env.CI) return;
  mkdirSync(PROOF, { recursive: true });
  await page.screenshot({ path: path.join(PROOF, `${name}-${info.project.name}.png`), fullPage: true });
}

async function tapFrame(page: Page, x: number, y: number) {
  const box = (await page.getByRole("img", { name: "Video frame: tap to mark" }).boundingBox())!;
  await page.mouse.click(box.x + x * box.width, box.y + y * box.height);
}

test("time a run from video: nose across the timer line at start and finish, saved to the run log", async ({ page }, info) => {
  test.setTimeout(120_000);
  const email = await signUpMember(page, "runclock");
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, breed) select id, 'Dash', 'Quarter Horse' from auth.users where email = $1 returning id`, [email]);

  await page.goto("/video");
  await page.getByRole("link", { name: /Time a run from video/ }).click();
  await expect(page.getByRole("heading", { name: "Time a run from video" })).toBeVisible();
  await page.getByLabel("Video of the run").setInputFiles(path.join(FIX, "run-clock-synthetic.mp4"));
  await expect(page.getByRole("heading", { name: "Mark the timer line at the start" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Frame \d+ of 150/)).toBeVisible();

  // start: frame 21 (0.667 s); the line is the arena column the camera shows at 71.9% across
  await page.getByTestId("run-clock-scrub").fill("20");
  await expect(page.getByText(/Frame 21 of 150 · 0\.66\d s/)).toBeVisible();
  await tapFrame(page, 0.71875, 0.2);
  await tapFrame(page, 0.71875, 0.8);
  await shot(page, info, "1-start-line");
  await page.getByRole("button", { name: "Next: the finish" }).click();
  await expect(page.getByRole("heading", { name: "Mark the timer line at the finish" })).toBeVisible();
  // finish: frame 121 (4.000 s); the camera has panned, so the same arena column is now 40.6% across
  await page.getByTestId("run-clock-scrub").fill("120");
  await tapFrame(page, 0.40625, 0.2);
  await tapFrame(page, 0.40625, 0.8);
  await page.getByTestId("run-clock-time-now").click();

  const total = page.getByTestId("run-clock-total");
  await expect(total).toBeVisible({ timeout: 60_000 });
  const seconds = Number((await total.innerText()).match(/^(\d+\.\d{3}) s/)![1]);
  expect(Math.abs(seconds - 3.333)).toBeLessThan(0.034); // within one frame of the truth
  await expect(page.getByText(/Start: nose crossed the line at 0\.8\d\d s/)).toBeVisible();
  await shot(page, info, "2-result");

  await page.getByLabel("Horse", { exact: true }).selectOption(h.id);
  await page.getByRole("button", { name: "Save to run log" }).click();
  await expect(page.getByRole("link", { name: "run log" })).toBeVisible();
  const [row] = await sql<{ source: string; run_time_ms: number; notes: string }>(
    `select source, run_time_ms, notes from horsegpt.training_logs t join auth.users u on u.id = t.rider_id where u.email = $1 and t.kind = 'run'`, [email]);
  expect(row.source).toBe("video");
  expect(Math.abs(row.run_time_ms - 3333)).toBeLessThan(35);
  expect(row.notes).toContain("Timed from the video, frame by frame");
  await page.goto("/tools/runs");
  await expect(page.getByText(/^3\.3\d{1,2} s/).first()).toBeVisible(); // the run log shows hundredths
  await shot(page, info, "3-run-log");
});

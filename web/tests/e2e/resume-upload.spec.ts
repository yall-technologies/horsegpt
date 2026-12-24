import { expect, test } from "@playwright/test";
import { openSync, ftruncateSync, closeSync } from "node:fs";
import { signInAsMember } from "./flows/member";
import { sql } from "./helpers";

// A ride video that loses its signal at 60 percent carries on from there: nothing is sent twice.
const MIB = 1024 * 1024;
const SIZE = 30 * MIB;
const PIECE = 6 * MIB;

test("a video upload that drops at 60 percent carries on without starting over", async ({ page, context }, info) => {
  test.setTimeout(90_000);
  const file = info.outputPath("ride.mp4");
  const fd = openSync(file, "w"); ftruncateSync(fd, SIZE); closeSync(fd);
  await signInAsMember(page);
  await page.goto("/coaching");
  await page.getByLabel("Video of your ride").setInputFiles(file);
  await page.getByLabel("What was the ride?").fill("Sample ride");
  await page.getByText("The AI coach", { exact: true }).click();

  let starts = 0, arrived = 0, dropped = false;
  page.on("requestfinished", (r) => {
    if (!r.url().includes("/upload/resumable")) return;
    if (r.method() === "POST") starts += 1;
    if (r.method() === "PATCH") arrived += PIECE;
  });
  await page.route("**/upload/resumable/**", async (route) => {
    const r = route.request();
    if (!dropped && r.method() === "PATCH" && Number(r.headers()["upload-offset"]) === 3 * PIECE) { dropped = true; await context.setOffline(true); return route.abort("internetdisconnected"); }
    return route.continue();
  });
  await page.getByRole("button", { name: "Save my ride" }).click();
  await expect(page.getByText("Waiting for signal. 60% of the video is saved, and it carries on by itself.")).toBeVisible({ timeout: 30_000 });
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/resume-${info.project.name}.png`, fullPage: true });
  await page.waitForTimeout(5000);
  await context.setOffline(false);
  await expect(page).toHaveURL(/\/coaching\/[0-9a-f-]{36}/, { timeout: 40_000 });
  expect([starts, arrived]).toEqual([1, SIZE]);
  const [log] = await sql<{ n: number }>(`select count(*)::int as n from storage.objects o join horsegpt.training_logs l on l.video_path = o.name where o.bucket_id = 'care-files' and l.id = $1`, [page.url().split("/coaching/")[1].slice(0, 36)]);
  expect(log.n).toBe(1);
});

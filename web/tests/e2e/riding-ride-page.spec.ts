import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { signUpMember, sql } from "./helpers";
import { addHorse, checkA11y, userId } from "./wave6-ride-helpers";

// The ride page: bring rides in from files, fix gaits, replay, compare, share, talk, move, merge and download.
test.describe.configure({ timeout: 240_000 });
const SLOW = { timeout: 60_000 };

/** A made-up ride north along one line: a point every 5 seconds, about 1.4 m/s, with a heart rate. */
function gpx(startMs: number, points: number, lat = 40.2338) {
  const pts = Array.from({ length: points }, (_, i) =>
    `<trkpt lat="${(lat + i * 0.0000625).toFixed(7)}" lon="-111.6585"><ele>${1400 + i}</ele><time>${new Date(startMs + i * 5000).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${100 + (i % 60)}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`);
  return `<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>${pts.join("")}</trkseg></trk></gpx>`;
}
const file = (name: string, text: string) => ({ name, mimeType: "application/gpx+xml", buffer: Buffer.from(text) });
const START = Date.UTC(2026, 0, 12, 17);

async function bringIn(page: Page, horse: string, text: string) {
  await page.goto("/ride/log");
  await page.getByLabel("GPX file").setInputFiles(file("ride.gpx", text));
  await page.getByLabel("Which horse was it").selectOption({ label: horse });
  await page.getByRole("button", { name: "Bring in ride" }).click();
}
type Row = { id: string; animal_id: string; source: string; visibility: string; gaits: Record<string, number>; gait_edit: Record<string, number> | null; notes: string | null; minutes: number; n: number };
const rides = async (email: string) => sql<Row>(
  `select id, animal_id, source, visibility, gaits, gait_edit, notes, minutes, jsonb_array_length(route->'coordinates') as n from horsegpt.training_logs where rider_id = $1 order by started_at nulls last, created_at`, [await userId(email)]);

test("bring a ride in, fix its gaits, replay, compare, move, merge and share it", async ({ page }) => {
  const email = await signUpMember(page, "ridepage");
  await addHorse(email, "Biscuit");
  const second = await addHorse(email, "Clover");

  // A file with a document type, and one without times, are refused in plain words.
  await bringIn(page, "Biscuit", `<!DOCTYPE gpx>${gpx(START, 3)}`);
  await expect(page.getByRole("status").filter({ hasText: "for safety" })).toBeVisible(SLOW);
  await bringIn(page, "Biscuit", gpx(START, 3).replace(/<time>[^<]*<\/time>/g, ""));
  await expect(page.getByRole("status").filter({ hasText: "have no time" })).toBeVisible(SLOW);
  await checkA11y(page, "log-with-import");

  await bringIn(page, "Biscuit", gpx(START, 120));
  await expect(page.getByRole("status").filter({ hasText: "Ride brought in" })).toBeVisible(SLOW);
  // The same file again is the same ride.
  await bringIn(page, "Biscuit", gpx(START, 120));
  await expect(page.getByRole("status").filter({ hasText: "Ride brought in" })).toBeVisible(SLOW);
  await bringIn(page, "Biscuit", gpx(START + 3_600_000, 60, 40.25));
  await expect(page.getByRole("status").filter({ hasText: "Ride brought in" })).toBeVisible(SLOW);
  let rows = await rides(email);
  expect(rows.map((r) => [r.source, r.n, r.minutes])).toEqual([["import", 120, 10], ["import", 60, 5]]);
  const [first, later] = rows;

  await page.goto(`/ride/${first!.id}`);
  await expect(page.getByRole("heading", { name: "Ride on Biscuit" })).toBeVisible(SLOW);
  for (const name of ["Route", "Gaits", "Details", "Heart rate", "Compare", "Kudos and comments"]) await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Start time")).toBeVisible();
  await expect(page.getByText("Climb", { exact: true }).first()).toBeVisible();
  await checkA11y(page, "ride-page-full");

  // Replay: the slider moves the moment; play runs it on.
  const slider = page.getByRole("slider", { name: "Moment in the ride" });
  await slider.fill("60");
  await expect(page.getByText(/^1:00 of 9:55, .*Walk$/)).toBeVisible();
  await page.getByRole("button", { name: "30x" }).click();
  await page.getByRole("button", { name: "Play replay" }).click();
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(90);
  await page.getByRole("button", { name: "Pause replay" }).click();

  // A comment pinned to a moment.
  await slider.fill("120");
  await page.getByLabel("Add a comment").fill("Nice and relaxed here");
  await page.getByText("At this moment in the ride (2:00)").click();
  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByRole("list", { name: "Comments" })).toContainText("at 2:00 in the ride", SLOW);
  const [c] = await sql<{ at_ms: string; body: string }>(`select at_ms, body from horsegpt.ride_comments where log_id = $1`, [first!.id]);
  expect([Number(c!.at_ms), c!.body]).toEqual([120_000, "Nice and relaxed here"]);

  // Gait times: too long is refused, a good edit is kept beside the GPS numbers, and can be undone.
  await page.getByText("Fix the gait times").click();
  await page.getByLabel("Trot, min").fill("500");
  await page.getByRole("button", { name: "Save gait times" }).click();
  await expect(page.getByRole("status").filter({ hasText: "add up to more than the ride" })).toBeVisible(SLOW);
  await page.getByLabel("Trot, min").fill("2");
  await page.getByLabel("Trot, sec").fill("30");
  await page.getByLabel("Walk, min").fill("7");
  await page.getByLabel("Walk, sec").fill("0");
  await page.getByRole("button", { name: "Save gait times" }).click();
  await expect(page.getByText("Changed by you")).toBeVisible(SLOW);
  rows = await rides(email);
  expect(rows[0]!.gait_edit).toMatchObject({ walk_s: 420, trot_s: 150 });
  expect(rows[0]!.gaits.trot_s).toBe(first!.gaits.trot_s);
  await page.getByRole("button", { name: "Use the GPS numbers" }).click();
  await expect(page.getByText("Changed by you")).toBeHidden(SLOW);
  expect((await rides(email))[0]!.gait_edit).toBeNull();

  // Compare with the other ride on this horse.
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`with=${later!.id}`), SLOW);
  await expect(page.getByRole("table")).toContainText("Distance", SLOW);
  await checkA11y(page, "ride-compare");

  await page.getByLabel("Who can see this ride").selectOption("private");
  await page.getByRole("button", { name: "Save who can see it" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Who can see it: Only me." })).toBeVisible(SLOW);
  expect((await rides(email))[0]!.visibility).toBe("private");

  // Move to the other horse and back, then merge the two.
  await page.getByLabel("Move this ride to").selectOption(second);
  await page.getByRole("button", { name: "Move ride" }).click();
  await expect(page.getByRole("heading", { name: "Ride on Clover" })).toBeVisible(SLOW);
  expect((await rides(email))[0]!.animal_id).toBe(second);
  await sql(`update horsegpt.training_logs set animal_id = $1, notes = 'First half' where id = $2`, [first!.animal_id, first!.id]);
  await sql(`update horsegpt.training_logs set notes = 'Second half' where id = $1`, [later!.id]);
  await page.goto(`/ride/${first!.id}`);
  // A tap before the page has finished waking up does nothing, so tap until it asks to confirm.
  await expect(async () => {
    await page.getByRole("button", { name: "Merge the two rides" }).click({ timeout: 2000 });
    await expect(page.getByRole("button", { name: "Tap again to merge" })).toBeVisible({ timeout: 2000 });
  }).toPass(SLOW);
  await page.getByRole("button", { name: "Tap again to merge" }).click();
  await expect(page.getByText("The two rides are one now.")).toBeVisible(SLOW);
  rows = await rides(email);
  expect(rows).toHaveLength(1);
  expect([rows[0]!.id, rows[0]!.n, rows[0]!.minutes, rows[0]!.notes]).toEqual([first!.id, 180, 15, "First half\n\nSecond half"]);
});

test("a new hand log takes a day type of my own and who can see it; others see a read-only card and say well done", async ({ page, browser }) => {
  const email = await signUpMember(page, "sharer");
  await addHorse(email, "Juniper");
  await page.goto("/ride/log");
  await page.getByLabel("What kind of session").selectOption({ label: "Something else (name it)" });
  await page.getByLabel("Name it", { exact: true }).fill("Obstacle practice");
  await page.getByLabel("Minutes").fill("25");
  await page.getByLabel("Notes (optional)").fill("Private thoughts");
  await page.getByLabel("Who can see it").selectOption("members");
  await page.getByRole("button", { name: "Save session" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Obstacle practice on Juniper" })).toBeVisible(SLOW);
  const [row] = await sql<{ id: string; kind: string; day_type: string; visibility: string }>(`select id, kind, day_type, visibility from horsegpt.training_logs where rider_id = $1`, [await userId(email)]);
  expect([row!.kind, row!.day_type, row!.visibility]).toEqual(["workout", "obstacle_practice", "members"]);

  const context = await browser.newContext();
  const other = await context.newPage();
  const friend = await signUpMember(other, "viewer");
  await other.goto("/ride/feed");
  const item = other.getByRole("list", { name: "Shared rides" }).getByRole("listitem").filter({ has: other.locator(`a[href="/ride/${row!.id}"]`) });
  await item.getByRole("button", { name: /^Well done/ }).click(SLOW);
  await expect(item.getByRole("button", { name: /^Well done/ })).toHaveAttribute("aria-pressed", "true", SLOW);
  expect(await sql(`select 1 from horsegpt.ride_kudos where log_id = $1 and user_id = $2`, [row!.id, await userId(friend)])).toHaveLength(1);
  await checkA11y(other, "feed");
  await item.getByRole("link").click();
  await expect(other.getByRole("heading", { name: "Obstacle practice on Juniper" })).toBeVisible(SLOW);
  await expect(other.getByText(/^Ridden by /)).toBeVisible();
  await expect(other.getByText("Private thoughts")).toHaveCount(0);
  await expect(other.getByText("Change this session")).toHaveCount(0);
  await expect(other.getByRole("button", { name: "Delete session" })).toHaveCount(0);
  await other.getByLabel("Add a comment").fill("Looked like fun");
  await other.getByRole("button", { name: "Post comment" }).click();
  await expect(other.getByRole("list", { name: "Comments" })).toContainText("Looked like fun", SLOW);

  // The rider can delete someone else's comment on their ride.
  await page.goto(`/ride/${row!.id}`);
  await expect(page.getByRole("list", { name: "Comments" })).toContainText("Looked like fun", SLOW);
  await page.getByRole("button", { name: "Delete comment" }).click();
  await page.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(page.getByRole("list", { name: "Comments" })).toHaveCount(0, SLOW);
  expect(await sql(`select 1 from horsegpt.ride_comments where log_id = $1`, [row!.id])).toHaveLength(0);

  await page.goto(`/ride/00000000-0000-4000-8000-000000000000`);
  await expect(page.getByRole("heading", { name: "Obstacle practice on Juniper" })).toHaveCount(0);
  await context.close();
});

test("download a ride as a GPX file, owner only", async ({ page }) => {
  const email = await signUpMember(page, "gpxout");
  await addHorse(email, "Sorrel");
  await bringIn(page, "Sorrel", gpx(START, 30));
  await page.getByRole("link", { name: "See the ride" }).click(SLOW);
  const [download] = await Promise.all([page.waitForEvent("download", SLOW), page.getByRole("link", { name: "Download as a GPX file" }).click(SLOW)]);
  expect(download.suggestedFilename()).toMatch(/^ride-\d{4}-\d{2}-\d{2}\.gpx$/);
  const text = readFileSync(await download.path(), "utf8");
  expect(text.match(/<trkpt /g)).toHaveLength(30);
  expect(text).toContain("<gpxtpx:hr>");
});

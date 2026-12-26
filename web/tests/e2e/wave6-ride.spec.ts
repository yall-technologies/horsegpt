import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
// Riding and training (wave 6): GPS tracking, hand logging and goals.
import { checkA11y, addHorse, shot, userId } from "./wave6-ride-helpers";

test.describe.configure({ timeout: 120_000 });

async function trackRide(page: Page, info: TestInfo, move: (lat: number, lng: number) => Promise<void>, prefix: string) {
  const email = await signUpMember(page, prefix);
  await addHorse(email, "Dash");
  let lat = 40.2338;
  const lng = -111.6585;
  await move(lat, lng);
  await page.goto("/ride/track");
  await expect(page.getByRole("heading", { name: "Track a ride" })).toBeVisible();
  await checkA11y(page, "track-idle");
  await page.getByRole("button", { name: "Start ride" }).click();
  await expect(page.getByRole("button", { name: "Finish" })).toBeVisible();
  for (let i = 0; i < 5; i++) {
    await page.waitForTimeout(1200);
    lat += 0.0001; // about 11 m north each step
    await move(lat, lng);
  }
  await expect(page.getByRole("region", { name: "Ride numbers" })).not.toContainText("0.00 mi", { timeout: 10_000 });
  await expect(page.getByRole("img", { name: /Route so far/ })).toBeVisible();
  await checkA11y(page, "track-riding");

  // A reload (or the phone closing the tab) doesn't lose the ride.
  await page.waitForTimeout(5500);
  await page.reload();
  await expect(page.getByText("We picked your ride up where it left off")).toBeVisible();
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByText("Paused. Tap Resume when you ride on.")).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).click();
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(1200);
    lat += 0.00005;
    await move(lat, lng);
  }
  await page.waitForTimeout(800);
  await shot(page, info, prefix + "-track");
  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page.getByRole("heading", { name: "Save this ride" })).toBeVisible();
  await checkA11y(page, "track-finished");
  await page.getByLabel("Main horse", { exact: true }).selectOption({ label: "Dash" });
  await page.getByText("4 · Good").click();
  await page.getByLabel("Notes (optional)").fill("Easy loop by the creek");
  await page.getByRole("button", { name: "Save ride" }).click();
  await expect(page).toHaveURL(/\/ride\/[0-9a-f-]{36}\?saved=1/);
  await expect(page.getByText("Your ride is in your log.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Ride on Dash" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Gaits" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Route of this ride/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open the finish point in maps" })).toHaveAttribute("href", /google\.com\/maps/);
  await checkA11y(page, "ride-detail");
  await shot(page, info, prefix + "-ride-detail");

  const [row] = await sql<{ distance_m: string; source: string; gaits: Record<string, number>; n: number; kind: string; how_it_went: number }>(
    `select distance_m, source, gaits, jsonb_array_length(route->'coordinates') as n, kind, how_it_went from horsegpt.training_logs where rider_id = $1`, [await userId(email)]);
  expect(Number(row.distance_m)).toBeGreaterThan(30);
  expect(row.source).toBe("gps");
  expect(row.n).toBeGreaterThanOrEqual(5);
  expect(Object.keys(row.gaits)).toEqual(expect.arrayContaining(["walk_s", "trot_s", "canter_s", "gallop_s"]));
  expect(row.how_it_went).toBe(4);

  await page.goto("/ride/routes");
  await expect(page.getByRole("list", { name: "GPS rides" }).getByRole("link")).toHaveCount(1);
  await expect(page.getByRole("list", { name: "GPS rides" })).toContainText("Ride on Dash");
  await checkA11y(page, "routes");
  await shot(page, info, prefix + "-routes");
  await page.goto("/ride");
  await expect(page.getByRole("list", { name: "Sessions" })).toContainText("Ride · Dash · GPS");
}

// Real browser GPS (Playwright moves the position). Needs the site's Permissions-Policy header to allow
// geolocation for the app's own pages; see the note in the wave 6 report.
test("track a ride with GPS: start, keep the ride through a reload, pause, finish, save, see it in the list", async ({ page, context }, info) => {
  await context.grantPermissions(["geolocation"]);
  await trackRide(page, info, (latitude, longitude) => context.setGeolocation({ latitude, longitude, accuracy: 5 }), "gps");
});

// Same flow with the phone's GPS replaced inside the page, so the tracker, saving, gaits and routes are
// proven even while the site header still turns GPS off.
test("track a ride with GPS (GPS stubbed in the page): same flow end to end", async ({ page }, info) => {
  await page.addInitScript(() => {
    type W = { ok: PositionCallback };
    const watchers = new Map<number, W>();
    let pos: [number, number] = [0, 0];
    let n = 0;
    const make = (): GeolocationPosition => ({
      timestamp: Date.now(),
      coords: { latitude: pos[0], longitude: pos[1], accuracy: 5, altitude: null, altitudeAccuracy: null, heading: null, speed: null, toJSON() { return this; } },
      toJSON() { return this; },
    } as GeolocationPosition);
    const geo = {
      getCurrentPosition: (ok: PositionCallback) => setTimeout(() => ok(make()), 10),
      watchPosition: (ok: PositionCallback) => { const id = ++n; watchers.set(id, { ok }); setTimeout(() => ok(make()), 10); return id; },
      clearWatch: (id: number) => { watchers.delete(id); },
    };
    Object.defineProperty(navigator, "geolocation", { value: geo, configurable: true });
    (window as unknown as { __move: (a: number, b: number) => void }).__move = (a, b) => { pos = [a, b]; for (const w of watchers.values()) w.ok(make()); };
    const saved = sessionStorage.getItem("__pos");
    if (saved) pos = JSON.parse(saved);
  });
  await trackRide(page, info, async (lat, lng) => {
    await page.evaluate(([a, b]) => { sessionStorage.setItem("__pos", JSON.stringify([a, b])); (window as unknown as { __move?: (a: number, b: number) => void }).__move?.(a, b); }, [lat, lng]);
  }, "gpsstub");
});

test("log a training session by hand, change it, filter by horse, see progress, delete it", async ({ page }, info) => {
  const email = await signUpMember(page, "logger");
  await addHorse(email, "Rio");
  await addHorse(email, "Pepper");
  await page.goto("/ride");
  await expect(page.getByRole("heading", { name: "Riding and training" })).toBeVisible();
  await expect(page.getByText("No rides logged yet")).toBeVisible();
  await checkA11y(page, "ride-empty");
  await page.getByRole("link", { name: "Log a session by hand" }).click();
  await expect(page).toHaveURL(/\/ride\/log$/);
  await checkA11y(page, "log");
  await page.getByLabel("What kind of session").selectOption("lesson");
  await page.getByLabel("Horse", { exact: true }).selectOption({ label: "Rio" });
  await page.getByLabel("Minutes").fill("45");
  await page.getByLabel("What you worked on").fill("Transitions and circles");
  await page.getByText("5 · Great").click();
  await page.getByRole("button", { name: "Save session" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Lesson on Rio" })).toBeVisible();
  // A second one on the other horse.
  await page.getByLabel("What kind of session").selectOption("workout");
  await page.getByLabel("Horse", { exact: true }).selectOption({ label: "Pepper" });
  await page.getByLabel("Minutes").fill("30");
  await page.getByRole("button", { name: "Save session" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Workout on Pepper" })).toBeVisible();
  // Server-side checks: no minutes for a ride is refused in plain words.
  await page.getByLabel("Minutes").fill("");
  await page.getByLabel("Minutes").evaluate((el) => el.removeAttribute("required"));
  await page.getByRole("button", { name: "Save session" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Say how many minutes it took." })).toBeVisible();

  await page.goto("/ride");
  const list = page.getByRole("list", { name: "Sessions" });
  await expect(list.getByRole("link")).toHaveCount(2);
  await expect(list.getByRole("link").first()).toContainText("Workout · Pepper");
  await page.getByLabel("Show").selectOption({ label: "Rio" });
  await expect(page).toHaveURL(/horse=/);
  await expect(list.getByRole("link")).toHaveCount(1);
  await expect(list).toContainText("Lesson · Rio");
  await checkA11y(page, "ride-hub");
  await page.goto("/ride");
  await shot(page, info, "ride-hub");

  await page.goto("/ride/progress");
  await expect(page.getByText("Sessions a week")).toBeVisible();
  await expect(page.getByRole("table")).toContainText("75");
  await checkA11y(page, "progress");
  await shot(page, info, "progress");

  await page.goto("/ride");
  await list.getByRole("link", { name: /Lesson · Rio/ }).click();
  await expect(page.getByRole("heading", { name: "Lesson on Rio" })).toBeVisible();
  await page.getByText("Change this session").click();
  await page.getByLabel("Minutes").fill("50");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Changes saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByText("50 min")).toBeVisible();
  await checkA11y(page, "session-detail");
  await page.getByRole("button", { name: "Delete session" }).click();
  await page.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(page).toHaveURL(/\/ride\?deleted=1/);
  await expect(page.getByRole("list", { name: "Sessions" }).getByRole("link")).toHaveCount(1);
});

test("set a goal, see progress, streak and badges, mark it done", async ({ page }, info) => {
  const email = await signUpMember(page, "goals");
  await addHorse(email, "Tuff");
  await page.goto("/ride/goals");
  await checkA11y(page, "goals-empty");
  await page.getByLabel("How should it be counted?").selectOption("rides_per_week");
  await page.getByLabel("Rides a week").fill("3");
  await page.getByRole("button", { name: "Set goal" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Goal set: Ride 3 times a week." })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Ride 3 times a week" })).toHaveAttribute("aria-valuenow", "0");

  await page.goto("/ride/log");
  await page.getByLabel("Minutes").fill("40");
  await page.getByRole("button", { name: "Save session" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Ride on Tuff" })).toBeVisible();

  await page.goto("/ride/goals");
  const bar = page.getByRole("progressbar", { name: "Ride 3 times a week" });
  await expect(bar).toHaveAttribute("aria-valuenow", "33");
  await expect(page.getByText("1 of 3 this week")).toBeVisible();
  await expect(page.getByText("1 day", { exact: true }).first()).toBeVisible();
  const badges = page.getByRole("list", { name: "Badges" });
  await expect(badges.getByRole("listitem").filter({ hasText: "First ride" })).toContainText("Earned");
  await expect(badges.getByRole("listitem").filter({ hasText: "Goal met" })).toContainText("Mark a goal done.");
  await checkA11y(page, "goals");
  await shot(page, info, "goals");
  await page.getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByRole("list", { name: "Goals done" })).toContainText("Ride 3 times a week");
  await expect(badges.getByRole("listitem").filter({ hasText: "Goal met" })).toContainText("Earned");
});


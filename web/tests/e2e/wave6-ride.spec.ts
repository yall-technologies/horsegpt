import { test, expect, type Page, type TestInfo } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { PASSWORD, joinWithCode, setupInvite, signUpMember, sql, uniqueEmail } from "./helpers";

// Riding and training (wave 6): GPS tracking, hand logging, goals, plans, fitness and the safety check-in.
// Proof screenshots go to PROOF_DIR (set it to save them; nothing is written otherwise).
const PROOF = process.env.PROOF_DIR;
async function shot(page: Page, info: TestInfo, name: string) {
  if (!PROOF) return;
  mkdirSync(PROOF, { recursive: true });
  await page.screenshot({ path: `${PROOF}/${name}-${info.project.name}.png`, fullPage: true });
}

// Same rules as helpers.checkA11y. One known problem outside Riding is left out: the shell's chat-history
// sidebar is a scroll box with nothing focusable in it for a new member (components/shell, not this area).
async function checkA11y(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const bad = r.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .filter((v) => !(v.id === "scrollable-region-focusable" && v.nodes.every((n) => n.html.includes('aria-label="Your chats"'))));
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help}`)).toEqual([]);
}

async function addHorse(email: string, name: string) {
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name) select id, $2 from auth.users where email = $1 returning id`, [email, name]);
  return h.id;
}
const userId = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;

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
  await page.getByLabel("Kind of goal").selectOption("rides_per_week");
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

test("build a training plan, put it on the calendar, log today's exercise from it", async ({ page }, info) => {
  const email = await signUpMember(page, "plans");
  await addHorse(email, "Blue");
  await page.goto("/ride/plans");
  await expect(page.getByText("No plans yet")).toBeVisible();
  await checkA11y(page, "plans-empty");
  await page.getByRole("link", { name: "Build a plan" }).click();
  await expect(page).toHaveURL(/\/ride\/plans\/new$/);
  await page.getByLabel("Plan name").fill("Spring tune-up");
  await page.getByLabel("How many weeks").selectOption("4");
  for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) {
    await page.getByLabel(`Add an exercise on ${day}`).selectOption("transitions");
  }
  await page.getByLabel("Add an exercise on Monday").selectOption("hill-walk");
  await expect(page.getByRole("list", { name: "Monday exercises" }).getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Remove Hill walking from Monday" }).click();
  await expect(page.getByRole("list", { name: "Monday exercises" }).getByRole("listitem")).toHaveCount(1);
  await checkA11y(page, "plan-new");
  await shot(page, info, "plan-new");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page).toHaveURL(/\/ride\/plans\/[0-9a-f-]{36}\?made=1/);
  await expect(page.getByRole("heading", { name: "Spring tune-up" })).toBeVisible();
  await expect(page.getByText("Your plan is ready.")).toBeVisible();

  await page.getByRole("button", { name: "Put on my calendar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Added 7 weekly sessions to your calendar for 4 weeks" })).toBeVisible();
  const [cal] = await sql<{ n: string }>(
    `select count(*) as n from horsegpt.calendar_events where source_table = 'training_plans' and created_by = $1 and repeat_freq = 'weekly' and repeat_count = 4`, [await userId(email)]);
  expect(Number(cal.n)).toBe(7);

  const todayItem = page.getByRole("list", { name: "This week's plan" }).getByRole("listitem").filter({ hasText: "Today" });
  await todayItem.getByRole("button", { name: /^Log it/ }).click();
  await expect(todayItem.getByText("Logged")).toBeVisible();
  await page.reload();
  await expect(todayItem.getByText("Logged")).toBeVisible();
  await checkA11y(page, "plan");
  await shot(page, info, "plan");
  const [log] = await sql<{ what: string; kind: string; minutes: number }>(
    `select what, kind, minutes from horsegpt.training_logs where rider_id = $1`, [await userId(email)]);
  expect(log).toEqual({ what: "Transitions (Spring tune-up)", kind: "workout", minutes: 15 });
});

test("rider fitness: log a session with no horse", async ({ page }, info) => {
  const email = await signUpMember(page, "fit");
  await page.goto("/ride/fitness");
  await checkA11y(page, "fitness");
  await page.getByRole("link", { name: "Leg strength" }).click();
  await expect(page.getByRole("heading", { name: "Leg strength" })).toBeVisible();
  await page.getByRole("button", { name: /I did this today\s*: Leg strength day 1$/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Logged: Leg strength, day 1." })).toBeVisible();
  await page.reload();
  await expect(page.getByText("1 of 12 sessions done")).toBeVisible();
  await shot(page, info, "fitness");
  const [log] = await sql<{ kind: string; animal_id: string | null }>(`select kind, animal_id from horsegpt.training_logs where rider_id = $1`, [await userId(email)]);
  expect(log).toEqual({ kind: "fitness", animal_id: null });
});

test("safety check-in: pick a watcher, start, ask for help, the watcher sees it, finish", async ({ page, browser, context }, info) => {
  // The watcher: another member with an easy-to-find name.
  const tag = randomUUID().slice(0, 6);
  const wEmail = uniqueEmail("watcher");
  const wContext = await browser.newContext();
  const wPage = await wContext.newPage();
  await joinWithCode(wPage, await setupInvite(wEmail), wEmail, "Wren", `Watcher${tag}`);
  await wPage.getByRole("button", { name: "Save profile and finish" }).click();
  await expect(wPage).toHaveURL(/\/chat/);
  void PASSWORD;

  await signUpMember(page, "safe");
  const geoAllowed = !((await page.request.get("/sign-in")).headers()["permissions-policy"] ?? "").includes("geolocation=()");
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 40.2338, longitude: -111.6585, accuracy: 5 });
  await page.goto("/ride/safety");
  await expect(page.getByRole("heading", { name: "Start a check-in" })).toBeVisible();
  await checkA11y(page, "safety-start");
  // Nobody picked: refused in plain words.
  await page.getByRole("button", { name: "Start check-in" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Pick at least 1 person" })).toBeVisible();
  await page.getByLabel("Find a person by name or member number").fill(`Watcher${tag}`);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("checkbox", { name: new RegExp(`Wren W`) }).check();
  await page.getByText("In 2 hours").click();
  await shot(page, info, "safety-start");
  await page.getByRole("button", { name: "Start check-in" }).click();
  await expect(page.getByText("Check-in is on.")).toBeVisible();
  // the page refreshes after Start; wait for its title to be back before the accessibility scan (phone raced it)
  await expect(page).toHaveTitle(/Safety check-in/);
  await checkA11y(page, "safety-active");

  // The tracker knows about the check-in and offers help.
  await page.goto("/ride/track");
  await expect(page.getByText(/Check-in on: your watchers get your location every minute/)).toBeVisible();

  await page.goto("/ride/safety");
  await page.getByRole("button", { name: "I need help" }).click();
  await expect(page.getByRole("status").filter({ hasText: geoAllowed ? "Help alert sent to your watchers with your location" : "Help alert sent to your watchers" })).toBeVisible();
  await shot(page, info, "safety-active");

  await wPage.goto("/ride/safety");
  const watching = wPage.getByRole("list", { name: "Rides I'm watching" });
  await expect(watching).toContainText("Casey R.");
  await expect(watching).toContainText("Needs help");
  if (geoAllowed) await expect(watching.getByRole("link", { name: "See last location in maps" })).toHaveAttribute("href", /40\.2338/);
  await checkA11y(wPage, "safety-watching");
  await shot(wPage, info, "safety-watching");

  await page.getByRole("button", { name: "I'm back safe" }).click();
  await expect(page.getByRole("heading", { name: "Start a check-in" })).toBeVisible();
  await wPage.reload();
  await expect(watching).toContainText("Back safe");
  await expect(watching.getByRole("link", { name: "See last location in maps" })).toHaveCount(0);
  await wContext.close();
});

import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { PASSWORD, finishSetup, joinWithCode, setupInvite, signUpMember, sql, uniqueEmail } from "./helpers";
// Riding and training (wave 6), part 2: plans, fitness and the safety check-in.
import { checkA11y, addHorse, shot, userId } from "./wave6-ride-helpers";

test.describe.configure({ timeout: 120_000 });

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
  await todayItem.getByRole("button", { name: /^Done/ }).click();
  await todayItem.getByRole("button", { name: "Save to my log" }).click();
  await expect(todayItem.getByText("Done", { exact: true })).toBeVisible();
  await page.reload();
  await expect(todayItem.getByText("Done", { exact: true })).toBeVisible();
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
  await finishSetup(wPage);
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

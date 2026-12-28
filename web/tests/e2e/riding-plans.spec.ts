import { test, expect, type Page } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
// Riding: exercises, plans for a horse or a rider, check-ins, shared plans, timed sessions and workload.
import { checkA11y, addHorse, userId } from "./wave6-ride-helpers";

test.describe.configure({ timeout: 300_000 });
const SLOW = { timeout: 60_000 };
const tag = () => Math.random().toString(36).slice(2, 7);
// The day it is for a member in the tests' time zone, also in the evening when it is already tomorrow in UTC.
const mondayDay = () => (new Date(new Date().toLocaleString("en-US", { timeZone: "America/Chicago" })).getDay() + 6) % 7;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

async function open(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible(SLOW);
}

test("own exercise, plan from a template for me, check in, undo, share and copy", async ({ page, browser }) => {
  const email = await signUpMember(page, "rplans");
  const me = await userId(email);
  const exercise = `Figure fours ${tag()}`;
  const planName = `Seat work ${tag()}`;

  await open(page, "/ride/exercises", "Exercises");
  await checkA11y(page, "exercises");
  await page.getByText("Add your own").click();
  await page.getByLabel("Name", { exact: true }).fill(exercise);
  await page.getByLabel("Group").selectOption("flatwork");
  await page.getByLabel("How to do it").fill("Slow fours at the walk.");
  await page.getByRole("button", { name: "Add exercise" }).click();
  await expect(page.getByRole("status").filter({ hasText: "is in your exercises" })).toBeVisible(SLOW);
  await page.getByLabel("Search exercises").fill("fours");
  await expect(page.getByText(exercise, { exact: false }).first()).toBeVisible();
  const [own] = await sql<{ is_public: boolean; grp: string }>(`select is_public, detail->>'group' as grp from horsegpt.ride_lists where user_id = $1 and list = 'exercise'`, [me]);
  expect(own).toEqual({ is_public: false, grp: "flatwork" });

  await open(page, "/ride/plans/new", "New training plan");
  await page.getByLabel("Start from a template (optional)").selectOption("rider_seat");
  await expect(page.getByRole("radio", { name: "Me" })).toBeChecked();
  await expect(page.getByLabel("How many weeks")).toHaveValue("6");
  await page.getByLabel("Plan name").fill(planName);
  const today = DAYS[mondayDay()];
  await page.getByLabel(`Add an exercise on ${today}`).selectOption({ label: `${exercise} (10 min)` });
  await page.getByLabel("Or write your own").fill("stretch by the gate");
  await page.getByLabel("Day", { exact: true }).selectOption({ label: today });
  await page.getByRole("button", { name: "Add it" }).click();
  await checkA11y(page, "plan-new");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page).toHaveURL(/\/ride\/plans\/[0-9a-f-]{36}\?made=1/, SLOW);
  const planId = new URL(page.url()).pathname.split("/").pop()!;
  const [plan] = await sql<{ subject: string; animal_id: string | null; weeks: number }>(`select subject, animal_id, weeks from horsegpt.training_plans where id = $1`, [planId]);
  expect(plan).toEqual({ subject: "rider", animal_id: null, weeks: 6 });

  const todays = page.getByRole("list", { name: "This week's plan" }).locator("> li").filter({ hasText: "Today" });
  await expect(todays.getByText("stretch by the gate · 20 min")).toBeVisible(SLOW);
  await todays.getByRole("button", { name: new RegExp(`^Done\\s*: stretch by the gate on ${today}$`) }).click();
  await todays.getByLabel("How did it go? (optional)").selectOption("4");
  await todays.getByLabel("Note (optional)").fill("Felt loose");
  await todays.getByRole("button", { name: "Save to my log" }).click();
  await expect(todays.getByText("Done", { exact: true })).toBeVisible(SLOW);
  const rows = () => sql<{ status: string; what: string; how_it_went: number; notes: string; plan_id: string }>(
    `select c.status, l.what, l.how_it_went, l.notes, l.plan_id from horsegpt.plan_checkins c join horsegpt.training_logs l on l.id = c.log_id where c.plan_id = $1`, [planId]);
  expect(await rows()).toEqual([{ status: "done", what: `stretch by the gate (${planName})`, how_it_went: 4, notes: "Felt loose", plan_id: planId }]);
  await checkA11y(page, "plan-done");

  await todays.getByRole("button", { name: "Undo" }).click();
  await todays.getByRole("button", { name: "Tap again to undo" }).click();
  await expect(todays.getByText("Done", { exact: true })).toHaveCount(0, SLOW);
  expect((await sql(`select 1 from horsegpt.training_logs where rider_id = $1`, [me])).length).toBe(0);
  await todays.getByRole("button", { name: new RegExp(`^Skipped\\s*: stretch by the gate on ${today}$`) }).click();
  await expect(todays.getByText("Skipped", { exact: true })).toBeVisible(SLOW);
  expect(await sql(`select status, log_id from horsegpt.plan_checkins where plan_id = $1`, [planId])).toEqual([{ status: "skipped", log_id: null }]);

  await page.getByLabel("About this plan (optional)").fill("Short rider work.");
  await page.getByRole("button", { name: "Share this plan" }).click();
  await expect(page.getByRole("button", { name: "Stop sharing" })).toBeVisible(SLOW);

  const context = await browser.newContext();
  const other = await context.newPage();
  const otherEmail = await signUpMember(other, "rcopy");
  await addHorse(otherEmail, "Juniper");
  await open(other, `/ride/plans?q=${encodeURIComponent(planName)}`, "Training plans");
  const card = other.getByRole("list", { name: "Shared plans" }).locator("> li").filter({ hasText: planName });
  // A click that lands while the page is still loading is lost: click until it is open.
  await expect(async () => {
    if (!(await card.getByText("Short rider work.").isVisible())) await card.locator("summary").click();
    await expect(card.getByText("Short rider work.")).toBeVisible({ timeout: 2000 });
  }).toPass(SLOW);
  await checkA11y(other, "plan-library");
  await card.getByLabel("Use it for").selectOption({ label: "Juniper" });
  await card.getByRole("button", { name: /^Use this plan/ }).click();
  await expect(other).toHaveURL(/\/ride\/plans\/[0-9a-f-]{36}\?made=1/, SLOW);
  // The other member sees the author's own exercise by name.
  await expect(other.getByText(exercise).first()).toBeVisible(SLOW);
  const [copy] = await sql<{ subject: string; copied_from: string; horse: boolean }>(
    `select subject, copied_from, animal_id is not null as horse from horsegpt.training_plans where user_id = $1`, [await userId(otherEmail)]);
  expect(copy).toEqual({ subject: "horse", copied_from: planId, horse: true });
  await context.close();
});

test("an old plan with a day of 7 and typed words shows on Sunday", async ({ page }) => {
  const email = await signUpMember(page, "rold");
  const [p] = await sql<{ id: string }>(
    `insert into horsegpt.training_plans (user_id, title, weeks, items) values ($1, 'Old plan', 1, $2) returning id`,
    [await userId(email), JSON.stringify([{ day: 7, exercise: "Walk up the lane", minutes: 15 }])]);
  await open(page, `/ride/plans/${p.id}`, "Old plan");
  const sunday = page.getByRole("list", { name: "This week's plan" }).locator("> li").filter({ hasText: "Sunday" });
  await expect(sunday.getByText("Walk up the lane")).toBeVisible();
  await expect(page.getByText("undefined")).toHaveCount(0);
});

test("build, change and remove a timed session, and see the horse's workload", async ({ page }) => {
  const email = await signUpMember(page, "rsess");
  const me = await userId(email);
  const horse = await addHorse(email, "Clover");
  const name = `Hill sets ${tag()}`;
  await open(page, "/ride/sessions", "Timed sessions");
  await checkA11y(page, "sessions");
  const build = page.locator("form").filter({ has: page.getByLabel("Session name") });
  await build.getByLabel("Session name").fill(name);
  await build.getByRole("button", { name: "Add a step" }).click();
  const second = build.getByRole("list", { name: "Steps" }).locator("> li").nth(1);
  await second.getByLabel("Gait").selectOption("trot");
  await second.getByLabel("Minutes").fill("3");
  // By keyboard: move the trot to the top.
  await build.getByRole("button", { name: "Move step 2 up" }).focus();
  await page.keyboard.press("Enter");
  await build.getByRole("button", { name: "Save session" }).click();
  await expect(page.getByRole("list", { name: `${name} steps` })).toBeVisible(SLOW);
  const saved = () => sql<{ steps: unknown }>(`select detail->'steps' as steps from horsegpt.ride_lists where user_id = $1 and list = 'session'`, [me]);
  expect((await saved())[0].steps).toEqual([{ gait: "trot", minutes: 3 }, { gait: "walk", minutes: 5 }]);
  const card = page.getByRole("list", { name: "Sessions", exact: true }).locator("> li").filter({ hasText: name });
  await expect(card.getByRole("link", { name: /Ride this now/ })).toHaveAttribute("href", /\/ride\/track\?session=hill_sets_/);
  await card.locator("summary").click();
  await card.getByRole("button", { name: "Remove step 2" }).click();
  await card.getByRole("button", { name: "Save changes" }).click();
  await expect.poll(async () => (await saved())[0].steps, SLOW).toEqual([{ gait: "trot", minutes: 3 }]);
  await card.getByRole("button", { name: "Remove", exact: true }).click();
  await card.getByRole("button", { name: "Tap again to remove" }).click();
  await expect(card).toHaveCount(0, SLOW);
  expect(await saved()).toEqual([]);

  await sql(`insert into horsegpt.training_logs (rider_id, animal_id, kind, on_date, minutes) values ($1, $2, 'ride', (now() at time zone 'America/Chicago')::date - 1, 45)`, [me, horse]);
  await open(page, "/ride/fitness", "Fitness");
  await expect(page.getByText("Clover: 45 minutes", { exact: false })).toBeVisible();
  await checkA11y(page, "fitness-workload");
});

test("the riding home shows today's planned training and marks it done", async ({ page }) => {
  const email = await signUpMember(page, "rtoday");
  const uid = await userId(email);
  const items = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, exercise: `Lane walk ${DAYS[day]}`, minutes: 20 }));
  await sql(`insert into horsegpt.training_plans (user_id, title, subject, weeks, starts_on, items) values ($1, 'Every day', 'rider', 2, (now() at time zone 'America/Chicago')::date - 3, $2), ($1, 'Paused one', 'rider', 2, (now() at time zone 'America/Chicago')::date - 3, $2)`, [uid, JSON.stringify(items)]);
  await sql(`update horsegpt.training_plans set active = false where user_id = $1 and title = 'Paused one'`, [uid]);
  await open(page, "/ride", "Riding and training");
  const today = page.getByRole("region", { name: "Planned for today" });
  await expect(today.getByRole("listitem")).toHaveCount(1);
  await expect(today.getByRole("link", { name: "Every day" })).toBeVisible();
  await checkA11y(page, "ride-home-planned");
  await today.getByRole("button", { name: /^Done/ }).click();
  await today.getByRole("button", { name: "Save to my log" }).click();
  await expect(today.getByRole("button", { name: "Undo" })).toBeVisible(SLOW);
  expect(await sql(`select 1 from horsegpt.training_logs where rider_id = $1 and what like 'Lane walk%' and minutes = 20`, [uid])).toHaveLength(1);
  await page.getByRole("link", { name: "All riding pages" }).click();
  await expect(page.getByRole("heading", { name: "More riding", level: 1 })).toBeVisible(SLOW);
});

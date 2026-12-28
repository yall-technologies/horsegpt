import { expect, test } from "@playwright/test";
import { signUpMember, sql } from "./helpers";
import { addHorse, checkA11y, userId } from "./wave6-ride-helpers";

// Made-up names only. Every step goes through the screen and is checked against the saved rows.
const SLOW = { timeout: 30_000 };

test("goals from both places in one list, other apps kept apart, duplicates noticed, badges from the database", async ({ page }) => {
  test.setTimeout(240_000);
  const email = await signUpMember(page, "ridegoals");
  const me = await userId(email);
  await addHorse(email, "Tumbleweed");
  await sql(`insert into horsegpt.goals (user_id, title, counts, target, period, source, starts_on) values ($1, 'Practice the pattern (test)', 'times', 3, 'week', 'manual', (now() at time zone 'America/Chicago')::date - 7)`, [me]);
  await page.goto("/ride/goals", SLOW);
  const open = page.getByRole("list", { name: "Open goals" });
  await expect(open.getByRole("listitem").filter({ hasText: "Practice the pattern (test)" })).toBeVisible(SLOW);
  await checkA11y(page, "riding-goals");

  await page.getByLabel("How should it be counted?").selectOption("custom");
  await page.getByRole("textbox", { name: "Your goal" }).fill("Clean the barn");
  await expect(page.getByText("Looks like: Barn and chores.")).toBeVisible();
  await page.getByRole("button", { name: "Set goal" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Goal set: Clean the barn." })).toBeVisible(SLOW);
  const other = page.getByRole("list", { name: "Goals in your other apps" });
  await expect(other).toContainText("Clean the barn");
  await expect(open).not.toContainText("Clean the barn");
  const [saved] = await sql<{ owner_app: string; subject: string; goal_type: string }>(`select owner_app, subject, goal_type from horsegpt.rider_goals where user_id = $1 and title = 'Clean the barn'`, [me]);
  expect(saved).toEqual({ owner_app: "barn", subject: "barn", goal_type: "barn" });

  await page.getByLabel("How should it be counted?").selectOption("custom");
  await page.getByRole("textbox", { name: "Your goal" }).fill("clean my barn!");
  await page.getByRole("button", { name: "Set goal" }).click();
  await expect(page.getByRole("status").filter({ hasText: 'You already have "Clean the barn".' })).toBeVisible(SLOW);
  await expect(page.getByRole("textbox", { name: "Your goal" })).toHaveValue("clean my barn!");
  await page.getByRole("button", { name: "Save it anyway" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Goal set: clean my barn!" })).toBeVisible(SLOW);
  expect(await sql(`select 1 from horsegpt.rider_goals where user_id = $1`, [me])).toHaveLength(2);

  await page.getByLabel("How should it be counted?").selectOption("custom");
  await page.getByRole("textbox", { name: "Your goal" }).fill("Stand quietly at the gate");
  await page.getByLabel("What is it about?").selectOption("__own");
  await page.getByLabel("Your own kind of goal").fill("Gate manners");
  await page.getByRole("button", { name: "Set goal" }).click();
  await expect(open).toContainText("Stand quietly at the gate", SLOW);
  const [own] = await sql<{ goal_type: string }>(`select goal_type from horsegpt.rider_goals where user_id = $1 and title = 'Stand quietly at the gate'`, [me]);
  expect(own.goal_type).toBe("gate_manners");

  // The older kind: one tap logs it, then done, back again, and removed.
  const older = open.getByRole("listitem").filter({ hasText: "Practice the pattern (test)" });
  await older.getByRole("button", { name: "Log today" }).click();
  await expect(older).toContainText("1 of 3 this week", SLOW);
  expect(await sql(`select 1 from horsegpt.goal_logs where user_id = $1`, [me])).toHaveLength(1);
  await older.getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByRole("list", { name: "Goals done" })).toContainText("Practice the pattern (test)", SLOW);
  expect(await sql(`select 1 from horsegpt.goals where user_id = $1 and done_at is not null`, [me])).toHaveLength(1);
  const badges = page.getByRole("list", { name: "Badges" });
  await expect(badges.getByRole("listitem").filter({ hasText: "Goal met" })).toContainText("Earned");
  await page.getByRole("list", { name: "Goals done" }).getByRole("button", { name: "Not done yet" }).click();
  await expect(older).toBeVisible(SLOW);
  await older.getByRole("button", { name: "Remove" }).click();
  await older.getByRole("button", { name: "Tap again to remove" }).click();
  await expect(older).toHaveCount(0, SLOW);
  expect(await sql(`select 1 from horsegpt.goals where user_id = $1`, [me])).toHaveLength(0);

  // /goals still shows the ones set here.
  await page.goto("/goals", SLOW);
  await expect(page.getByRole("link", { name: "Stand quietly at the gate" })).toBeVisible(SLOW);
});

test("badges, rest-day streak, records, pinned charts and the year, from saved rides", async ({ page }) => {
  test.setTimeout(240_000);
  const email = await signUpMember(page, "ridesum");
  const me = await userId(email);
  const horse = await addHorse(email, "Tumbleweed");
  await page.goto("/ride/summary", SLOW);
  await expect(page.getByRole("heading", { name: "No rides to add up yet" })).toBeVisible(SLOW);
  // Ten rides, every other day: a streak with rest days, never two days in a row.
  await sql(`insert into horsegpt.training_logs (rider_id, animal_id, kind, on_date, minutes, distance_m)
    select $1, $2, 'ride', (now() at time zone 'America/Chicago')::date - (n * 2), 30 + n, 3000 + n * 100 from generate_series(0, 9) n`, [me, horse]);
  await sql(`insert into horsegpt.ride_prefs (user_id, rest_days) values ($1, 4)`, [me]);

  await page.goto("/ride/goals", SLOW);
  await expect(page.getByText("You can take up to 4 days off in any 7 and keep your streak.")).toBeVisible(SLOW);
  await expect(page.getByText("19 days", { exact: true }).first()).toBeVisible();
  const badges = page.getByRole("list", { name: "Badges" });
  await expect(badges.getByRole("listitem").filter({ hasText: "10 rides" })).toContainText("Earned");
  await expect(badges.getByRole("listitem").filter({ hasText: "10 rides" })).toContainText("New");
  await page.reload(SLOW);
  await expect(badges.getByRole("listitem").filter({ hasText: "10 rides" })).toContainText("New", SLOW);
  await expect(badges.getByRole("listitem").filter({ hasText: "50 rides" })).toContainText("So far: 10 of 50.");
  await expect(badges.getByRole("listitem").filter({ hasText: "3 days in a row" })).toContainText("So far: 1 of 3.");
  await expect(page.getByText("100 points")).toBeVisible();
  expect((await sql(`select 1 from horsegpt.ride_awards where user_id = $1 and badge = 'ten'`, [me])).length).toBe(1);

  await page.goto("/ride/progress", SLOW);
  const records = page.getByRole("list", { name: "Personal records" });
  await expect(records.getByRole("link").filter({ hasText: "Longest ride" })).toBeVisible(SLOW);
  const [far] = await sql<{ id: string }>(`select id from horsegpt.training_logs where rider_id = $1 order by distance_m desc limit 1`, [me]);
  await expect(records.getByRole("link").filter({ hasText: "Longest ride" })).toHaveAttribute("href", `/ride/${far.id}`);
  await page.getByRole("button", { name: "Show first: Distance a week (mi)" }).click();
  await expect(page.getByRole("list", { name: "Weekly charts" }).getByRole("listitem").first()).toContainText("Pinned to the front.", SLOW);
  const [prefs] = await sql<{ pins: string[] }>(`select pins from horsegpt.ride_prefs where user_id = $1`, [me]);
  expect(prefs.pins).toEqual(["chart_distance"]);
  await checkA11y(page, "riding-progress");

  await page.goto("/ride/summary", SLOW);
  await expect(page.getByRole("heading", { name: "This week and last week" })).toBeVisible(SLOW);
  await expect(page.getByRole("list", { name: "Horses you rode" })).toContainText("Tumbleweed");
  await expect(page.getByRole("list", { name: "Horses you rode" })).toContainText("100% of your time");
  await expect(page.getByRole("list", { name: "Badges earned" })).toContainText("10 rides");
  await checkA11y(page, "riding-summary");

  await page.goto("/ride", SLOW);
  await expect(page.getByText("You can take up to 4 days off in any 7 and keep your streak.")).toBeVisible(SLOW);
});

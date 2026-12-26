import type { Page } from "@playwright/test";
import { test, expect, SEED_MEMBER, checkA11y } from "./member";
import { sql, uniqueEmail } from "../helpers";

// Flow: one date from start to finish. Add it on Today, tick it off, undo, change it, move it, remove it; clear a
// missed chore in one tap; find a date by words; and set quiet hours.
const name = (what: string) => `${what} ${uniqueEmail("x").slice(2, 10)}`;
const me = async () => (await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]))[0]!.id;
const said = (page: Page) => page.getByRole("status").filter({ hasText: /\S/ }).filter({ visible: true });
const make = async (title: string, daysAgo: number, freq = "none") => (await sql<{ id: string }>(`insert into horsegpt.calendar_events (created_by, area_code, kind, title, starts_at, all_day, tz, repeat_freq, visibility)
  values ($1, 'calendar', 'reminder', $2, ((now() at time zone 'America/Chicago')::date - $3::int + time '12:00') at time zone 'America/Chicago', true, 'America/Chicago', $4, 'shared') returning id`, [await me(), title, daysAgo, freq]))[0]!.id;

test("add a farrier visit on Today, tick it off, and take it back", async ({ page }) => {
  const title = name("Trim");
  await page.goto("/today");
  await page.getByRole("button", { name: "Add a date" }).click();
  const form = page.getByRole("dialog", { name: "Add a date" });
  await form.getByLabel("What is it").fill(title);
  await form.getByRole("checkbox", { name: new RegExp(`^${SEED_MEMBER.barnName}\\b`) }).first().check();
  await form.getByLabel("Area").selectOption("farrier");
  await checkA11y(page, "today-add-date");
  await form.getByRole("button", { name: "Save date" }).click();
  await expect(said(page)).toContainText(`Saved: ${title}`);
  const row = page.getByRole("region", { name: "Due today" }).getByRole("listitem").filter({ hasText: title });
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: new RegExp(`^Done\\s?: ${title}`) }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(said(page)).toContainText("back on your list");
  await expect(row).toBeVisible();
  await checkA11y(page, "today");
});

test("a date's own page: change it, move it, mark it done with a note, remove it and put it back", async ({ page }) => {
  const title = name("Vet recheck"), id = await make(title, 0);
  await page.goto("/calendar?view=day");
  await page.getByRole("link", { name: title }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/calendar/${id}`));
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await checkA11y(page, "calendar-item");

  await page.getByRole("button", { name: "Change", exact: true }).click();
  await page.getByRole("dialog").getByLabel("Notes (optional)").fill("Bring the x-rays");
  await page.getByRole("dialog").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Bring the x-rays")).toBeVisible();

  await page.getByRole("button", { name: "Move", exact: true }).click();
  const [{ d }] = await sql<{ d: string }>("select to_char((now() at time zone 'America/Chicago')::date + 1, 'YYYY-MM-DD') as d");
  await page.getByRole("dialog").getByLabel("New day").fill(d);
  await page.getByRole("dialog").getByRole("button", { name: "Move it" }).click();
  await expect(page.getByText("Tomorrow", { exact: false }).filter({ visible: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Mark done" }).click();
  await page.getByRole("dialog").getByLabel("Note (optional)").fill("Sound at the trot");
  await page.getByRole("dialog").getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByText("Sound at the trot").first()).toBeVisible();
  await page.getByRole("button", { name: "Not done after all" }).click();
  await expect(page.getByRole("button", { name: "Mark done" })).toBeVisible();

  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove it" }).click();
  await page.getByRole("button", { name: "Put it back" }).click();
  await expect(page.getByRole("button", { name: "Mark done" })).toBeVisible();
});

test("a chore missed for days is one line, cleared in one tap", async ({ page }) => {
  const title = name("Check the fence"), id = await make(title, 5, "daily");
  await page.goto("/today");
  const row = page.getByRole("region", { name: "Overdue" }).getByRole("listitem").filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("missed 5 times");
  await row.getByRole("button", { name: /^Clear missed/ }).click();
  await expect(said(page)).toContainText("Cleared 5 missed days");
  await expect(row).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Due today" }).getByRole("link", { name: title })).toBeVisible();
  await sql("update horsegpt.calendar_events set status = 'cancelled' where id = $1", [id]);
});

test("find a date by a word in it", async ({ page }) => {
  const title = name("Hock x-ray");
  await make(title, 40);
  await page.goto("/calendar");
  await page.getByRole("searchbox", { name: "Search your dates" }).fill(title.slice(5));
  await page.getByRole("main").getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
  await checkA11y(page, "calendar-search");
});

test("an alert that went off can wait, without moving the date", async ({ page }) => {
  const title = name("Order hay"), id = await make(title, 0);
  await sql(`insert into horsegpt.care_notifications (user_id, kind, channel, event_id, occurs_at, title, due_at, status, marked_due_at)
    select created_by, 'care_due', 'app', id, starts_at, title, now() - interval '5 minutes', 'due', now() from horsegpt.calendar_events where id = $1`, [id]);
  await page.goto("/reminders");
  const row = page.getByRole("region", { name: "Reminders that went off" }).getByRole("listitem").filter({ hasText: title });
  await row.getByLabel(`Remind me again: ${title}`).selectOption("tomorrow");
  await row.getByRole("button", { name: "Snooze" }).click();
  await expect(row).toHaveCount(0);
  const [e] = await sql<{ same: boolean }>("select starts_at::date <= current_date + 1 and status = 'open' as same from horsegpt.calendar_events where id = $1", [id]);
  expect(e!.same).toBe(true);
});

test("quiet hours save and show on Reminders", async ({ page }) => {
  await page.goto("/notifications/settings");
  await page.getByLabel("Hold my alerts at night").check();
  await page.getByLabel("Quiet from").fill("21:30");
  await page.getByRole("button", { name: "Save times" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await checkA11y(page, "alert-times");
  await page.goto("/reminders");
  await expect(page.getByText(/9:30 PM/)).toBeVisible();
});

test("the month opens on a phone too: a day with something on it opens that day", async ({ page }, info) => {
  const title = name("Water tank");
  await make(title, 0);
  await page.goto("/calendar?view=month");
  if (info.project.name === "phone") {
    const pick = page.getByRole("navigation", { name: "Pick a day" });
    await expect.poll(() => pick.getByRole("link").count()).toBeGreaterThanOrEqual(35);
    await checkA11y(page, "calendar-month");
    await pick.getByRole("link", { name: /, today, \d+ items?$/ }).click();
  } else await page.getByRole("table").getByRole("link", { name: /^Open / }).and(page.locator("[aria-label]")).filter({ has: page.locator(".bg-teal") }).click();
  await expect(page).toHaveURL(/view=day/);
  await expect(page.getByRole("link", { name: title }).filter({ visible: true })).toBeVisible();
});

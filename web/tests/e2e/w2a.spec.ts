import { test, expect, type Browser, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql, uniqueEmail } from "./helpers";

// Wave 2 group a: barn team and invites, assigned chores, reminders, and the phone calendar link.
// In CI each test signs up real members on the local Supabase and sets up the barn straight in the test database.
// Locally the same steps run against the dev stand-in: MOCK_SUPABASE=http://localhost:55600 BASE_URL=http://localhost:55601 npx playwright test w2a.spec.ts
// (scripts/mock-w2a.mjs holds a sample barn; the one sample member is its owner).
const MOCK = process.env.MOCK_SUPABASE;

async function asMock(page: Page) {
  const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  const base = test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";
  await page.context().addCookies([{ name: c.name, value: c.value, url: base }, { name: "tz", value: "America/Chicago", url: base }]);
}

/** The signed-in barn owner, with a barn of their own. */
async function owner(page: Page, tag: string) {
  if (MOCK) { await fetch(`${MOCK}/__w2a?mode=normal&as=owner`); await asMock(page); return { email: "sample.rider@example.test" }; }
  const email = await signUpMember(page, tag);
  await sql(`insert into horsegpt.profiles (kind, slug, name, owner_id) select 'farm', $2, 'Cedar Draw Sample', id from auth.users where email = $1`, [email, `w2a-${tag}-${Date.now()}`]);
  return { email };
}

async function newMember(browser: Browser, tag: string) {
  const context = await browser.newContext(test.info().project.use);
  const page = await context.newPage();
  const email = MOCK ? "sample.helper@example.test" : await signUpMember(page, tag);
  if (MOCK) await asMock(page);
  return { context, page, email };
}

test("team: invite someone, they accept from the link, change their role, remove them", async ({ page, browser }) => {
  await owner(page, "w2a-team");
  const invitee = await newMember(browser, "w2a-invitee");
  await page.goto("/barn/team");
  await expect(page.getByRole("heading", { name: /Cedar Draw.*:/ })).toBeVisible();
  await checkA11y(page, "barn-team");
  await page.getByLabel("Their email").fill(invitee.email);
  await page.getByLabel("Role").selectOption("staff");
  await page.getByRole("button", { name: "Make invite link" }).click();
  const link = page.getByLabel("Invite link");
  await expect(link).toBeVisible();
  const url = await link.inputValue();
  expect(url).toMatch(/\/barn\/join\/[A-Za-z0-9_-]{16,40}$/);
  // The invited person opens the link and joins.
  await invitee.page.goto(new URL(url).pathname);
  await expect(invitee.page.getByRole("heading", { name: /invited you to/ })).toBeVisible();
  await checkA11y(invitee.page, "barn-join");
  await invitee.page.getByRole("button", { name: "Join the team" }).click();
  await expect(invitee.page.getByText("You're on the team.")).toBeVisible();
  // The same link does not work twice.
  await invitee.page.reload();
  await expect(invitee.page.getByText(/already used|isn't for the email/)).toBeVisible();
  // The owner sees the new person and changes, then removes them.
  await page.goto("/barn/team");
  await expect(page.getByRole("heading", { name: /Cedar Draw.*: (3|4|2) people/ })).toBeVisible();
  const card = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Change / }) }).last();
  await card.getByRole("button", { name: /^Change / }).click();
  const edit = page.locator("form", { has: page.getByRole("button", { name: "Save changes" }) });
  await edit.getByLabel("Role").selectOption("trainer");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved changes.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Trainer", { exact: true }).filter({ visible: true }).last()).toBeVisible();
  const count = await page.getByRole("button", { name: /^Change / }).count();
  const again = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Change / }) }).last();
  await again.getByRole("button", { name: /^Change / }).click();
  await page.getByRole("button", { name: "Remove from team" }).click();
  await page.getByRole("button", { name: /^Tap again to remove/ }).click();
  await expect(page.getByRole("button", { name: /^Change / })).toHaveCount(count - 1);
  await invitee.context.close();
});

test("chores: assign a chore, see it under Assigned to me, mark it done", async ({ page }) => {
  await owner(page, "w2a-chore");
  await page.goto("/barn/team?tab=chores");
  await checkA11y(page, "barn-chores");
  const title = `Evening feed test ${Date.now() % 100000}`;
  await page.getByLabel("Chore", { exact: true }).fill(title);
  await page.getByRole("checkbox", { name: /\(you\)/ }).check();
  await page.getByRole("button", { name: "Add chore" }).click();
  await expect(page.getByText(/^Added ".*" and assigned it to 1 person\.$/)).toBeVisible();
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(row).toContainText("For: You");
  await page.getByRole("link", { name: "Assigned to me" }).click();
  await expect(page).toHaveURL(/tab=mine/);
  const mine = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) });
  await expect(mine).toBeVisible();
  await checkA11y(page, "assigned-to-me");
  // It is on the shared calendar too.
  await page.goto("/calendar?view=list");
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
  await page.goto("/barn/team?tab=mine");
  await page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) }).getByRole("button", { name: `Mark done: ${title}` }).click();
  await expect(page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: title }) }).getByText("Done", { exact: true })).toBeVisible();
});

test("reminders: set one on a date, see it when due, dismiss it", async ({ page }) => {
  const { email } = await owner(page, "w2a-rem");
  let label = /Drag the arena/;
  if (!MOCK) {
    await sql(`insert into horsegpt.calendar_events (created_by, area_code, title, starts_at, all_day, tz)
               select id, 'calendar', 'Reminder test date', now() + interval '30 minutes', false, 'UTC' from auth.users where email = $1`, [email]);
    label = /Reminder test date/;
  }
  await page.goto("/reminders");
  await checkA11y(page, "reminders");
  const pick = page.getByLabel("Which date");
  const opt = pick.locator("option").filter({ hasText: label }).first();
  await pick.selectOption({ value: (await opt.getAttribute("value"))! });
  await page.getByLabel("Remind me", { exact: true }).selectOption("hour");
  await page.getByRole("button", { name: "Set reminder" }).click();
  await expect(page.getByText("Reminder set.")).toBeVisible();
  // The database job (every 5 minutes) turns it into a due reminder; the test runs it once.
  if (!MOCK) await sql(`select horsegpt.care_tick()`);
  await page.reload();
  const due = page.getByRole("listitem").filter({ hasText: label }).filter({ has: page.getByRole("button", { name: /^Dismiss:/ }) });
  await expect(due.first()).toBeVisible();
  const before = await page.getByRole("button", { name: /^Dismiss:/ }).count();
  await due.first().getByRole("button", { name: /^Dismiss:/ }).click();
  await expect(page.getByRole("button", { name: /^Dismiss:/ })).toHaveCount(before - 1);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Dismiss:/ })).toHaveCount(before - 1);
});

test("calendar link: turn it on, copy it, see the steps, turn it off", async ({ page }) => {
  await owner(page, "w2a-feed");
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Phone calendar link" })).toBeVisible();
  await page.getByRole("button", { name: "Turn on calendar link" }).click();
  const link = page.getByLabel("Your calendar link", { exact: true });
  await expect(link).toBeVisible();
  expect(await link.inputValue()).toMatch(/\/functions\/v1\/calendar-feed\?token=[A-Za-z0-9_-]{16,}$/);
  await page.getByRole("button", { name: "Copy" }).click();
  await page.getByText("How to add it to Google Calendar").click();
  await expect(page.getByText("From URL")).toBeVisible();
  await page.getByText("How to add it to Apple Calendar").click();
  await expect(page.getByText(/Add Subscribed Calendar/)).toBeVisible();
  await checkA11y(page, "settings-calendar-link");
  await page.reload();
  const list = page.getByRole("list", { name: "Active calendar links" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await list.getByRole("button", { name: /^Turn off/ }).click();
  await page.getByRole("button", { name: /^Tap again/ }).click();
  await expect(page.getByText(/Calendar link turned off/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("list", { name: "Active calendar links" })).toHaveCount(0);
});
void uniqueEmail;

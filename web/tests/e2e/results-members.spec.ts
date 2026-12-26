import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// What a member adds around published results: right or wrong, their own notes, a season, and follows (made-up names).
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
const HORSE = "/results/horse/barrel/sample%20quick%20dash";
const idOf = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;

async function openRun(page: Page) {
  await page.goto("/results/event/barrel/962");
  await page.getByRole("link", { name: "About this run" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: /1st, TESSA QUILLAN/ })).toBeVisible();
}

test.beforeEach(async () => { await sql(`delete from horsegpt.result_votes`); await sql(`delete from horsegpt.result_favorites`); });

test("a run has its own page: mark it right or wrong, pick it, and keep my own notes", async ({ page }) => {
  await signUpMember(page, "run-page");
  await openRun(page);
  await page.getByRole("button", { name: "It's wrong" }).click();
  await expect(page.getByText("A member says this is wrong")).toBeVisible();
  await expect(page.getByRole("button", { name: "Take my mark back" })).toBeVisible();
  await page.getByRole("button", { name: "It's right" }).click();
  await expect(page.getByText("As published", { exact: true })).toBeVisible(); // two members are needed before it says confirmed
  await expect(page.getByTestId("vote-counts")).toContainText("right: 1");
  await page.getByRole("button", { name: "Pick this run" }).click();
  await expect(page.getByTestId("pick-count")).toHaveText("1");
  await page.getByLabel("Entry fee in dollars").fill("seventy");
  await page.getByRole("button", { name: "Save my notes" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Write the entry fee as a number" })).toBeVisible();
  await page.getByLabel("Entry fee in dollars").fill("75.50");
  await page.getByRole("textbox", { name: "Note", exact: true }).fill("Deep ground");
  await page.getByRole("button", { name: "Save my notes" }).click();
  await expect(page.getByText("Saved. Only you can see this.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Entry fee in dollars")).toHaveValue("75.50");
  await fits(page);
  await checkA11y(page, "one run");
  await page.getByRole("button", { name: "Report what's wrong" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("two members confirm a result, and a made-up address opens nothing", async ({ page }) => {
  const email = await signUpMember(page, "run-confirm");
  await openRun(page);
  const me = await idOf(email);
  await page.getByRole("button", { name: "It's right" }).click();
  await expect(page.getByTestId("vote-counts")).toContainText("right: 1");
  await sql(`insert into horsegpt.result_votes (user_id, run_key, says) select a.user_id, v.run_key, 'right' from horsegpt.result_votes v, horsegpt.accounts a where a.user_id <> $1 limit 1`, [me]);
  await page.reload();
  await expect(page.getByText("Confirmed by members")).toBeVisible();
  await page.goto("/results/run/not-a-run");
  await expect(page.getByText("We can't find this run")).toBeVisible();
});

test("my season adds up my claimed page's runs and sets my fees against them", async ({ page }) => {
  const email = await signUpMember(page, "run-season");
  await page.goto("/results/season");
  await expect(page.getByText("Show us which runs are yours")).toBeVisible();
  const me = await idOf(email);
  await sql(`delete from horsegpt.registry_links where slug = 'c0ffee000010'`);
  await sql(`insert into horsegpt.registry_links (kind, slug, page_name, user_id, role) values ('person', 'c0ffee000010', 'Sample Rider', $1, 'self')`, [me]);
  await openRun(page);
  await page.getByLabel("Entry fee in dollars").fill("60");
  await page.getByRole("button", { name: "Save my notes" }).click();
  await expect(page.getByText("Saved. Only you can see this.")).toBeVisible();
  await page.goto("/results/season?by=calendar&year=2024");
  const figure = (label: string) => page.getByText(label, { exact: true }).locator("..");
  await expect(figure("Money counted")).toContainText("$765");
  await expect(figure("Runs")).toContainText("1");
  await fits(page);
  await checkA11y(page, "my season");
  await sql(`delete from horsegpt.registry_links where slug = 'c0ffee000010'`);
});

test("follow a horse: nothing is new at first, a run that comes in later is, until I mark it seen", async ({ page }) => {
  const email = await signUpMember(page, "run-follow");
  await page.goto(HORSE);
  await page.getByRole("button", { name: "Follow results" }).click();
  await expect(page.getByRole("button", { name: "Stop following" })).toBeVisible();
  await page.goto("/results/following");
  const row = page.getByTestId("followed").getByRole("listitem").first();
  await expect(row).toContainText("Last result:");
  await expect(row.getByText(/\d new/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Stop alerts" })).toHaveCount(0); // hidden until alerts really go out
  await sql(`update horsegpt.result_follows set seen_keys = seen_keys[2:] where user_id = $1`, [await idOf(email)]);
  await page.reload();
  await expect(row.getByText("1 new")).toBeVisible();
  await fits(page);
  await checkA11y(page, "following");
  await row.getByRole("button", { name: "Mark as seen" }).click();
  await expect(row.getByText("1 new")).toHaveCount(0);
  await row.getByRole("button", { name: "Stop following" }).click();
  await expect(page.getByText("You don't follow any results yet")).toBeVisible();
});

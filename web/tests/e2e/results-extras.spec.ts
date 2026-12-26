import { expect, test, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Standings with the finals line and moves, source freshness, a chance of a check, and the question of the day (made-up names).
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

test("a finals board says how far everybody is from the line, and who moved", async ({ page }) => {
  await sql(`delete from horsegpt.standing_days`);
  await sql(`insert into horsegpt.standing_days (board, season, taken_on, ranks) values ('wpra_barrels', 2026, current_date - 10, '{"sample rider 1": 4, "sample rider 2": 1}')`);
  await signUpMember(page, "extras-board");
  await page.goto("/standings?board=wpra_barrels&season=2026");
  const row = (n: number) => page.getByRole("listitem").filter({ has: page.getByText(`Sample Rider ${n}`, { exact: true }) }).getByTestId("standing-extra");
  await expect(row(1)).toContainText("Up 3");
  await expect(row(2)).toContainText("Down 1");
  await expect(row(15)).toContainText("$1,000 ahead of #16");
  await expect(row(18)).toContainText("$3,000 behind #15");
  await fits(page);
  await checkA11y(page, "finals board");
  await expect.poll(async () => (await sql(`select 1 from horsegpt.standing_days where taken_on >= current_date - 1`)).length).toBe(1); // today's order is kept
  await page.goto("/results/disciplines");
  await expect(page.getByTestId("freshness").getByRole("listitem").filter({ hasText: "PRCA rodeos" })).toContainText("Quiet");
  await expect(page.getByTestId("freshness").getByRole("listitem").filter({ hasText: "Barrel races" })).not.toContainText("Quiet");
});

test("a chance of a check looks back at one arena, and says so when there are too few runs", async ({ page }) => {
  await signUpMember(page, "extras-chance");
  await page.goto("/results/events/venue/Sample%20Arena");
  await expect(page.getByTestId("place-best")).toContainText("14.873 s");
  await page.getByRole("link", { name: "Would I get a check here?" }).click();
  await page.getByRole("searchbox", { name: "Which horse or rider?" }).fill("sample q");
  await page.getByTestId("name-hits").getByRole("link").first().click();
  await expect(page.getByText("Not enough runs to go by")).toBeVisible();
  await page.goto("/results/chances?a=horse:barrel:sample%20regular&at=venue:Sample%20Arena"); // six timed runs, one at the winning time
  await expect(page.getByTestId("chance-all")).toHaveText("17%");
  await fits(page);
  await checkA11y(page, "chance of a check");
});

test("the question of the day is answered once, and only then shows the winning time", async ({ page }) => {
  await signUpMember(page, "extras-question");
  await page.goto("/results/question");
  await expect(page.getByRole("heading", { level: 2, name: /What time won/ })).toBeVisible();
  await expect(page.getByText("The winning time")).toHaveCount(0);
  await checkA11y(page, "question open");
  await page.getByRole("button", { name: "That's my pick" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Pick a time first." })).toBeVisible();
  await page.getByRole("radio").nth(1).check();
  await page.getByRole("button", { name: "That's my pick" }).click();
  await expect(page.getByText("The winning time")).toBeVisible();
  await expect(page.getByRole("button", { name: "That's my pick" })).toHaveCount(0);
  await fits(page);
  await checkA11y(page, "question answered");
});

test("a shared results link asks for an account, until an admin opens these pages to everyone", async ({ browser }) => {
  test.slow(); // a switch is read again within 15 seconds
  const page = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  const open = (on: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = 'results_public_pages'`, [on]);
  await page.goto("/results/event/barrel/962");
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  await open(true);
  try {
    await expect(async () => { await page.goto("/results/event/barrel/962"); await expect(page.getByTestId("open-rows")).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 40_000 });
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
    await fits(page);
    await checkA11y(page, "open results page");
    await page.getByTestId("open-rows").getByRole("link", { name: "TESSA QUILLAN" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "TESSA QUILLAN" })).toBeVisible();
    const picture = (at: string) => page.request.get(`/results/picture/${at}`, { maxRedirects: 0 });
    expect((await picture("event/barrel/962")).headers()["content-type"]).toBe("image/png");
    expect((await picture("run/abc")).status()).not.toBe(200); // a run's picture stays for members
    await page.goto("/results/season"); // a member's own page stays closed
    await expect(page).toHaveURL(/\/sign-in\?next=/);
  } finally { await open(false); }
});

test("leaders and its tab stay hidden until an admin turns them on, then a leader opens their page", async ({ page }) => {
  test.slow(); // a switch is read again within 15 seconds
  const on = (v: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = 'results_leaders'`, [v]);
  await signUpMember(page, "extras-leaders");
  await page.goto("/results/leaders");
  await expect(page.getByText("This is switched off right now")).toBeVisible();
  await expect(page.getByRole("link", { name: "Leaders", exact: true })).toHaveCount(0);
  await on(true);
  try {
    await expect(async () => { await page.reload(); await expect(page.getByTestId("leaders").getByRole("listitem")).toHaveCount(12, { timeout: 1500 }); }).toPass({ timeout: 40_000 });
    await expect(page.getByTestId("leaders").getByRole("listitem").first()).toContainText("$120,000");
    await expect(page.getByTestId("leaders").getByRole("listitem").last()).toContainText("10"); // three share tenth
    await expect(page.getByRole("link", { name: "Leaders", exact: true })).toBeInViewport({ ratio: 0.95 }); // the open tab is in sight on a phone too
    await page.getByLabel("Who").selectOption("horse");
    await page.getByLabel("Most").selectOption("runs");
    await page.getByRole("button", { name: "Show", exact: true }).click();
    await expect(page.getByTestId("leaders").getByRole("listitem").first()).toContainText("Sample horse 1");
    await fits(page);
    await checkA11y(page, "leaders");
    await page.goto("/results/leaders?who=sire&years=5");
    await expect(page.getByTestId("leaders-cover")).toContainText("65%"); // most lines name no sire, and the page says so
    await expect(page.getByLabel("When")).toHaveValue("5");
    await page.goto("/results/events/venue/Sample%20Arena");
    await expect(page.getByRole("heading", { name: "Riders who run here most" })).toBeVisible();
    await expect(page.getByTestId("arena-most").getByRole("listitem")).toHaveCount(6);
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await expect(page.getByRole("button", { name: "Stop following" })).toBeVisible();
    await fits(page);
    await checkA11y(page, "an arena");
  } finally { await on(false); }
});

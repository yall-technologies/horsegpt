import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Wave 3, results area: published results search, horse/rider/event pages, standings, coverage, race records and sales,
// sire offspring, and incentive programs with the member nominating their own horse. Results lookups are answered by
// scripts/mock-services.mjs from tests/fixtures/results-read.json (published shapes, made-up names).

async function addHorse(email: string, name: string) {
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = lower($1)`, [email]);
  await sql(`insert into horsegpt.animals (owner_id, name) values ($1, $2)`, [u.id, name]);
}

async function noHorizontalScroll(page: Page) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(w).toBeLessThanOrEqual(1);
}

test.describe("Wave 3: published results", () => {
  test("View results and standings: search a horse, open its history, then the event", async ({ page }) => {
    await signUpMember(page, "res-find");
    await page.goto("/results");
    await page.getByRole("link", { name: "Find results" }).click();
    await expect(page).toHaveURL(/\/results\/find$/);
    await checkA11y(page, "find (empty)");
    await page.getByLabel("Horse or rider name").fill("sample q");
    const hit = page.getByRole("link", { name: /SAMPLE QUICK DASH.*Barrel racing.*217 class results/ }); // the horse's own page is listed above it
    await expect(hit).toBeVisible();
    await checkA11y(page, "find (hits)");
    await hit.click();

    await expect(page.getByRole("heading", { level: 1, name: "SAMPLE QUICK DASH" })).toBeVisible();
    await expect(page.getByText("Money counted", { exact: true })).toBeVisible();
    await expect(page.getByText("$982", { exact: true })).toBeVisible();
    await expect(page.getByText("13.922 s").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Money by year" })).toBeVisible();
    // Points and qualification: the boards this horse is on.
    await expect(page.getByRole("heading", { name: "Standings and qualifying" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Barrel horses.*2024 season/ })).toBeVisible();
    // Incentive payouts and a source link on each result.
    await expect(page.getByRole("heading", { name: "Incentive and futurity payouts" })).toBeVisible();
    await expect(page.getByText("$5,000")).toBeVisible();
    await expect(page.getByRole("link", { name: /^SGP/ }).first()).toHaveAttribute("href", /sgpevents\.net/);
    await expect(page.getByRole("link", { name: "TESSA QUILLAN" }).first()).toBeVisible();
    await noHorizontalScroll(page);
    await checkA11y(page, "horse history");

    await page.getByRole("link", { name: "Barrel Race - Open 4D", exact: true }).click(); // the line in the list; Recent form links there too
    await expect(page.getByRole("heading", { level: 1, name: "SGP Barrel Race" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Barrel Race - Open 4D/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Barrel Race - Senior 3D/ })).toBeVisible();
    await expect(page.getByText("$562").first()).toBeVisible();
    await checkA11y(page, "event");
    await page.getByRole("link", { name: "TESSA QUILLAN" }).first().click();
    await expect(page.getByRole("heading", { level: 1, name: "TESSA QUILLAN" })).toBeVisible();
  });

  test("A show with thousands of runs: every division opens whole", async ({ page }) => {
    await signUpMember(page, "res-long");
    await page.goto("/results/event/barrel/long-sample");
    await expect(page.getByRole("heading", { level: 1, name: "Sample Long Show" })).toBeVisible();
    await expect(page.getByText("2,101 runs. Pick a class to see all of its runs.")).toBeVisible();
    const runs = page.locator("#runs li");
    await expect(runs).toHaveCount(1050);
    await noHorizontalScroll(page);
    await checkA11y(page, "long event");
    await expect(page.getByText("Not given by any source we hold: entry fee, payout.")).toBeVisible();
    await expect(page.getByText("$500")).toBeVisible();
    await expect(page.getByText("The same run also counted in Sample Youth")).toBeVisible();
    await page.getByRole("link", { name: "Sample Open · 2D" }).click();
    await expect(page.getByRole("heading", { level: 2, name: /Sample Open · 2D/ })).toBeVisible();
    await expect(runs).toHaveCount(1051);
    await expect(page.getByText("SAMPLE 2D MOUNT 1051")).toBeAttached();
  });

  test("Rider page from PRCA results", async ({ page }) => {
    await signUpMember(page, "res-rider");
    await page.goto("/results/find?q=R.J.");
    await page.getByRole("link", { name: /R\.J\. Testa/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "R.J. Testa" })).toBeVisible();
    await expect(page.getByText("Rider · PRCA")).toBeVisible();
    await expect(page.getByText("85.5 pts").first()).toBeVisible();
    await expect(page.getByText("$1,200").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "PRCA rodeo 13855", exact: true })).toHaveAttribute("href", "/results/event/prca/13855");
    await checkA11y(page, "rider");
  });

  test("Standings: board switch, money note, rows link to the horse", async ({ page }) => {
    await signUpMember(page, "res-stand");
    await page.goto("/standings");
    await expect(page.getByRole("heading", { name: "Barrel horses, 2025" })).toBeVisible();
    await expect(page.getByText(/A run listed by two sources counts once/)).toBeVisible();
    await expect(page.getByRole("link", { name: /SAMPLE QUICK DASH/ })).toBeVisible();
    await checkA11y(page, "standings");
    await page.getByLabel("Board", { exact: true }).selectOption("eq_reining");
    await page.getByRole("button", { name: "Show", exact: true }).click(); // not the menu's "Show all places"
    await expect(page.getByRole("heading", { name: "Reining, 2025" })).toBeVisible();
    await expect(page.getByText(/Money won per horse in reining/)).toBeVisible();
    await expect(page.getByText("No standings for 2025 yet")).toBeVisible();
    await page.getByLabel("Board", { exact: true }).selectOption("barrel_horses");
    await page.getByRole("button", { name: "Show", exact: true }).click();
    await page.getByLabel("Season", { exact: true }).selectOption("2023");
    await page.getByRole("button", { name: "Show", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Barrel horses, 2023" })).toBeVisible();
    await page.getByRole("link", { name: /SAMPLE QUICK DASH/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "SAMPLE QUICK DASH" })).toBeVisible();
  });

  test("Coverage: every discipline, including ones with no results yet", async ({ page }) => {
    await signUpMember(page, "res-disc");
    await page.goto("/results/disciplines");
    await expect(page.getByText("Reined cow horse")).toBeVisible();
    await expect(page.getByText("751,869 results")).toBeVisible();
    await expect(page.getByText("Polo")).toBeVisible();
    await expect(page.getByText("No results yet", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Standings for Reining" })).toHaveAttribute("href", "/standings?board=eq_reining");
    await checkA11y(page, "disciplines");
  });

  test("Research a sale horse, sire or race record", async ({ page }) => {
    await signUpMember(page, "res-race");
    await page.goto("/racing");
    await page.getByLabel(/Horse name, or a sire or dam/).fill("SAMPLE SIRE BOLD");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Public sale results" })).toBeVisible();
    await expect(page.getByText("HIP 12 COLT")).toBeVisible();
    await expect(page.getByText("$50,000")).toBeVisible();
    await expect(page.getByRole("link", { name: /Keeneland/ })).toHaveAttribute("href", /keeneland\.com/);
    await page.getByLabel("Sire's registered name").fill("SAMPLE RUSTY DRIFTER");
    await page.getByRole("button", { name: "Find offspring" }).click();
    await expect(page.getByText(/1 offspring of/)).toBeVisible();
    await expect(page.getByText("HIP 12 COLT")).toBeVisible(); // the horse search stays
    await checkA11y(page, "racing");
    // The sire page shows the same published offspring.
    await page.getByRole("link", { name: "Sire page" }).click();
    await expect(page.getByRole("heading", { name: "Published results" })).toBeVisible();
    await expect(page.getByRole("link", { name: /SAMPLE QUICK DASH/ })).toBeVisible();
    await expect(page).toHaveTitle(/Sire/);
    await checkA11y(page, "sire page");
  });

  test("Nominate for an incentive or qualifier", async ({ page }) => {
    const email = await signUpMember(page, "res-prog");
    await addHorse(email, "Test Nominee Bay");
    await page.goto("/programs");
    await expect(page.getByText("No horses nominated yet")).toBeVisible();
    await checkA11y(page, "programs");
    await page.getByRole("link", { name: /Barrel Futurities of America/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Barrel Futurities of America" })).toBeVisible();
    await expect(page.getByText("Nomination fee")).toBeVisible();
    await expect(page.getByText("$500")).toBeVisible();
    await expect(page.getByText("BFA World Championships")).toBeVisible();
    await checkA11y(page, "program");
    await page.getByLabel("Horse", { exact: true }).selectOption({ label: "Test Nominee Bay" });
    await page.getByLabel("Year", { exact: true }).selectOption("2026");
    await page.getByLabel("Nomination number (optional)").fill("N-1234");
    await page.getByRole("button", { name: "Save nomination" }).click();
    await expect(page.getByText(/Saved\. It's under Your nominations/)).toBeVisible();
    await expect(page.getByRole("list", { name: "Your nominations" }).getByText("Test Nominee Bay", { exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Results sections" }).getByRole("link", { name: "Incentives", exact: true }).click();
    const mine = page.getByRole("list", { name: "Your nominations" });
    await expect(mine.getByText("Test Nominee Bay", { exact: true })).toBeVisible();
    await expect(mine.getByText(/Barrel Futurities of America · 2026 · No\. N-1234/)).toBeVisible();
    await expect(mine.getByText("Not paid yet")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Upcoming deadlines" })).toBeVisible();
    await checkA11y(page, "programs with nomination");
  });
});

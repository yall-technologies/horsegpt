import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// StatBook (Results and standings), Phase 3 screens on phone and laptop: my season (won vs paid, fees Only me),
// review runs (confirm a run another rider added), following, fan games (points only), challenges, and the public
// event results page that visitors open without signing in. Names are made up.

async function userId(email: string) {
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = lower($1)`, [email]);
  return u!.id;
}
async function noHorizontalScroll(page: Page) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(w).toBeLessThanOrEqual(1);
}

test.describe("StatBook", () => {
  test("my season: add a fee, it saves Only me and the net updates", async ({ page }) => {
    await signUpMember(page, "sb-season");
    await page.goto("/results/me");
    await expect(page.getByRole("heading", { name: "My season" })).toBeVisible();
    await checkA11y(page, "my season");
    await page.getByLabel("Event").fill("SAMPLE WINTER SERIES");
    await page.getByLabel("Paid on").fill("2026-12-01");
    await page.getByLabel("Amount (USD)").fill("60");
    await page.getByRole("button", { name: "Add a fee" }).click();
    await expect(page.getByText("Fee saved. Only you see it.")).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Paid \$60/)).toBeVisible();
    await noHorizontalScroll(page);
  });

  test("review runs: a rider confirms a run someone else added", async ({ page }) => {
    const other = await signUpMember(page, "sb-owner");
    const owner = await userId(other);
    await sql(`insert into horsegpt.app_runs (owner_id, event_name, rider_name, horse_name, run_on, time_text) values ($1, 'SAMPLE DRAG', 'SAMPLE RIDER', 'SAMPLE HORSE', current_date, '15.234')`, [owner]);
    await page.context().clearCookies();
    await signUpMember(page, "sb-reviewer");
    await page.goto("/results/review");
    await expect(page.getByText("SAMPLE RIDER on SAMPLE HORSE")).toBeVisible();
    await checkA11y(page, "review runs");
    await page.getByRole("button", { name: "Yes, that's right" }).first().click();
    await expect(page.getByText("Thanks. Your confirm counts.")).toBeVisible();
  });

  test("following and fan games: follow a horse; picks are points only", async ({ page }) => {
    await signUpMember(page, "sb-fan");
    await page.goto("/results/following");
    await page.getByLabel("Name").fill("SAMPLE FAST GIRL");
    await page.getByLabel("Link or id").fill("barrel:sample-fast-girl");
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await expect(page.getByText("Following. Alerts come when results post.")).toBeVisible();
    await sql(`insert into horsegpt.fan_picks (title, event_ref, choices, locks_at) values ('SAMPLE OPEN 1D', 'barrel:sample', '{SAMPLE A,SAMPLE B}', now() + interval '1 day')`);
    await page.goto("/results/games");
    await expect(page.getByText(/Points only: there is never money/)).toBeVisible();
    await expect(page.getByText(/\bbet\b|\bodds\b|wager/i)).toHaveCount(0);
    await checkA11y(page, "fan games");
    await page.getByRole("button", { name: "Pick", exact: true }).first().click();
    await expect(page.getByText("Pick saved. Points only, never money.")).toBeVisible();
    await page.goto("/results/challenges");
    await expect(page.getByRole("heading", { name: "Challenges" })).toBeVisible();
    await noHorizontalScroll(page);
  });

  test("public event page opens for a visitor (no sign-in) and says plainly when there is nothing", async ({ page }) => {
    await page.goto("/r/sample-no-such-page");
    await expect(page).toHaveURL(/\/r\/sample-no-such-page$/);
    await expect(page.getByText("No results here")).toBeVisible();
    await checkA11y(page, "public event page (empty)");
  });
});

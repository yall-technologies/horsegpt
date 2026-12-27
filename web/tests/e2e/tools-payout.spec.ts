import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signUpMember, sql } from "./helpers";

// Payout calculator: own split, NBHA standard and the side pot. Nothing is saved; the purse is the database's sum.

async function shot(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}
async function checkA11y(page: Page, label: string) {
  await expect(page).toHaveTitle(/\S/); // a save swaps the page title for a moment
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("[class*='-mx-1'][class*='overflow-y-auto']").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

test("NBHA standard fills in the shares and places, and 5D uses the places typed", async ({ page }) => {
  await signUpMember(page, "payout-nbha");
  await page.goto("/tools/payout");
  await page.getByLabel("Entries").fill("100");
  await page.getByLabel("Entry fee ($)").fill("50");
  await page.getByLabel("Office charge ($)").fill("10");
  await page.getByLabel("Added money ($)").fill("1000");
  await page.getByLabel("Split style").selectOption("nbha");
  await page.getByRole("button", { name: "Work it out" }).click();
  const [calc] = await sql<{ purse_cents: string }>("select purse_cents from horsegpt.payout_calc(100, 5000, 1000, 100000, 100)");
  expect(Number(calc.purse_cents)).toBe(500000);
  await expect(page.getByTestId("purse")).toHaveText("$5,000");
  await expect(page.getByTestId("nbha-plan")).toContainText("35, 30, 20, 15");
  await expect(page.getByTestId("nbha-plan")).toContainText("30, 25, 20, 15, 10");
  await expect(page.getByRole("table", { name: /1D: \$1,750/ })).toContainText("$525");
  await checkA11y(page, "payout-nbha");
  await shot(page, "payout-nbha");

  await page.getByLabel("Divisions").selectOption("5");
  await page.getByLabel("Places paid per division").fill("2");
  await page.getByRole("button", { name: "Work it out" }).click();
  await expect(page.getByTestId("nbha-plan")).toContainText("no standard places table for 5D");
  await expect(page.getByRole("table", { name: /1D: \$1,500/ })).toContainText("$900");

  await page.getByLabel("Divisions").selectOption("2");
  await page.getByRole("button", { name: "Work it out" }).click();
  await expect(page.getByText("NBHA standard is for 3D, 4D and 5D.", { exact: false })).toBeVisible();
});

test("side pot: the sum adds up and says HorseGPT holds no money", async ({ page }) => {
  await signUpMember(page, "payout-side");
  await page.goto("/tools/payout");
  await expect(page.getByText("HorseGPT takes no money and holds no money", { exact: false })).toBeVisible();
  await page.getByLabel("Riders in the side pot").fill("10");
  await page.getByLabel("Each rider puts in ($)").fill("20");
  await page.getByLabel("Kept for costs (%)").fill("10");
  const answer = page.getByTestId("side-pot-answer");
  for (const money of ["$200", "$20", "$180", "$90", "$54", "$36"]) await expect(answer).toContainText(money);
  await page.getByLabel("Split by place (%)").fill("50, 30");
  await expect(answer).toContainText("They should add up to 100%");
  await checkA11y(page, "side-pot");
  await shot(page, "side-pot");
});

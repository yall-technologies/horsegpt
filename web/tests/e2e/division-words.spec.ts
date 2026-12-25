import { expect, test } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// Sheets write "NT", "SCR" and "-" in the division column. The event page says them in words, lists them last and keeps them out of the fastest time.
test("no times and scratches read as words, last, and never as the fastest time", async ({ page }) => {
  await signUpMember(page, "division-words");
  await page.goto("/results/event/barrel/codes-sample");
  await expect(page.getByRole("heading", { level: 2, name: /^Sample Open/ })).toHaveText([
    "Sample Open · 1D (1)", "Sample Open · No division listed (1)", "Sample Open · No time (1)", "Sample Open · Scratched (1)"]);
  await expect(page.getByRole("term").filter({ hasText: /^Fastest time$/ }).locator("xpath=following-sibling::dd[1]")).toHaveText("15.100 s");
  await expect(page.getByText("The source marks these as no time.")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  await checkA11y(page, "division words");
});

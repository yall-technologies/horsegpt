import { expect, test } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// Each sport has its own best, by the rule Admin set for it. The made-up rider is in scripts/mock-event-runs.mjs.
test("a rider has a best in each sport, and a sport without a rule is named", async ({ page }) => {
  await signUpMember(page, "best-by-sport");
  await page.goto("/results/rider/barrel/two-sports-rider");
  const best = (word: string) => page.getByText(word, { exact: true }).locator("..");
  await expect(best("Best time")).toHaveCount(2);
  await expect(best("Best time").filter({ hasText: "Barrel racing" })).toContainText("15.200 s");
  await expect(best("Best time").filter({ hasText: "Breakaway" })).toContainText("2.420 s");
  await expect(best("Best score").filter({ hasText: "Bull riding" })).toContainText("81.5");
  await expect(best("Best score").filter({ hasText: "Eventing, lowest score wins" })).toContainText("29.4");
  await expect(page.getByText("No best is picked for Ranch sorting:")).toBeVisible();
  await expect(page.getByText("No best is picked for Cutting: the results we hold are totals")).toBeVisible();
  await checkA11y(page, "best by sport");
});

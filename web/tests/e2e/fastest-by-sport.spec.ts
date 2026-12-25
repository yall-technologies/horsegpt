import { expect, test } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// A roping on the same weekend is quicker than any barrel run and never the show's fastest time. The made-up show is in scripts/mock-event-runs.mjs.
test("the fastest time is a barrel time", async ({ page }) => {
  await signUpMember(page, "fastest-by-sport");
  await page.goto("/results/event/barrel/two-sports-sample");
  const fact = (name: string) => page.locator("dl > div").filter({ has: page.getByText(name, { exact: true }) });
  await expect(fact("Fastest time")).toContainText("15.200 s");
  await expect(fact("Breakaway runs")).toContainText("1");
  await expect(page.getByText("(2.420 s)")).toBeVisible();
  await checkA11y(page, "fastest by sport");
});

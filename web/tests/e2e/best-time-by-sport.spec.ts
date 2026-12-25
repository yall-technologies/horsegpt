import { expect, test } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// A breakaway time never stands as a barrel racer's best, nor does the time on a scratched line. The made-up rider is in scripts/mock-event-runs.mjs.
test("a rider's best time is a barrel time, and says so", async ({ page }) => {
  await signUpMember(page, "best-time");
  await page.goto("/results/rider/barrel/two-sports-rider");
  const best = page.getByText("Best time", { exact: true }).locator("..");
  await expect(best).toContainText("15.200 s");
  await expect(best).toContainText("Barrel racing");
  await checkA11y(page, "best time by sport");
});

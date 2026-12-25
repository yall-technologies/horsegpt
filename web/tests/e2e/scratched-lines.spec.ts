import { expect, test } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// A scratched horse is out: its line and its class never say it ran. The made-up show is in scripts/mock-event-runs.mjs.
test("a scratched horse is out, a no time ran", async ({ page }) => {
  await signUpMember(page, "scratched-lines");
  await page.goto("/results/event/barrel/codes-sample");
  const line = (horse: string) => page.getByRole("listitem").filter({ hasText: horse });
  await expect(line("SAMPLE CODED 3").getByText("Out", { exact: true })).toBeVisible();
  await expect(line("SAMPLE CODED 3").getByText("Ran", { exact: true })).toHaveCount(0);
  await expect(line("SAMPLE CODED 1").getByText("Ran", { exact: true })).toBeVisible();
  await expect(page.getByText("Sample Open · Scratched: 1 line")).toBeVisible();
  await checkA11y(page, "scratched lines");
  await page.goto("/results/event/barrel/two-sports-sample"); // the sheet wrote 999 for the time of this one
  await expect(line("SAMPLE BOTH 3").getByText("Out", { exact: true })).toBeVisible();
});

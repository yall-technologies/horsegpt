import { expect, test } from "@playwright/test";
import { checkA11y } from "./helpers";
import { member } from "./w2c-member";

// One risk factor and no signs: the page names the risk, and grain is a call to the vet right away.
test("laminitis: a risk alone is named, grain alone says call now, an empty check keeps the blood test reminder", async ({ page }) => {
  await member(page, "lam-risk", { horses: ["Sample Pepper"] });
  await page.goto("/health/laminitis");
  const reminder = page.getByText(/Ask your vet about testing\.$/);
  await expect(reminder).toBeVisible();

  const past = page.getByLabel("Has had laminitis before");
  await past.check();
  await expect(page.getByRole("heading", { name: "No signs ticked" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Risk factors you ticked" })).toHaveText("Has had laminitis before");
  await expect(page.getByText(/low risk/i)).toHaveCount(0);
  await checkA11y(page, "laminitis-risk-alone");
  await past.uncheck();

  await page.getByLabel("Got into grain or feed").check();
  await expect(page.getByRole("heading", { name: "Call your vet now" })).toBeVisible();
  await expect(page.getByText(/even if your horse looks fine/)).toBeVisible();
  await checkA11y(page, "laminitis-grain-alone");

  await page.getByRole("button", { name: "Clear all" }).click();
  await page.getByRole("button", { name: "Save this check" }).click();
  await expect(page.getByText("Check saved, with nothing ticked.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Nothing ticked", { exact: true })).toBeVisible();
  await expect(reminder, "an empty check doesn't turn the reminder off").toBeVisible();
});

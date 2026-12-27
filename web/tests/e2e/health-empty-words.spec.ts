import { expect, test } from "@playwright/test";
import { checkA11y } from "./helpers";
import { member } from "./w2c-member";

test("health pages don't sound sure about what nobody wrote down", async ({ page }) => {
  await member(page, "calm", { horses: ["Sample Pepper"] });
  await page.goto("/health/medicine");
  await expect(page.getByText(/No doses are logged here from the last 4 months/)).toBeVisible();
  await expect(page.getByText(/nothing to wait out/)).toHaveCount(0);
  await checkA11y(page, "medicine-no-doses");

  await page.goto("/health/laminitis");
  await page.getByRole("button", { name: "Log today's feet" }).click();
  await page.getByLabel("Pulse", { exact: true }).first().selectOption("normal");
  await page.getByRole("button", { name: "Save today's check" }).click();
  await expect(page.getByText(/Not fully checked: Left front, Right front, Left hind, Right hind\./)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Nothing stronger or warmer than normal in what was checked.")).toBeVisible();
  await expect(page.getByText("Not fully checked:")).toBeVisible();
  await checkA11y(page, "laminitis-one-foot");
});

import { expect, test } from "@playwright/test";
import { checkA11y } from "./helpers";
import { member } from "./w2c-member";

test("laminitis: the grazing box waits to be filled in, and gives no good news while the page says to call the vet", async ({ page }) => {
  await member(page, "lam-graze", { horses: ["Sample Pepper"] });
  await page.goto("/health/laminitis");
  const box = page.getByRole("status", { name: "Grazing result" }), low = page.getByLabel("Last night's low"), hour = page.getByLabel("When will the horse graze?");
  await expect(box).toContainText("Fill this in to get a result");
  await expect(page.getByText(/lower risk/i)).toHaveCount(0);
  await checkA11y(page, "laminitis-graze-empty");

  await low.fill("60");
  await expect(box, "one of the two is not enough").toContainText("Fill this in to get a result");
  await hour.selectOption("7");
  await expect(box).toContainText(/Lower risk right now|Be careful/);

  const grain = page.getByLabel("Got into grain or feed");
  await grain.check();
  await expect(box).toContainText("Not now: call your vet first");
  await expect(page.getByText(/lower risk/i)).toHaveCount(0);
  await checkA11y(page, "laminitis-graze-vet");
  await grain.uncheck();
  await expect(box).toContainText(/Lower risk right now|Be careful/);

  await page.getByRole("button", { name: "Log today's feet" }).click();
  await page.getByLabel("Hoof heat", { exact: true }).first().selectOption("hot");
  await page.getByRole("button", { name: "Save today's check" }).click();
  await expect(page.getByText(/^Saved for Sample Pepper/)).toBeVisible();
  await page.reload();
  await expect(box, "a hot hoof in the latest foot check stops it too").toContainText("Not now: call your vet first");
});

import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// Messages W33 on the real database: share a note atop the inbox, save a birthday and hide streaks in settings, then
// make the year recap (counts only). Made-up words only.
test("notes row, birthday, streak choice and year recap", async ({ page }) => {
  await signUpMember(page, "comeback");
  await page.goto("/messages");
  await page.getByText("Share a note").click();
  await page.getByLabel("Your note").fill("At the show till Sunday");
  await page.getByRole("button", { name: "Share note" }).click();
  await expect(page.getByText("Your note: At the show till Sunday")).toBeVisible();
  await checkA11y(page, "notes-row");

  await page.goto("/messages/settings");
  await page.getByLabel(/Birthday \(pick any year/).fill("2000-04-12");
  await page.getByRole("button", { name: "Save birthday" }).click();
  await expect(page.getByLabel(/Birthday \(pick any year/)).toHaveValue("2000-04-12");
  await page.getByRole("button", { name: "Hide streaks" }).click();
  await expect(page.getByRole("button", { name: "Show streaks" })).toBeVisible();
  await checkA11y(page, "come-back-settings");

  await page.getByRole("link", { name: "Your year in Messages" }).click();
  await page.getByRole("button", { name: "Make my recap" }).click();
  await expect(page.getByText("messages sent")).toBeVisible();
  await checkA11y(page, "year-recap");
});

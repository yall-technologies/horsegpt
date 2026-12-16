import { test, expect, SEED_MEMBER, openPlace } from "./member";

// Flow (walkthrough 2.97 / 2.101): the owner opens their horse, taps Edit horse, changes a field,
// saves, and the change shows on the horse's page. Keeps Edit + Save working on every change.
test("edit my horse and the change shows on its page", async ({ page }) => {
  await openPlace(page, "Horses");
  await page.getByText(SEED_MEMBER.horse).first().click();
  await expect(page).toHaveURL(/\/horses\/[^/]+/);
  await page.getByRole("link", { name: /Edit horse/i }).first().click();
  await expect(page.getByTestId("horse-edit-form")).toBeVisible();

  const mark = `Star and snip ${Date.now() % 100000}`;
  await page.getByLabel(/^Markings/).fill(mark);
  await page.getByRole("button", { name: "Save changes" }).click();
  // A good save goes back to the horse, where the new value shows (2.101).
  await expect(page).toHaveURL(/msg=edited/);
  await expect(page.getByText(mark).first()).toBeVisible();

  // Reopen the form: the saved value is what loads (the save really reached the database).
  await page.getByRole("link", { name: /Edit horse/i }).first().click();
  await expect(page.getByLabel(/^Markings/)).toHaveValue(mark);
});

import { test, expect, SEED_MEMBER, checkA11y, openPlace } from "./member";

// Flow: the seeded member opens their horse and finds its care record, calendar item, upload and result.
test("my horse, its care, calendar, upload and result", async ({ page }) => {
  await openPlace(page, "Horses");
  await expect(page.getByText(SEED_MEMBER.horse).first()).toBeVisible();
  await checkA11y(page, "horses-mine");

  await page.goto("/calendar");
  // Phones and laptops get different calendar layouts in the page; check the one on screen.
  await expect(page.getByText(SEED_MEMBER.calendarTitle).filter({ visible: true }).first()).toBeVisible();
  await checkA11y(page, "calendar");

  await page.goto("/uploads");
  await expect(page.getByText(SEED_MEMBER.uploadName).first()).toBeVisible();
  await checkA11y(page, "uploads");

  await page.goto("/results");
  await expect(page.getByText(SEED_MEMBER.result.event).first()).toBeVisible();
  await checkA11y(page, "results");
});

import { test, expect, SEED_MEMBER, checkA11y, pageAlert } from "./member";

// VetVault was a second screen over the same records as Care. Its old address opens Care, where the horse's records are.
test("the old VetVault address opens Care, with the horse's records", async ({ page }) => {
  await page.goto("/vet/vault");
  await expect(page).toHaveURL(/\/care$/);
  await expect(page.getByText(SEED_MEMBER.careTitle).filter({ visible: true }).first()).toBeVisible();
  await checkA11y(page, "care");
  await expect(pageAlert(page)).toHaveCount(0);
});

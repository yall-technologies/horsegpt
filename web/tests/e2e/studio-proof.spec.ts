import { expect, test } from "@playwright/test";

// Admin Studio process pages. They need an admin session on the studio host; unsigned visitors are sent to sign-in.
test("studio proof, builder and registry send a signed-out visitor to sign-in", async ({ page }) => {
  for (const path of ["/studio/proof", "/studio/builder", "/studio/registry", "/studio/asks"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/sign-in/);
  }
});

test("studio proof pages keep a 48px tap target on the sign-in form", async ({ page }) => {
  await page.goto("/studio/proof");
  await expect(page).toHaveURL(/sign-in/);
  const box = page.getByRole("button", { name: "Sign in" });
  await expect(box).toBeVisible();
  const size = await box.boundingBox();
  expect(size?.height ?? 0).toBeGreaterThanOrEqual(48);
});

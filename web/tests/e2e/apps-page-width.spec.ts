import { expect, test } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// The page hides sideways overflow, so a page that is too wide doesn't scroll: its right edge is just cut off.
test("the Apps page fits the screen, so its search box and every pin can be reached", async ({ page }) => {
  await signUpMember(page, "apps-width");
  await page.goto("/apps");
  const search = page.getByRole("searchbox", { name: "Filter apps" });
  await expect(search).toBeVisible();
  const pins = page.getByRole("button", { name: /^(Pin|Unpin) / });
  expect(await pins.count()).toBeGreaterThan(5);
  const right = await pins.evaluateAll((all) => Math.max(...all.map((pin) => pin.getBoundingClientRect().right)));
  const box = await search.boundingBox();
  const width = await page.evaluate(() => window.innerWidth);
  expect(right).toBeLessThanOrEqual(width);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  await checkA11y(page, "apps page");
});

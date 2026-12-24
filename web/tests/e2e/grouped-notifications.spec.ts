import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";

// Notifications that say the same thing share one row, against the dev stand-in for Supabase (MOCK_SUPABASE).
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;

test.beforeEach(async ({ page, context, baseURL }, info) => {
  const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await context.addCookies([{ name: c.name, value: c.value, url: baseURL }]);
  await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop);
});

test("three comments on one post are one row, and two new followers unfold to both people", async ({ page }) => {
  await page.goto("/notifications");
  const comments = page.getByRole("listitem").filter({ hasText: "New comment on your post" });
  await expect(comments).toHaveCount(1);
  await expect(comments).toContainText("Jordan Sample, Taylor Sample and 1 other: New comment on your post");
  await expect(comments.getByRole("link")).toHaveAttribute("href", /^\/feed\//);
  const more = page.getByText("Taylor Sample and Jordan Sample: You have a new follower");
  await expect(page.getByRole("link", { name: /^Jordan Sample/ }).last()).toBeHidden();
  await more.click();
  await expect(page.locator('a[href="/members/2106"]')).toBeVisible();
  await expect(page.locator('a[href="/members/2103"]')).toBeVisible();
  await checkA11y(page, "grouped-notifications");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

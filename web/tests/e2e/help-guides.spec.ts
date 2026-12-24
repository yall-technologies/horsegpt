import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";

// Guides for members and staff, against the dev stand-in for Supabase (run like plans.spec.ts).
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;
const GUIDE = { slug: "feed-board", title: "Use the feed board", area: "barn_managers", screen_path: "/barn/feed", sort: 20, published: true, body: "Shows what is late.\n1. Open Feed plans.\n2. Tap Fed." };

test.beforeEach(async ({ page, baseURL }, info) => {
  await fetch(`${MOCK}/__reset`);
  await fetch(`${MOCK}/__r7?on=1&admin=1&mode=normal`);
  const made = await fetch(`${MOCK}/rest/v1/help_articles`, { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(GUIDE) });
  expect(made.status).toBe(201);
  await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL! }]);
});
test.afterAll(async () => { await fetch(`${MOCK}/__r7?on=0&admin=0&mode=normal`); await fetch(`${MOCK}/__reset`); });

test("a member goes from the feed board to its guide and back", async ({ page }) => {
  await page.goto("/barn/feed");
  await page.getByRole("navigation", { name: "Guides for this screen" }).getByRole("link", { name: GUIDE.title }).click();
  await expect(page.getByRole("heading", { level: 1, name: GUIDE.title })).toBeVisible();
  await expect(page.locator("article ol li")).toHaveText(["Open Feed plans.", "Tap Fed."]);
  await checkA11y(page, "guide");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Go to that screen" }).click();
  await expect(page).toHaveURL(/\/barn\/feed$/);
});

test("help and support lists the guides by who they are for", async ({ page }) => {
  await page.goto("/support");
  await page.getByRole("link", { name: /^Guides/ }).click();
  await expect(page.getByRole("heading", { name: "Barn managers" })).toBeVisible();
  await checkA11y(page, "guides");
  await page.getByRole("link", { name: GUIDE.title }).click();
  await expect(page.getByText("For barn managers")).toBeVisible();
});

test("staff open a guide to change it", async ({ page }) => {
  await page.goto("/admin/guides");
  await page.getByText(`Barn managers: ${GUIDE.title}`).click();
  await expect(page.getByLabel("The guide").first()).toHaveValue(GUIDE.body);
  await checkA11y(page, "admin-guides");
});

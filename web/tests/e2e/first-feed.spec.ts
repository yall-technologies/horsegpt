import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";

// A new member who follows nobody still sees something real, against the dev stand-in for Supabase (run like plans.spec.ts).
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;
const STORY = "Sample ranch opens a new arena";

test.beforeEach(async ({ page, baseURL }, info) => {
  await fetch(`${MOCK}/__reset`);
  await fetch(`${MOCK}/__r8?mode=empty`);
  const made = await fetch(`${MOCK}/rest/v1/news_items`, { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ source_id: "00000000-0000-4000-8000-000000000901", title: STORY, link: "https://news.example.test/arena", published_at: new Date().toISOString(), summary: "Free to look around this week." }) });
  expect(made.status).toBe(201);
  await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL! }]);
});
test.afterAll(async () => { await fetch(`${MOCK}/__r8?mode=normal`); await fetch(`${MOCK}/__reset`); });

test("the first feed has news to read and people to follow, never a blank screen", async ({ page }) => {
  await page.goto("/feed");
  await expect(page.getByRole("heading", { name: "Make this feed yours" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Find people and farms to follow" })).toHaveAttribute("href", "/profiles");
  await expect(page.getByRole("region", { name: "Horse news" }).getByRole("link", { name: new RegExp(STORY) })).toBeVisible();
  await checkA11y(page, "first-feed");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "See what everyone is posting" }).click();
  await expect(page).toHaveURL(/show=everyone/);
});

import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";

// Who comes back, on the Live numbers page, against the dev stand-in for Supabase (run like plans.spec.ts).
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;

test.beforeEach(async ({ page, baseURL }, info) => {
  await fetch(`${MOCK}/__r7?on=1&admin=1&mode=normal`);
  await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL! }]);
});
test.afterAll(async () => { await fetch(`${MOCK}/__r7?on=0&admin=0&mode=normal`); });

test("an admin sees who came back, and too early is not shown as zero", async ({ page }) => {
  await page.goto("/admin/command-center");
  const part = page.getByRole("region", { name: "Who comes back" });
  await expect(part.getByText("30 of 48 (63%)")).toBeVisible();
  await expect(part.getByRole("row", { name: /Dec 21, 2026/ }).getByText("Too early").first()).toBeVisible();
  await checkA11y(page, "come-back");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("opening the app counts today once, and again when it is looked at an hour later", async ({ page }) => {
  await page.clock.install();
  let sent = 0;
  await page.route("**/api/active-day", async (route) => { sent += 1; await route.continue(); });
  const first = page.waitForResponse("**/api/active-day");
  await page.goto("/today");
  expect((await first).status()).toBe(204);
  const look = () => page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await look();
  expect(sent).toBe(1);
  await page.clock.fastForward("01:01:00");
  await look();
  await expect.poll(() => sent).toBe(2);
});

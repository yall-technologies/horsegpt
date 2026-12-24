import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";

// The waitlist from both sides, against the dev stand-in for Supabase (MOCK_SUPABASE; the site needs SUPABASE_SECRET_KEY=mock).
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;

test.beforeEach(async ({ page }, info) => {
  await fetch(`${MOCK}/__reset`);
  await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop);
});
test.afterAll(async () => { await fetch(`${MOCK}/__r7?on=0&admin=0&mode=normal`); await fetch(`${MOCK}/__reset`); });

test("a visitor with no account can find the waitlist and join it", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByRole("link", { name: "No invite yet? Join the waitlist" }).click();
  await expect(page).toHaveURL(/\/invite-only$/);
  await page.goto("/");
  await page.getByRole("link", { name: "Join the waitlist" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
  const box = page.getByLabel("Email or cell number");
  await box.fill("not a contact");
  await page.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByRole("status")).toContainText("doesn't look like an email");
  await box.fill("rider@example.com");
  await page.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByRole("status")).toContainText("You are on the waitlist.");
  await checkA11y(page, "waitlist");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("an admin sees who is waiting and marks them invited", async ({ page, baseURL }) => {
  await fetch(`${MOCK}/__r7?on=1&admin=1&mode=normal`);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL! }]);
  await page.goto("/admin/waitlist");
  await expect(page.getByText("rider@example.com")).toBeVisible();
  await expect(page.getByRole("link", { name: "Make an invite" })).toHaveAttribute("href", "/invite");
  await page.getByLabel("What you did (saved in the audit log)").fill("Sent an invite by email today");
  await page.getByRole("button", { name: "Mark invited" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await checkA11y(page, "admin-waitlist");
  await page.goto("/admin/waitlist?status=joined");
  await expect(page.getByText("Nobody here")).toBeVisible();
});

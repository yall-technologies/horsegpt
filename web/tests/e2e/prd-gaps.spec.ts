import { test, expect } from "@playwright/test";
import { signUpMember, sql } from "./helpers";

// PRD review gaps (Dec 16): lists that were saved only in the browser now follow the account; one arena designer;
// Help points to the password reset page; the missing screens open.

test("recurring bills and first-aid kit ticks are saved to the account, not just this browser", async ({ page }) => {
  const email = await signUpMember(page, "prd-gaps-lists");
  await page.goto("/money/recurring");
  await expect(page.getByTestId("recurring-where")).toContainText("Saved to your account");
  await page.getByLabel("Name").fill("Board at Hill barn");
  await page.getByLabel("Amount each month ($)").fill("450");
  await page.getByRole("button", { name: "Add to my list" }).click();
  await expect(page.getByText("Board at Hill barn: $450.00")).toBeVisible();
  await expect.poll(async () => (await sql<{ n: number }>(
    `select jsonb_array_length(s.recurring_bills)::int n from horsegpt.member_settings s join auth.users u on u.id = s.user_id where u.email = $1`, [email]))[0]?.n ?? 0).toBe(1);
  // A different browser has nothing stored: clear this one and reload; the bill still shows (from the account).
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByText("Board at Hill barn: $450.00")).toBeVisible();

  await page.goto("/health/first-aid/kit");
  await expect(page.getByTestId("kit-where")).toContainText("Saved to your account");
  const first = page.getByRole("checkbox").first();
  await first.check();
  await expect.poll(async () => (await sql<{ n: number }>(
    `select jsonb_array_length(s.first_aid_kit)::int n from horsegpt.member_settings s join auth.users u on u.id = s.user_id where u.email = $1`, [email]))[0]?.n ?? 0).toBe(1);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole("checkbox").first()).toBeChecked();
});

test("old browser-only bills move up to the account once", async ({ page }) => {
  const email = await signUpMember(page, "prd-gaps-move");
  const [{ id }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  await page.goto("/money");
  await page.evaluate(([k]) => localStorage.setItem(k, JSON.stringify([{ id: "old1", label: "Insurance", kind: "insurance", cents: 9900, vendor: null, day: 5, horses: [] }])), [`hg-recurring:${id}`]);
  await page.goto("/money/recurring");
  await expect(page.getByText("Insurance: $99.00")).toBeVisible();
  await expect.poll(async () => (await sql<{ n: number }>(`select jsonb_array_length(recurring_bills)::int n from horsegpt.member_settings where user_id = $1`, [id]))[0]?.n ?? 0).toBe(1);
  expect(await page.evaluate(([k]) => localStorage.getItem(k), [`hg-recurring:${id}`])).toBeNull();
});

test("help sends forgotten passwords to the reset page; missing screens open", async ({ page }) => {
  const email = await signUpMember(page, "prd-gaps-screens");
  await page.goto("/help");
  // The answer sits in a closed "Sign in, or forgot your password" item; its link goes to the reset page.
  await expect(page.locator('a[href="/forgot-password"]', { hasText: "Reset your password" })).toHaveCount(1);
  await expect(page.locator("body")).not.toContainText("Forgot your password? Email");

  const [{ id }] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, sex) select id, 'Gap Test Horse', 'gelding' from auth.users where email = $1 returning id`, [email]);
  await page.goto(`/horses/${id}/people`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("People and roles");
  await expect(page.getByRole("link", { name: "History of changes" })).toBeVisible();

  await page.goto("/learn/courses");
  await expect(page).toHaveURL(/\/learn$/);
  await page.goto("/events/no-such-event-zz/watch");
  await expect(page.getByText(/not found|isn.t here|couldn.t find/i).first()).toBeVisible();
});

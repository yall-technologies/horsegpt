import { test, expect, type Page } from "@playwright/test";
import { checkA11y } from "./helpers";

// Plans page against the dev stand-in for Supabase (scripts/mock-supabase.mjs). Runs only when MOCK_SUPABASE
// is set, because CI's e2e job uses a real local Supabase stack instead:
//   node scripts/mock-supabase.mjs   (MOCK_SUPABASE_PORT=4011)
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:4011 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock npm run build && npm run start
//   MOCK_SUPABASE=http://localhost:4011 npx playwright test tests/e2e/plans.spec.ts
// Stripe is never called: the /api/billing/* routes are answered by the test.
const MOCK = process.env.MOCK_SUPABASE;

const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;

async function signIn(page: Page, baseURL: string, mode = "normal") {
  await fetch(`${MOCK}/__plan?mode=${mode}`);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL }]);
}
const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();

test.beforeEach(async ({ page }, info) => {
  await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop);
});
test.afterAll(async () => { await fetch(`${MOCK}/__plan?mode=normal`); });

test("free member: monthly/yearly, every tier, the renewal box gates checkout", async ({ page, baseURL }) => {
  await signIn(page, baseURL!);
  await page.goto("/plans");
  await expect(page.getByRole("heading", { level: 1, name: "Plans" })).toBeVisible();
  for (const name of ["Free", "Starter", "Plus", "Pro", "Max", "Business"]) await expect(page.locator(`label[data-plan]`, { hasText: name }).first()).toBeVisible();
  await page.getByText("Monthly", { exact: true }).click(); // the Admin switch yearly_plan_first decides which shows first
  await expect(page.locator('label[data-plan="plus"]')).toContainText("$20");
  await expect(page.locator('label[data-plan="free"]')).toContainText("3 AI questions a day");
  await checkA11y(page, "plans");

  await page.getByText("Yearly", { exact: true }).click();
  await expect(page.getByText("Save 17%")).toBeVisible();
  await expect(page.locator('label[data-plan="plus"]')).toContainText("$200");
  await expect(page.locator('label[data-plan="business"]')).toContainText("$250");

  const box = page.getByRole("checkbox", { name: /Renews every year until you cancel\. Cancel any time in Manage billing\./ });
  await expect(box).not.toBeChecked();
  await expect(page.getByRole("link", { name: "Subscriptions, Billing and Refunds" })).toHaveAttribute("href", "/legal/billing");

  let calls = 0;
  let sent: Record<string, unknown> | null = null;
  await page.route("**/api/billing/checkout", async (route) => {
    calls++;
    sent = route.request().postDataJSON();
    await route.fulfill({ json: { url: "/plans?checkout=done&session=cs_test_sample" } });
  });
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByText("Tick the box to agree to renewal before you continue.").first()).toBeAttached();
  await expect(box).toBeFocused();
  expect(calls).toBe(0);

  await box.check();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page).toHaveURL(/checkout=done/);
  expect(calls).toBe(1);
  expect(sent).toMatchObject({ plan: "plus", interval: "year", seats: 1, consent: true });
  expect(String((sent as unknown as { consentHash: string }).consentHash)).toMatch(/^[0-9a-f]{64}$/);
  await expect(visible(page, /Thanks\. Your plan changes as soon as Stripe confirms/)).toBeVisible();
});

test("business: seat count, per-seat total, and server errors are shown", async ({ page, baseURL }) => {
  await signIn(page, baseURL!);
  await page.goto("/plans");
  await page.getByText("Monthly", { exact: true }).click();
  await page.locator('label[data-plan="business"]').click();
  const seats = page.getByLabel("Number of seats");
  await seats.fill("0");
  await page.getByRole("checkbox", { name: /Renews every month/ }).check();
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByText("Type a number of seats from 1 to 500.").first()).toBeAttached();
  await expect(seats).toHaveAttribute("aria-invalid", "true");

  await seats.fill("3");
  await expect(visible(page, "$75.00 a month")).toBeVisible();
  await page.route("**/api/billing/checkout", (route) => route.fulfill({ status: 503, json: { error: "Paid plans aren't open yet." } }));
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Paid plans aren't open yet." })).toBeVisible();
  await expect(page).toHaveURL(/\/plans$/);
});

test("what each plan replaces, and earn from invites", async ({ page, baseURL }) => {
  await signIn(page, baseURL!);
  await page.goto("/plans");
  await expect(page.getByRole("heading", { name: "Free on every plan" })).toBeVisible();
  await expect(visible(page, "Everything in HorseGPT is free. You pay only if you want more AI.")).toBeVisible();
  await expect(visible(page, /Featured marketplace ads are free for everyone for now/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Free instead of the $44.28 a month you pay for these apps now" })).toBeVisible();
  await expect(visible(page, "$44.28")).toBeVisible();
  await expect(visible(page, "$531.40 a year")).toBeVisible();
  await expect(visible(page, "Paid HorseGPT plans only add more AI on top")).toBeVisible();
  await expect(page.getByRole("link", { name: "See all sources" })).toHaveAttribute("href", /docs\.google\.com\/spreadsheets\/d\/1WPToRo4LrG5YbuxZ82Ge1c5vXEPwKPNU2F4NyJkKuuk/);
  await expect(page.getByRole("heading", { name: "Earn from invites" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Yalls Affiliates" })).toHaveAttribute("href", "/legal/invite-program");
  await expect(page.getByText("Coming soon", { exact: true })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/unlock|seamless|get started|ai-powered/i);
});

test("paying member: Manage billing opens the portal, errors are shown", async ({ page, baseURL }) => {
  await signIn(page, baseURL!, "plus");
  await page.goto("/plans");
  await expect(page.getByRole("heading", { name: "Your plan: Plus" })).toBeVisible();
  await expect(page.getByText("Renews on January 16, 2027 until you cancel.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to payment" })).toHaveCount(0);
  await page.route("**/api/billing/portal", (route) => route.fulfill({ status: 502, json: { error: "Could not open billing. Try again in a minute." } }));
  await page.getByRole("button", { name: "Manage billing" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not open billing." })).toBeVisible();
  await checkA11y(page, "plans-paid");
});

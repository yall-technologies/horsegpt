import { test, expect, type Page } from "@playwright/test";
import { checkA11y } from "./helpers";

// Taking a break and cancelling with a reason, against the dev stand-in for Supabase (run like plans.spec.ts).
// Stripe is never called: /api/billing/plan-change is answered by the test.
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;

async function open(page: Page, baseURL: string, mode: string) {
  await fetch(`${MOCK}/__plan?mode=${mode}`);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL }]);
  await page.goto("/plans");
}
async function answers(page: Page) {
  const sent: unknown[] = [];
  await page.route("**/api/billing/plan-change", async (route) => { sent.push(route.request().postDataJSON()); await route.fulfill({ json: { ok: true } }); });
  return sent;
}
const noSideways = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test.beforeEach(async ({ page }, info) => { await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop); });
test.afterAll(async () => { await fetch(`${MOCK}/__plan?mode=normal`); });

test("payer: takes a two-month break", async ({ page, baseURL }) => {
  await open(page, baseURL!, "plus");
  const sent = await answers(page);
  await page.getByRole("button", { name: "Take a break" }).click();
  await page.getByRole("radio", { name: "2 months" }).check();
  await expect(page.getByText("The break starts January 16, 2027")).toBeVisible();
  await checkA11y(page, "plan-break");
  await noSideways(page);
  await page.getByRole("button", { name: "Start my break" }).click();
  await expect.poll(() => sent).toEqual([{ action: "break", months: 2 }]);
});

test("payer: cancels, with or without a reason, and a refusal is shown", async ({ page, baseURL }) => {
  await open(page, baseURL!, "plus");
  await page.route("**/api/billing/plan-change", (route) => route.fulfill({ status: 502, json: { error: "Your plan was not changed. Try again in a minute." } }));
  await page.getByRole("button", { name: "Cancel plan" }).click();
  await checkA11y(page, "plan-cancel");
  await noSideways(page);
  await page.getByRole("button", { name: "Cancel Plus" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Your plan was not changed." })).toBeVisible();
  await page.unroute("**/api/billing/plan-change");
  const sent = await answers(page);
  await page.getByRole("radio", { name: "I don't use it enough" }).check();
  await page.getByLabel("Anything else we should know?").fill("Sold my mare");
  await page.getByRole("button", { name: "Cancel Plus" }).click();
  await expect.poll(() => sent).toEqual([{ action: "cancel", reason: "unused", comment: "Sold my mare" }]);
});

test("on a break: Free for now, no second checkout, and a way back", async ({ page, baseURL }) => {
  await open(page, baseURL!, "break");
  await expect(page.getByRole("heading", { name: "Plus is on a break" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to payment" })).toHaveCount(0);
  await checkA11y(page, "plan-on-break");
  const sent = await answers(page);
  await page.getByRole("button", { name: "Come back at the next billing date" }).click();
  await expect.poll(() => sent).toEqual([{ action: "end_break" }]);
});

test("cancelled but not over: keep the plan; people who don't pay see none of this", async ({ page, baseURL }) => {
  await open(page, baseURL!, "leaving");
  await expect(page.getByRole("heading", { name: "Plus ends January 16, 2027" })).toBeVisible();
  const sent = await answers(page);
  await page.getByRole("button", { name: "Keep my plan" }).click();
  await expect.poll(() => sent).toEqual([{ action: "keep" }]);
  for (const mode of ["free", "seat"]) {
    await open(page, baseURL!, mode);
    await expect(page.getByRole("heading", { level: 1, name: "Plans" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel plan" })).toHaveCount(0);
  }
});

test("admin sees why people cancelled", async ({ page, baseURL }) => {
  await fetch(`${MOCK}/__r7?on=1&admin=1&mode=normal`);
  await open(page, baseURL!, "normal");
  await page.goto("/admin/plans");
  const box = page.locator("section", { has: page.getByRole("heading", { name: "Why people cancelled" }) }).last();
  await expect(box).toContainText("I don't use it enough");
  await expect(box).toContainText("Sold my mare.");
  await noSideways(page);
  await fetch(`${MOCK}/__r7?on=0`);
});

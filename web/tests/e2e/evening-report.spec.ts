import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";

// The evening report's numbers in the Admin Studio, against the dev stand-in for Supabase (run like come-back.spec.ts).
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;
const COUNTS = { joined: 3, opened_app: 41, first_horses: 2, page_claims: 1, invites_sent: 6, invites_used: 2, questions: 88, ai_failed: 1, ai_cost_cents: 412, plan_money_cents: 2000 };

test.beforeEach(async ({ page, baseURL }, info) => {
  await fetch(`${MOCK}/__reset`);
  await fetch(`${MOCK}/__r7?on=1&admin=1&mode=normal`);
  await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL! }]);
});
test.afterAll(async () => { await fetch(`${MOCK}/__r7?on=0&admin=0&mode=normal`); await fetch(`${MOCK}/__reset`); });

test("an admin sees today next to the last 7 days, and what waits for someone", async ({ page }) => {
  await page.goto("/studio/evening");
  await expect(page.getByText("No report yet.")).toBeVisible();
  const saved = await fetch(`${MOCK}/rest/v1/evening_reports`, {
    method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({ report_day: "2026-12-23", status: "sent", body: { today: COUNTS, week: { ...COUNTS, joined: 19 }, waiting: { reports: 2, tickets: 5, failed_jobs: 0 }, plan_month_cents: 14000 } }),
  });
  expect(saved.status).toBe(201);
  await page.reload();
  const row = page.getByRole("table", { name: "Numbers for Wednesday, Dec 23" }).getByRole("row", { name: /New members/ });
  await expect(row.getByRole("cell")).toHaveText(["3", "19"]);
  await expect(page.getByText("$4.12").first()).toBeVisible();
  await expect(page.getByText("Plans bring in $140.00 a month now.")).toBeVisible();
  await expect(page.getByRole("link", { name: "5 support messages" })).toHaveAttribute("href", "/admin/support");
  await checkA11y(page, "evening-report");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

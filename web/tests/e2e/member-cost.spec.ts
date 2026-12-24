import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";

// Cost per member on Admin, Plans, against the dev stand-in for Supabase (run like plans.spec.ts).
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;

test.beforeEach(async ({ page, baseURL }, info) => {
  await fetch(`${MOCK}/__r7?on=1&admin=1&mode=normal`);
  await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL! }]);
});
test.afterAll(async () => { await fetch(`${MOCK}/__r7?on=0&admin=0&mode=normal`); });

test("an admin sees cost per member, and which bill is still missing", async ({ page }) => {
  await page.goto("/admin/plans");
  const part = page.getByRole("region", { name: "Cost per member", exact: true });
  await expect(part.getByText("Still missing: other running costs.")).toBeVisible();
  // $360.00 in, less $15.84 card fees, $15.90 of member AI, $0.90 of other AI and $57.50 of bills, over 50 members.
  await expect(part.getByRole("row", { name: /All members/ }).getByText("$269.86")).toBeVisible();
  await expect(part.getByRole("row", { name: /All members/ }).getByText("$5.40")).toBeVisible();
  await checkA11y(page, "member-cost");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

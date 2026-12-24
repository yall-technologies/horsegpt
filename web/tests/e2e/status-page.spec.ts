import { test, expect } from "@playwright/test";
import { checkA11y } from "./helpers";

// The public status page and the admin screen that posts to it, against the dev stand-in for Supabase (run like plans.spec.ts).
const MOCK = process.env.MOCK_SUPABASE;
const SIZE = { phone: { width: 390, height: 844 }, laptop: { width: 1440, height: 900 } } as const;

test.beforeEach(async ({ page }, info) => { await page.setViewportSize(info.project.name === "phone" ? SIZE.phone : SIZE.laptop); });
test.afterAll(async () => { await fetch(`${MOCK}/__r7?on=0&admin=0&mode=normal`); });
const noSideways = async (page: import("@playwright/test").Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("a signed-out visitor sees what is open, what was fixed and what is checked", async ({ page }) => {
  await page.goto("/status");
  await expect(page).toHaveURL(/\/status$/);
  await expect(page.getByRole("heading", { name: "Is HorseGPT working?" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Happening now" }).getByText("Answers take over a minute.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Fixed in the last 90 days" }).getByText("Photos would not upload")).toBeVisible();
  await expect(page.getByRole("region", { name: "Checked just now" }).getByRole("listitem")).toHaveCount(4);
  await checkA11y(page, "status");
  await noSideways(page);
});

test("an admin posts a problem and can't forget the part it is about", async ({ page, baseURL }) => {
  await fetch(`${MOCK}/__r7?on=1&admin=1&mode=normal`);
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await page.context().addCookies([{ name: cookie.name, value: cookie.value, url: baseURL! }]);
  await page.goto("/admin/status");
  const part = page.getByRole("region", { name: "Post a new problem" });
  await checkA11y(page, "admin-status");
  await noSideways(page);
  await part.getByLabel("What is wrong").fill("Messages are late");
  await part.getByLabel("What everyone will read").fill("Messages can take ten minutes. We are looking into it.");
  await part.getByRole("button", { name: "Post: Looking into it" }).click();
  await expect(part.getByRole("alert")).toHaveText("Pick at least one part of the app.");
  await part.getByLabel("Messages", { exact: true }).check();
  await part.getByRole("button", { name: "Post: Looking into it" }).click();
  await expect(part.getByRole("status")).toContainText("Posted.");
});

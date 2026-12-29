import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// Horses and people pages. Answers come from scripts/mock-wave4/entities.mjs (sample rows) through scripts/mock-services.mjs;
// result lines come from the same results stand-in the Wave 3 tests use.
const REGISTRY = process.env.REGISTRY_SUPABASE_URL ?? "http://localhost:4010";
const mode = (m: string) => fetch(`${REGISTRY}/rest/v1/rpc/__entities`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: m }) });
test.beforeEach(async () => { await mode("normal").catch(() => undefined); });
// Leave the stand-in answering for the files that run after this one: the last test here switches it to "fail".
test.afterAll(async () => { await mode("normal"); });

test("search every horse and person, open a horse and follow pedigree, people and results", async ({ page }) => {
  await signUpMember(page, "ent-find");
  await page.goto("/horse");
  await expect(page.getByRole("heading", { level: 1, name: "Horses and people" })).toBeVisible();
  await expect(page.getByText(/1,284,331 horses/)).toBeVisible();
  await page.getByLabel("Horse or person name").fill("sample q");
  await expect(page.getByRole("link", { name: /SAMPLE QUICK DASH/ })).toBeVisible();
  await page.getByRole("link", { name: "People", exact: true }).click();
  await expect(page).toHaveURL(/kind=person/);
  await page.getByRole("link", { name: "All", exact: true }).click();
  await page.getByRole("link", { name: /SAMPLE QUICK DASH/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "SAMPLE QUICK DASH" })).toBeVisible();
  await expect(page.getByText("Unclaimed").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "SAMPLE RUSTY DRIFTER" })).toBeVisible();
  await expect(page.getByRole("link", { name: "TESSA QUILLAN" }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Published results" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Claim this horse/ })).toBeVisible();
  await expect(page.getByText(/Sample Barrel Prospect Sale/)).toBeVisible();
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(w).toBeLessThanOrEqual(1);
  await checkA11y(page, "horse page");
  await page.getByRole("link", { name: "SAMPLE RUSTY DRIFTER" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "SAMPLE RUSTY DRIFTER" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Stallion page/ })).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "TESSA QUILLAN" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "TESSA QUILLAN" })).toBeVisible();
  await expect(page.getByText("Unclaimed").first()).toBeVisible();
  await checkA11y(page, "person page");
});

test("horse pages link to the real stallion, sire and person pages", async ({ page }) => {
  await signUpMember(page, "ent-links");
  const sire = encodeURIComponent("SAMPLE RUSTY DRIFTER");
  await page.goto("/horse/c0ffee000002");
  await expect(page.getByRole("link", { name: /Stallion page: programs and fees/ })).toHaveAttribute("href", `/stallions/${sire}`);
  await expect(page.getByRole("link", { name: /Offspring results/ })).toHaveAttribute("href", `/sires/${sire}`);
  await page.goto("/h/c0ffee000001");
  await expect(page).toHaveURL(/\/horse\/c0ffee000001$/);
  await expect(page.getByText("Verified", { exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "TESSA QUILLAN" }).first().click();
  await expect(page).toHaveURL(/\/person\/c0ffee000010$/);
  await expect(page.getByRole("heading", { level: 1, name: "TESSA QUILLAN" })).toBeVisible();
});

test("Find results also shows horse and people pages; empty state when not installed", async ({ page }) => {
  await signUpMember(page, "ent-missing");
  await page.goto("/results/find?q=sample q");
  await expect(page.getByRole("heading", { name: "Horse and people pages" })).toBeVisible();
  await mode("missing");
  await page.goto("/horse?q=sample");
  await expect(page.getByText("Horse and people pages aren't switched on yet")).toBeVisible();
  await mode("fail");
  await page.goto("/horse?q=sample");
  await expect(page.getByText("can't be searched right now")).toBeVisible();
});

// The last test leaves the stand-in failing, and other files in the same run use it too.
test.afterAll(async () => { await mode("normal"); });

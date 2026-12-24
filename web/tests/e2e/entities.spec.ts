import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// Horses and people pages. Answers come from scripts/mock-wave4/entities.mjs (sample rows) through scripts/mock-services.mjs;
// result lines come from the same results stand-in the Wave 3 tests use.
const REGISTRY = process.env.REGISTRY_SUPABASE_URL ?? "http://localhost:4010";
const mode = (m: string) => fetch(`${REGISTRY}/rest/v1/rpc/__entities`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: m }) });
test.beforeEach(async () => { await mode("normal").catch(() => undefined); });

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
  await page.goto("/h/c0ffee000002?tab=about");
  await expect(page.getByRole("link", { name: "Programs and fees" })).toHaveAttribute("href", `/stallions/${sire}`);
  await page.goto("/h/c0ffee000001?tab=connections");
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

test("a person listed under several names has one page, and every result opens its event, producer and town", async ({ page }) => {
  await signUpMember(page, "ent-names");
  await page.goto("/person/c0ffee000012"); // the joined name
  await expect(page).toHaveURL(/\/person\/c0ffee000010$/);
  await expect(page.getByTestId("other-names").getByText("TESSA QUILLAN-SAMPLE", { exact: true })).toBeVisible();
  await expect(page.getByText(/12 identical checks in PRCA and WPRA records, 2019 to 2023/)).toBeVisible();
  await checkA11y(page, "person with other names");
  await page.getByTestId("other-names").getByRole("button", { name: /That isn't me/ }).first().click();
  await page.getByLabel("Why (short)").fill("She is my sister");
  await checkA11y(page, "that isn't me form");
  await page.getByRole("button", { name: "Send claim" }).click();
  await expect(page.getByText("Claim sent")).toBeVisible();
  await page.getByRole("link", { name: "Follow this claim" }).click();
  await expect(page.getByText("This name is a different person").first()).toBeVisible();
  await page.goto("/person/c0ffee000010");
  await page.getByRole("link", { name: "Barrel Race - Open 4D" }).first().click();
  await expect(page).toHaveURL(/\/results\/event\/barrel\/962$/);
  const details = page.getByTestId("event-page");
  await expect(details.getByRole("link", { name: "Sample Arena" })).toBeVisible();
  await details.getByText("Entry details and instructions").click();
  await expect(details.getByText("Office fee $15. No dogs in the arena.")).toBeVisible();
  await checkA11y(page, "event with details");
  await details.getByRole("link", { name: "Sample Barrels LLC" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sample Barrels LLC" })).toBeVisible();
  await expect(page.getByTestId("events-at").getByRole("link", { name: /SGP Barrel Race/ })).toBeVisible();
  const w = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(w).toBeLessThanOrEqual(1);
  await checkA11y(page, "events of one producer");
});

test("the joined person page shows in Spanish", async ({ page, context, baseURL }) => {
  await signUpMember(page, "ent-es");
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.goto("/person/c0ffee000010");
  await expect(page.getByRole("heading", { name: "También aparece como" })).toBeVisible();
  await expect(page.getByText("El dinero nunca se suma dos veces.")).toBeVisible();
  await expect(page.getByText(/12 premios idénticos en los registros de PRCA y WPRA, 2019 a 2023/)).toBeVisible();
});

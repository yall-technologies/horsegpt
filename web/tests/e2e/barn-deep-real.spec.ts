import { test, expect } from "@playwright/test";
import { REAL, signInReal } from "./helpers";

// Real-data saves for the newer in-depth barn tools (shots, mileage) and the weather-driven blanket plan.
// Only runs on a deployed preview with a test account (REAL_* env, see helpers.ts). Test rows say "not real".
test.skip(!REAL, "real-data run only");
const base = () => test.info().project.use.baseURL ?? process.env.BASE_URL ?? "";
const tag = () => `test, not real ${test.info().project.name} ${Date.now().toString(36)}`;

test("shots: log a vaccine for a sample horse, it shows on the shots page", async ({ page }) => {
  await signInReal(page, base());
  await page.goto("/health/shots");
  await page.getByRole("button", { name: "Log a shot, count or test" }).first().click();
  const form = page.getByRole("form", { name: "Log a vaccine, deworming, egg count or Coggins" });
  await form.getByRole("checkbox", { name: "Sample Pepper" }).check();
  await form.locator('input[name="vaccine"]').first().check();
  const note = tag();
  await form.getByLabel("Notes (optional)").fill(note);
  await form.getByRole("button", { name: "Save vaccine" }).click();
  await expect(form.getByRole("button", { name: "Save vaccine" })).toBeEnabled({ timeout: 20_000 });
  await page.screenshot({ path: test.info().outputPath("shots-saved.png"), fullPage: true });
  await page.reload();
  await expect(page.locator("main")).toContainText("Sample Pepper");
  await page.screenshot({ path: test.info().outputPath("shots-after-reload.png"), fullPage: true });
});

test("mileage: log a hauling trip, it stays after reload", async ({ page }) => {
  await signInReal(page, base());
  await page.goto("/money/mileage");
  const form = page.getByRole("form", { name: "Log a hauling trip" });
  const where = `Haul to arena (${tag()})`;
  await form.getByLabel("Where to").fill(where);
  await form.getByLabel("Miles driven").fill("42");
  await form.getByRole("button", { name: "Save trip" }).click();
  await expect(page.locator("main")).toContainText(where, { timeout: 20_000 });
  await page.reload();
  await expect(page.locator("main")).toContainText(where);
  await page.screenshot({ path: test.info().outputPath("mileage-saved.png"), fullPage: true });
});

test("weather + blanket plan: forecast for the barn and a 7-day blanket plan show", async ({ page }) => {
  await signInReal(page, base());
  await page.goto("/weather");
  await expect(page.locator("main")).not.toContainText(/not switched on/i);
  await expect(page.locator("main")).toContainText(/°/);
  await page.screenshot({ path: test.info().outputPath("weather.png"), fullPage: true });
  await page.goto("/tools/blankets");
  await expect(page.locator("main")).not.toContainText(/not switched on/i);
  await expect(page.locator("main")).toContainText(/°/);
  await page.screenshot({ path: test.info().outputPath("blankets.png"), fullPage: true });
});

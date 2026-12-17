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

test("team: clock in and out and leave a hand-off note", async ({ page }) => {
  await signInReal(page, base());
  await page.goto("/barn/team?tab=mine");
  await page.getByRole("button", { name: "Clock in" }).click();
  await expect(page.getByTestId("clock-state")).toContainText("clocked in since");
  await page.getByRole("button", { name: "Clock out" }).click();
  await expect(page.getByTestId("clock-state")).toContainText("clocked out");
  const note = `Hay count is low (${tag()})`;
  await page.getByLabel("Note for the next shift").fill(note);
  await page.getByRole("button", { name: "Leave note" }).click();
  await expect(page.getByRole("list", { name: "Recent hand-off notes" })).toContainText(note);
  await page.screenshot({ path: test.info().outputPath("team-saved.png"), fullPage: true });
});

test("vitals: save a reading for a sample horse, it shows after reload", async ({ page }) => {
  await signInReal(page, base());
  const id = JSON.parse(process.env.REAL_HORSES ?? "{}")["Sample Tuff"];
  await page.goto(`/care/${id}`);
  await page.getByRole("button", { name: "Log vitals or weight" }).first().click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Temperature", { exact: true }).fill("100.4");
  await dlg.getByLabel("Pulse", { exact: true }).fill("36");
  await dlg.getByRole("button", { name: "Save reading" }).click();
  await expect(dlg.getByText(/^Saved for Sample Tuff/)).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: test.info().outputPath("vitals-saved.png"), fullPage: true });
  await page.goto(`/care/${id}`);
  await expect(page.locator("main")).toContainText("100.4");
});

test("money: add an expense split across two sample horses, the split is saved", async ({ page }) => {
  await signInReal(page, base());
  await page.goto("/money");
  await page.getByRole("button", { name: "Add an expense" }).first().click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Amount ($)").fill("120.50");
  await dlg.getByLabel("Category").selectOption("vet");
  await dlg.getByLabel("Paid to").fill(`Sample Vet Clinic (${tag()})`);
  await dlg.getByLabel("Sample Pepper").check();
  await dlg.getByLabel("Sample Tuff").check();
  await dlg.getByRole("button", { name: "Save expense" }).click();
  await expect(dlg.getByText(/Saved \$120\.50 for vet, split between Sample Pepper and Sample Tuff \(\$60\.25 and \$60\.25\)/)).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.locator("main")).toContainText("Sample Vet Clinic");
  await page.screenshot({ path: test.info().outputPath("money-saved.png"), fullPage: true });
});

test("care report: a saved reading shows on the printable report", async ({ page }) => {
  await signInReal(page, base());
  const id = JSON.parse(process.env.REAL_HORSES ?? "{}")["Sample Pepper"];
  await page.goto(`/care/${id}`);
  await page.getByRole("button", { name: "Log vitals or weight" }).first().click();
  await page.getByRole("dialog").getByLabel("Temperature", { exact: true }).fill("100.6");
  await page.getByRole("dialog").getByLabel("Weight", { exact: true }).fill("1107");
  await page.getByRole("dialog").getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByRole("dialog").getByText(/^Saved for Sample Pepper/)).toBeVisible({ timeout: 20_000 });
  await page.goto(`/care/${id}/report`);
  await expect(page.getByRole("heading", { name: "Sample Pepper: care report" })).toBeVisible();
  // Vitals sit in their own table: date, temperature, ..., weight.
  await expect(page.getByRole("row", { name: /^\d{4}-\d{2}-\d{2} 100\.6 1107$/ }).first()).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("care-report.png"), fullPage: true });
});

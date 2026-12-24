import { test, expect } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { MOCK, member, recordFlows } from "./w2c-member";

// Outbreak alerts by state, and the admin add form. These set the member's state and admin role straight in the test
// database, so the real-data run leaves this file out (tests/e2e/run-modes.ts).
recordFlows();

test("alerts: see alerts for my state, change state, an admin adds and removes one", async ({ page }) => {
  await member(page, "alerts", { admin: true, state: "TX" });
  if (!MOCK) {
    await sql(`insert into horsegpt.outbreak_alerts (disease, state, county, reported_on, title, source_name, source_url) values
      ('Strangles', 'TX', 'Sample', current_date - 3, 'Strangles confirmed at a boarding barn', 'Sample State Animal Health Office', 'https://example.test/alerts/' || gen_random_uuid()),
      ('Strangles', 'OK', null, current_date - 3, 'Strangles reported at a show barn', 'Sample State Veterinarian', 'https://example.test/alerts/' || gen_random_uuid())`);
  } else {
    await fetch(`${MOCK}/__w2c?mode=normal&admin=1`);
  }
  await page.goto("/health/alerts");
  await expect(page.getByText(/Texas, your state/)).toBeVisible();
  const list = page.getByRole("list", { name: "Alerts for Texas" });
  await expect(list.getByRole("heading", { name: /^Strangles confirmed/ })).toBeVisible();
  await expect(list.getByRole("link", { name: "Read the report" }).first()).toHaveAttribute("href", /^https:\/\/example\.test\/alerts\//);
  // Oklahoma borders Texas, so its alert shows too, labeled with its own state. "This state only" hides it.
  await expect(list.getByRole("heading", { name: /^Strangles reported at a show barn/ })).toBeVisible();
  await expect(list.getByText(/Last checked|not on file/).first()).toBeVisible();
  await page.goto("/health/alerts?near=0");
  await expect(page.getByRole("heading", { name: /^Strangles reported at a show barn/ })).toHaveCount(0);
  await checkA11y(page, "alerts");
  await page.getByLabel("State", { exact: true }).first().selectOption("OK");
  await page.getByRole("button", { name: "Show alerts" }).click();
  await expect(page.getByRole("heading", { name: /^Strangles reported at a show barn/ })).toBeVisible();
  // Admin adds one.
  const form = page.getByRole("form", { name: "Add an outbreak alert" });
  await form.getByLabel("Disease").fill("Equine influenza");
  await form.getByLabel("Headline").fill("Flu cases at a test arena (sample)");
  await form.getByLabel("Reported by").fill("Sample State Veterinarian");
  await form.getByLabel("Link to the report").fill(`https://example.test/alerts/flu-${Date.now()}`);
  await form.getByRole("button", { name: "Add alert" }).click();
  await expect(page.getByText("Added: Flu cases at a test arena (sample).")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Flu cases at a test arena (sample)" })).toBeVisible();
  await page.getByRole("button", { name: "Remove the alert: Flu cases at a test arena (sample)" }).click();
  await page.getByRole("button", { name: /^Tap again/ }).click();
  await expect(page.getByRole("heading", { name: "Flu cases at a test arena (sample)" })).toHaveCount(0);
});

test("alerts: a member who is not an admin sees no add form", async ({ page }) => {
  await member(page, "alerts-plain", { state: "TX" });
  // The test above adds Texas alerts straight to the database; this one needs a state with none.
  if (!MOCK) await sql(`delete from horsegpt.outbreak_alerts where source_url like 'https://example.test/alerts/%'`);
  await page.goto("/health/alerts?state=TX");
  await expect(page.getByRole("heading", { name: /Add an alert/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /No alerts for Texas/ })).toBeVisible();
});

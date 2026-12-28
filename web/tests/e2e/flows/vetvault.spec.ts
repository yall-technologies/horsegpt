import { randomUUID } from "node:crypto";
import { test, expect, SEED_MEMBER, checkA11y, pageAlert } from "./member";

// Flow: VetVault was a second screen over the records Horse Health keeps. Its old address opens Horse Health, and a vet visit and
// a Coggins test are saved from there with the one record form.
test("VetVault's old address opens Horse Health, where the same records are shown and saved", async ({ page }) => {
  const tag = randomUUID().slice(0, 8);
  await page.goto("/vet/vault");
  await expect(page).toHaveURL(/\/health$/);
  await checkA11y(page, "health");

  await page.getByRole("region", { name: "Your horses" }).getByRole("link", { name: SEED_MEMBER.barnName }).first().click();
  await expect(page).toHaveURL(/\/care\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("listitem").filter({ hasText: SEED_MEMBER.careTitle }).first()).toBeVisible();
  const horse = new URL(page.url()).pathname;

  await page.goto(`${horse}?tab=vet&add=vet_visit`);
  const record = page.getByRole("dialog");
  await record.getByLabel("What happened").selectOption({ label: "Vet visit" });
  await record.getByLabel("Notes").fill(`Checkup ${tag}`);
  await record.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByText(/^Saved: Vet visit/)).toBeVisible();

  await page.goto(`${horse}?tab=vaccines&add=coggins`);
  const coggins = page.getByRole("dialog");
  await coggins.getByLabel("Result").selectOption("Negative");
  await coggins.getByLabel("Notes").fill(`Coggins ${tag}`);
  await coggins.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByText(/^Saved: Coggins test/)).toBeVisible();

  await page.goto(horse);
  const saved = (note: string) => page.getByRole("listitem").filter({ hasText: note }).filter({ visible: true }).first();
  await expect(saved(`Checkup ${tag}`)).toBeVisible();
  await expect(saved(`Coggins ${tag}`)).toContainText("Coggins test");
  await page.goto("/areas/travel");
  await expect(saved(`Coggins ${tag}`)).toContainText("Negative");
  await expect(pageAlert(page)).toHaveCount(0);
});

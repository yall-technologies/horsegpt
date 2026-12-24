import { randomUUID } from "node:crypto";
import { test, expect, SEED_MEMBER, checkA11y, pageAlert } from "./member";

// Flow: VetVault was a second screen over the records Care keeps. Its old address opens Care, and a vet visit and
// a Coggins test are saved there with Care's own form.
test("VetVault's old address opens Care, where the same records are shown and saved", async ({ page }) => {
  const tag = randomUUID().slice(0, 8);
  const day = new Date().toISOString().slice(0, 10);
  await page.goto("/vet/vault");
  await expect(page).toHaveURL(/\/care$/);
  await checkA11y(page, "care");

  await page.getByRole("main").getByRole("link", { name: SEED_MEMBER.barnName }).first().click();
  await expect(page).toHaveURL(/\/care\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("listitem").filter({ hasText: SEED_MEMBER.careTitle }).first()).toBeVisible();
  const horse = new URL(page.url()).pathname;

  await page.goto(`${horse}?tab=vet&add=vet_visit`);
  const record = page.getByRole("dialog");
  await record.getByLabel("What happened").selectOption({ label: "Vet visit" });
  await record.getByLabel("Date").fill(day);
  await record.getByLabel("Notes").fill(`Checkup ${tag}`);
  await record.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByText(/^Saved: Vet visit/)).toBeVisible();

  await page.goto(`${horse}?tab=vaccines&add=coggins`);
  const coggins = page.getByRole("dialog");
  await coggins.getByLabel("Date").fill(day);
  await coggins.getByLabel("Result").fill("Negative");
  await coggins.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByText(/^Saved: Coggins test/)).toBeVisible();

  await page.goto(horse);
  for (const title of [`Checkup ${tag}`, "Coggins test"]) await expect(page.getByRole("listitem").filter({ hasText: title }).filter({ visible: true }).first()).toBeVisible();
  await expect(pageAlert(page)).toHaveCount(0);
});

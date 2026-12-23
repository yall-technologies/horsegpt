import { randomUUID } from "node:crypto";
import { test, expect, SEED_MEMBER, checkA11y, pageAlert } from "./member";

// Flow: VetVault shows the horse's real care records, and what is saved there lands in the same records Care shows.
test("VetVault and Care show the same records", async ({ page }) => {
  const tag = randomUUID().slice(0, 8);
  const day = new Date().toISOString().slice(0, 10);
  await page.goto("/vet/vault");
  await expect(page.getByRole("listitem").filter({ hasText: SEED_MEMBER.careTitle }).first()).toBeVisible();
  await checkA11y(page, "vetvault");

  const horseId = await page.locator("select[name=animal_id]").inputValue();
  const record = page.locator("form").filter({ hasText: "VetVault record" });
  await record.getByLabel("Kind").selectOption({ label: "Vet visit" });
  await record.getByLabel("Date").fill(day);
  await record.getByLabel("Title").fill(`Checkup ${tag}`);
  await record.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("VetVault record saved.")).toBeVisible();

  const coggins = page.locator("form").filter({ hasText: "Coggins title" });
  await coggins.getByLabel("Coggins title").fill(`Coggins ${tag}`);
  await coggins.getByLabel("Test date").fill(day);
  await coggins.getByLabel("Result").selectOption("Negative");
  await coggins.getByRole("button", { name: "Save Coggins and photo" }).click();
  await expect(page.getByText("Coggins saved.")).toBeVisible();

  await page.reload();
  for (const title of [`Checkup ${tag}`, `Coggins ${tag}`]) await expect(page.getByRole("listitem").filter({ hasText: title })).toBeVisible();
  await expect(pageAlert(page)).toHaveCount(0);
  await page.goto(`/care/${horseId}`);
  await expect(page.getByText(`Checkup ${tag}`).filter({ visible: true }).first()).toBeVisible();
});

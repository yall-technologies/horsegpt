import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// My Horses W12 on made-up "TEST" horses: pick two horses with the picker and compare them (S02, S20); order a DNA
// kit and see the dated steps, then a parent the lab excluded (S18).
test("compare two horses and follow a DNA order", async ({ page }) => {
  const email = await signUpMember(page, "compare");
  const rows = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name, breed, sire)
    select u.id, x.n, x.b, 'Quarter Horse', 'TEST Shared Sire' from auth.users u, (values ('TEST Compare One', 'Uno'), ('TEST Compare Two', 'Dos')) x(n, b)
    where u.email = $1 returning id`, [email]);

  await page.goto("/horses/compare");
  await expect(page.getByRole("heading", { name: "Pick two horses to compare." })).toBeVisible();
  await page.getByRole("button", { name: "Pick horses" }).click();
  const sheet = page.getByRole("dialog", { name: "Pick horses" });
  await sheet.getByLabel("Find a horse").fill("TEST Compare");
  await sheet.getByRole("region", { name: "All horses" }).getByRole("button", { name: /^Uno/ }).click();
  await sheet.getByRole("region", { name: "All horses" }).getByRole("button", { name: /^Dos/ }).click();
  await sheet.getByRole("button", { name: "Done (2)" }).click();
  await expect(page.getByText("Picked 2 horses: Uno and Dos.")).toBeVisible();
  await page.getByRole("button", { name: "Compare" }).click();
  const table = page.getByRole("table", { name: "Two horses side by side" });
  await expect(table.getByRole("row", { name: /Sire TEST Shared Sire TEST Shared Sire/ })).toBeVisible();
  await checkA11y(page, "horse-compare");

  await page.goto(`/horses/a-${rows[0]!.id}/dna`);
  await expect(page.getByRole("heading", { name: "This horse has no papers on file." })).toBeVisible();
  await checkA11y(page, "horse-dna-start");
  await page.getByRole("button", { name: "Order DNA kit" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Kit ordered" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kit ordered" })).toBeVisible();
  const [o] = await sql<{ id: string }>(`select id from horsegpt.dna_orders where animal_id = $1`, [rows[0]!.id]);
  await sql(`update horsegpt.dna_orders set status = 'not_matched', sire_ok = false where id = $1`, [o!.id]);
  await page.reload();
  await expect(page.getByText("The lab excluded the sire on file.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Change the parent on file" })).toBeVisible();
  await checkA11y(page, "horse-dna-mismatch");
});

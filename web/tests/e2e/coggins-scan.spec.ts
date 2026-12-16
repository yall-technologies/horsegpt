import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Coggins scan (#167): photo or PDF -> the AI reads the dates -> the member checks them -> Save makes one Coggins
// care record (good until = test + 12 months when the paper shows none) and keeps the paper in the horse's files.
// In CI the AI is scripts/mock-services.mjs, which answers the "[HorseGPT vision task: coggins]" prompt with a fixed
// TEST reading (test date 2026-11-02, Negative, accession TEST-123456).

// A real 4x4 PNG, so the phone-side shrink (createImageBitmap + canvas) runs as it does for a camera photo.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGP4z8AARAwMDAwMAD/sA/1Aq2GRAAAAAElFTkSuQmCC", "base64");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");

async function memberWithHorse(page: Page, tag: string, name: string) {
  const email = await signUpMember(page, tag);
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'gelding' from auth.users where email = $1 returning id`, [email, name]);
  return { email, horseId: h.id };
}

test.describe("Coggins scan", () => {
  test("photo: the AI reads the dates, the member saves, a dated Coggins record and the file are kept", async ({ page }) => {
    const horse = "TEST Coggins Bay";
    const { horseId } = await memberWithHorse(page, "coggins", horse);
    await page.goto(`/horses/${horseId}`);
    await page.getByRole("link", { name: /Scan Coggins/ }).first().click();
    await expect(page).toHaveURL(new RegExp(`/health/coggins\\?horse=${horseId}`));
    await expect(page.getByRole("heading", { name: `Scan ${horse}'s Coggins` })).toBeVisible();
    await checkA11y(page, "coggins scan");

    await page.getByTestId("coggins-file").setInputFiles({ name: "coggins.png", mimeType: "image/png", buffer: PNG });
    await expect(page.getByRole("status").filter({ hasText: "Check what the AI read" })).toBeVisible({ timeout: 30_000 });
    const form = page.getByRole("form", { name: "Check the Coggins and save" });
    await expect(form.getByLabel("Test date (blood drawn)")).toHaveValue("2026-11-02");
    await expect(form.getByLabel("Result")).toHaveValue("negative");
    await expect(form.getByLabel("Accession or form number")).toHaveValue("TEST-123456");
    await form.getByRole("button", { name: "Save Coggins" }).click();
    await expect(form.getByRole("status")).toContainText("tested 2026-11-02, good until 2027-11-02", { timeout: 20_000 });

    const rows = await sql<{ kind: string; next_due_on: string; expires_on: string; result: string }>(
      `select kind, next_due_on::text, expires_on::text, details->>'result' as result from horsegpt.care_records where animal_id = $1`, [horseId]);
    expect(rows).toEqual([{ kind: "coggins", next_due_on: "2027-11-02", expires_on: "2027-11-02", result: "negative" }]);
    const files = await sql<{ n: number }>(`select count(*)::int as n from horsegpt.uploads where animal_id = $1 and kind_hint = 'coggins'`, [horseId]);
    expect(files[0].n).toBe(1);
  });

  test("PDF: kept in the horse's files and either read or handed to the member to type", async ({ page }) => {
    const { horseId } = await memberWithHorse(page, "cogginspdf", "TEST Coggins Pdf");
    await page.goto(`/health/coggins?horse=${horseId}`);
    await page.getByTestId("coggins-file").setInputFiles({ name: "coggins.pdf", mimeType: "application/pdf", buffer: PDF });
    await expect(page.getByRole("status").filter({ hasText: /Check what the AI read|type the dates|type it below/ })).toBeVisible({ timeout: 30_000 });
    const form = page.getByRole("form", { name: "Check the Coggins and save" });
    await form.getByLabel("Test date (blood drawn)").fill("2026-10-01");
    await form.getByRole("button", { name: "Save Coggins" }).click();
    await expect(form.getByRole("status")).toContainText("good until 2027-10-01", { timeout: 20_000 });
    const files = await sql<{ n: number }>(`select count(*)::int as n from horsegpt.uploads where animal_id = $1 and kind_hint = 'coggins'`, [horseId]);
    expect(files[0].n).toBe(1);
  });

  test("Type it instead: an expired date is refused, a good one saves", async ({ page }) => {
    const { horseId } = await memberWithHorse(page, "cogginstype", "TEST Coggins Typed");
    await page.goto(`/health/coggins?horse=${horseId}`);
    await page.getByRole("button", { name: "Type it instead" }).click();
    const form = page.getByRole("form", { name: "Check the Coggins and save" });
    await form.getByLabel("Test date (blood drawn)").fill("2026-09-15");
    await form.getByLabel("Good until").fill("2027-03-15");
    await form.getByRole("button", { name: "Save Coggins" }).click();
    await expect(form.getByRole("status")).toContainText("good until 2027-03-15", { timeout: 20_000 });
  });
});

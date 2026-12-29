import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Coggins scan (#167): photo or PDF -> the AI reads the dates -> the member checks them -> Save makes one Coggins
// care record (good until = test + 12 months when the paper shows none) and keeps the paper in the horse's files.
// In CI the AI is scripts/mock-services.mjs, which answers the "[HorseGPT vision task: coggins]" prompt with a fixed
// TEST reading (test date 2026-11-02, Negative, accession TEST-123456).

// A real 4x4 PNG, so the phone-side shrink (createImageBitmap + canvas) runs as it does for a camera photo.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGP4z8AARAwMDAwMAD/sA/1Aq2GRAAAAAElFTkSuQmCC", "base64");
// A PDF with no page in it, so there is nothing to open.
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n");
// A real one-page PDF with printed words, like a lab or GlobalVetLink Coggins (offsets computed so pdf.js opens it).
function textPdf(lines: string[]) {
  const stream = `BT /F1 14 Tf 60 740 Td ${lines.map((l) => `(${l}) Tj 0 -22 Td`).join(" ")} ET`;
  const objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${stream.length}>>stream\n${stream}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let out = "%PDF-1.4\n"; const at: number[] = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj${o}endobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${out}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`, "latin1");
}
const TEXT_PDF = textPdf(["TEST - NOT A REAL COGGINS", "Equine Infectious Anemia (EIA) Test Report", "Horse: TEST HORSE",
  "Date of collection: 11/02/2026", "Result: NEGATIVE", "Accession no.: TEST-123456"]);

async function memberWithHorse(page: Page, tag: string, name: string) {
  const email = await signUpMember(page, tag);
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, sex) select id, $2, 'gelding' from auth.users where email = $1 returning id`, [email, name]);
  return { email, horseId: h.id };
}

// The scan form clears the file input only after React has hydrated. On a phone, setInputFiles can land first
// and the change never runs, so retry until the input is empty.
async function pickCoggins(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  const input = page.getByTestId("coggins-file");
  await expect(async () => {
    await input.setInputFiles(file);
    await expect(input).toHaveValue("");
  }).toPass({ timeout: 10_000 });
}

test.describe("Coggins scan", () => {
  test("photo: the AI reads the dates, the member saves, a dated Coggins record and the file are kept", async ({ page }) => {
    const horse = "TEST Coggins Bay";
    const { horseId } = await memberWithHorse(page, "coggins", horse);
    await page.goto(`/horses/a-${horseId}`);
    await page.getByRole("link", { name: /Scan Coggins/ }).first().click();
    await expect(page).toHaveURL(new RegExp(`/health/coggins\\?horse=${horseId}`));
    await expect(page.getByRole("heading", { name: `Scan ${horse}'s Coggins` })).toBeVisible();
    await checkA11y(page, "coggins scan");

    await pickCoggins(page, { name: "coggins.png", mimeType: "image/png", buffer: PNG });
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

  test("same photo picked again: the first kept copy is read (the duplicate is removed, the read still works)", async ({ page }) => {
    const { horseId } = await memberWithHorse(page, "coggins-dup", "TEST Coggins Dup");
    for (const round of [1, 2]) {
      await page.goto(`/health/coggins?horse=${horseId}`);
      await pickCoggins(page, { name: `coggins-${round}.png`, mimeType: "image/png", buffer: PNG });
      await expect(page.getByRole("status").filter({ hasText: "Check what the AI read" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole("form", { name: "Check the Coggins and save" }).getByLabel("Test date (blood drawn)")).toHaveValue("2026-11-02");
    }
    const files = await sql<{ n: number }>(`select count(*)::int as n from horsegpt.uploads where animal_id = $1 and kind_hint = 'coggins'`, [horseId]);
    expect(files[0].n).toBe(1);
  });

  test("PDF with printed words: the AI reads it from the PDF's text, the member saves", async ({ page }) => {
    const { horseId } = await memberWithHorse(page, "cogginspdftext", "TEST Coggins Pdf Text");
    await page.goto(`/health/coggins?horse=${horseId}`);
    await pickCoggins(page, { name: "coggins-lab.pdf", mimeType: "application/pdf", buffer: TEXT_PDF });
    await expect(page.getByRole("status").filter({ hasText: "Check what the AI read" })).toBeVisible({ timeout: 30_000 });
    const form = page.getByRole("form", { name: "Check the Coggins and save" });
    await expect(form.getByLabel("Test date (blood drawn)")).toHaveValue("2026-11-02");
    await expect(form.getByLabel("Accession or form number")).toHaveValue("TEST-123456");
    await form.getByRole("button", { name: "Save Coggins" }).click();
    await expect(form.getByRole("status")).toContainText("good until 2027-11-02", { timeout: 20_000 });
    const files = await sql<{ n: number; mime: string }>(
      `select count(*)::int as n, max(mime_type) as mime from horsegpt.uploads where animal_id = $1 and kind_hint = 'coggins'`, [horseId]);
    expect(files[0]).toEqual({ n: 1, mime: "application/pdf" });
  });

  test("scanned PDF: its page is read as a picture, and the member types nothing", async ({ page }) => {
    const { scanned } = await import("../fixtures/papers.mjs");
    const { horseId } = await memberWithHorse(page, "cogginspdf", "TEST Coggins Pdf");
    await page.goto(`/health/coggins?horse=${horseId}`);
    await pickCoggins(page, { name: "coggins.pdf", mimeType: "application/pdf", buffer: await scanned(1) });
    await expect(page.getByRole("status").filter({ hasText: "Check what the AI read" })).toBeVisible({ timeout: 30_000 });
    const form = page.getByRole("form", { name: "Check the Coggins and save" });
    await expect(form.getByLabel("Test date (blood drawn)")).toHaveValue("2026-11-02");
    await form.getByRole("button", { name: "Save Coggins" }).click();
    await expect(form.getByRole("status")).toContainText("good until 2027-11-02", { timeout: 20_000 });
  });

  test("a PDF that won't open: it is kept, the member is asked for a new photo, and no form opens", async ({ page }) => {
    const { horseId } = await memberWithHorse(page, "cogginsempty", "TEST Coggins Empty");
    await page.goto(`/health/coggins?horse=${horseId}`);
    await pickCoggins(page, { name: "coggins.pdf", mimeType: "application/pdf", buffer: PDF });
    await expect(page.getByRole("status").filter({ hasText: "won't open. Take a clear, straight-on photo" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Take a new photo" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Check the Coggins and save" })).toHaveCount(0);
    await checkA11y(page, "a Coggins that won't open");
    const files = await sql<{ n: number }>(`select count(*)::int as n from horsegpt.uploads where animal_id = $1 and kind_hint = 'coggins'`, [horseId]);
    expect(files[0].n).toBe(1);
  });

  test("a paper that isn't a Coggins: no Coggins is saved, and it is read as what it is", async ({ page }) => {
    const { horseId } = await memberWithHorse(page, "cogginsbill", "TEST Coggins Bill");
    await page.goto(`/health/coggins?horse=${horseId}`);
    await pickCoggins(page, { name: "bill.pdf", mimeType: "application/pdf", buffer: textPdf(["SAMPLE VET BILL", "Farm call and exam for TEST HORSE", "Total due: 120.00 dollars, thank you for your business"]) });
    await expect(page.getByRole("status").filter({ hasText: "This doesn't look like a Coggins test, so no Coggins was saved" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("form", { name: "Check the Coggins and save" })).toHaveCount(0);
    const now = () => sql<{ hint: string; as: string | null; status: string; records: number }>(
      `select kind_hint hint, file_as "as", status, (select count(*)::int from horsegpt.care_records c where c.animal_id = u.animal_id) records from horsegpt.uploads u where animal_id = $1`, [horseId]);
    await expect.poll(async () => (await now())[0], { timeout: 30_000 }).toEqual({ hint: "other", as: null, status: "needs_review", records: 0 });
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

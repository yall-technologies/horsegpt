import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// An uploaded health paper is filed by its printed title: a Coggins with the test's name spelled out is a Coggins,
// and a travel health certificate that mentions the test is not. The pretend AI (scripts/mock-services.mjs) answers
// with the title printed in the PDF. All papers here are made up.

/** A one-page PDF with printed words, long enough to be read from its text. */
function paperPdf(title: string) {
  const lines = [`[paper title: ${title}]`, "TEST PAPER. NOT A REAL RECORD", ...Array.from({ length: 9 }, (_, i) => `Sample line ${i + 1} of a made-up paper for a click test`)];
  const stream = `BT /F1 12 Tf 60 740 Td ${lines.map((l) => `(${l}) Tj 0 -22 Td`).join(" ")} ET`;
  const objs = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${stream.length}>>stream\n${stream}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let out = "%PDF-1.4\n";
  const at = objs.map((o, i) => { const start = out.length; out += `${i + 1} 0 obj${o}endobj\n`; return start; });
  const table = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}`;
  return Buffer.from(`${out}trailer<</Size ${objs.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF\n`, "latin1");
}

/** Adds the paper as a member does, and waits until the reading queue has filed it. */
async function addPaper(page: Page, email: string, name: string, title: string) {
  // Each run of the queue reads only a few papers, oldest first: papers other tests left waiting step aside.
  await sql("update horsegpt.extraction_jobs set run_after = now() + interval '1 hour' where status = 'queued'");
  await page.goto("/add-results?how=pdf");
  const picked = page.getByRole("list", { name: "Picked files" });
  await expect(async () => {
    await page.locator("input[type=file]").setInputFiles({ name, mimeType: "application/pdf", buffer: paperPdf(title) });
    await expect(picked).toContainText(name, { timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await page.locator("form", { has: picked }).locator("button[type=submit]").click();
  const filed = () => sql<{ id: string; kind: string }>(
    `select u.id, u.kind_detected as kind from horsegpt.uploads u join auth.users m on m.id = u.owner_id where m.email = lower($1) and u.file_name = $2 and u.kind_detected is not null`, [email, name]);
  await expect.poll(async () => (await filed()).length, { timeout: 20_000 }).toBe(1);
  return (await filed())[0];
}

test("an uploaded paper is filed by what its title says it is", async ({ page }) => {
  test.slow(); // two uploads, each read by the queue
  const email = await signUpMember(page, "cogtitle");
  const [horse] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex) select id, 'TEST Title Bay', 'mare' from auth.users where email = lower($1) returning id`, [email]);
  const lab = await addPaper(page, email, "lab-paper.pdf", "EQUINE INFECTIOUS ANEMIA LABORATORY TEST");
  expect(lab.kind).toBe("coggins");
  const travel = await addPaper(page, email, "travel-paper.pdf", "Certificate of Veterinary Inspection, EIA test date");
  await checkA11y(page, "an added paper");
  expect(travel.kind).toBe("health_certificate");

  await sql("update horsegpt.uploads set animal_id = $1 where id = any($2::uuid[])", [horse.id, [lab.id, travel.id]]);
  await page.goto(`/horses/a-${horse.id}?tab=files`);
  const row = (name: string) => page.getByRole("listitem").filter({ hasText: name });
  await expect(row("lab-paper.pdf").first()).toContainText("Coggins");
  await expect(row("travel-paper.pdf").first()).toContainText("Health certificate");
});

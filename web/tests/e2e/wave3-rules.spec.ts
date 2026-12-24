import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Wave 3, rules area: #191 rulebooks, #192 medication rules, #185 show patterns, #171 racing partnerships,
// flow "Check a rule, drug or piece of tack" (rule search -> medication page -> chat handoff).

async function userIdOf(email: string) {
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = lower($1)`, [email]);
  return u.id;
}

async function search(page: Page, label: RegExp, words: string) {
  await page.getByRole("textbox", { name: label }).fill(words);
  await page.getByRole("button", { name: "Search", exact: true }).click();
}

test("rules list: pick an association and open its official rulebook page", async ({ page }) => {
  await signUpMember(page, "rules-list");
  await page.goto("/rules");
  await expect(page.getByRole("heading", { level: 1, name: "Rules" })).toBeVisible();
  for (const short of ["NBHA", "WPRA", "PRCA", "AQHA", "USEF", "FEI", "NHSRA"]) {
    await expect(page.getByRole("link", { name: new RegExp(`^${short}\\b`) })).toBeVisible();
  }
  await checkA11y(page, "/rules");
  await page.getByRole("link", { name: /National Reining Horse Association/ }).click();
  await expect(page).toHaveURL(/\/rules\/nrha$/);
  await expect(page.getByRole("heading", { level: 1, name: "NRHA rules" })).toBeVisible();
  const book = page.getByTestId("rulebook-link");
  await expect(book).toHaveAttribute("href", /^https:\/\/nrha\.com\/.+Handbook\.pdf$/);
  await expect(book).toHaveAttribute("target", "_blank");
  await expect(page.getByText(/Edition: 2026-2027/)).toBeVisible();
  await expect(page.getByRole("link", { name: /reining patterns/i })).toHaveAttribute("href", /nrha\.com\/.+patterns\.pdf$/);
  await checkA11y(page, "/rules/nrha");
});

test("rule search with no loaded passages offers Ask in chat", async ({ page }) => {
  await signUpMember(page, "rules-none");
  await page.goto("/rules/nbha");
  const words = `zqx${randomUUID().slice(0, 6)} knocked barrel`;
  await search(page, /Search NBHA rules/, words);
  await expect(page.getByTestId("rules-none")).toContainText("No loaded rulebook passages match");
  await checkA11y(page, "/rules/nbha search none");
  const ask = page.getByRole("link", { name: "Ask in chat" });
  await expect(ask).toHaveAttribute("href", /^\/chat\?q=NBHA%20rules/);
  await ask.click();
  await expect(page).toHaveURL(/\/chat\?q=/);
  await expect(page.getByRole("textbox").first()).toHaveValue(new RegExp(`NBHA rules: ${words}`));
});

test("rule search shows a loaded passage with its source", async ({ page }) => {
  const word = `zebrafoo${randomUUID().slice(0, 6)}`;
  const [src] = await sql<{ id: string }>(
    `insert into horsegpt.knowledge_sources (title, publisher, year, url, kind) values ('Test Rulebook', 'NBHA', 2026, 'https://nbha.com/official-rulebook/', 'rulebook') returning id`);
  await sql(`insert into horsegpt.knowledge_chunks (source_id, seq, heading, body) values ($1, 0, 'Knocked barrels', $2)`,
    [src.id, `A knocked barrel is a five second penalty. ${word} test passage.`]);
  try {
    await signUpMember(page, "rules-hit");
    await page.goto("/rules");
    await search(page, /Rule, drug or piece of tack/, word);
    await expect(page.getByText("1 passage from loaded rulebooks")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Knocked barrels" })).toBeVisible();
    await expect(page.getByRole("link", { name: "NBHA, Test Rulebook, 2026" })).toHaveAttribute("href", "https://nbha.com/official-rulebook/");
    await checkA11y(page, "/rules search hit");
  } finally {
    await sql(`delete from horsegpt.knowledge_sources where id = $1`, [src.id]);
  }
});

test("medication page: check-with-your-vet line, cited links, ask chat about a drug", async ({ page }) => {
  await signUpMember(page, "rules-meds");
  await page.goto("/rules");
  await page.getByRole("link", { name: /Medication rules/ }).click();
  await expect(page).toHaveURL(/\/rules\/medication$/);
  await expect(page.getByTestId("check-vet")).toContainText("Always check the current rule with the association and your vet");
  await expect(page.locator("#usef")).toContainText("Equine Drugs and Medications Program");
  await expect(page.locator("#usef").getByRole("link", { name: "USEF Drugs & Medications" }).first()).toHaveAttribute("href", "https://www.usef.org/compete/regulation/drugs-medications");
  await expect(page.locator("#fei")).toContainText("Controlled Medication");
  await expect(page.locator("#aqha").getByRole("link", { name: "AQHA medications database" }).first()).toHaveAttribute("href", "https://www.aqha.com/aqha-medications-database");
  await expect(page.getByText(/checked Dec 16, 2026/).first()).toBeVisible();
  await checkA11y(page, "/rules/medication");
  await page.getByLabel("Drug or product name").fill("Is phenylbutazone allowed at a USEF show?");
  await page.getByRole("button", { name: "Ask in chat" }).click();
  await expect(page).toHaveURL(/\/chat\?q=Is\+phenylbutazone/);
  await expect(page.getByRole("textbox").first()).toHaveValue(/phenylbutazone/);
});

test("patterns: barrel pattern drawing, practice mode, save your own pattern", async ({ page }) => {
  await signUpMember(page, "rules-pat");
  await page.goto("/rules/patterns");
  const svg = page.locator("svg[data-pattern-svg]");
  await expect(svg).toBeVisible();
  await expect(svg.locator("title")).toHaveText("Cloverleaf barrel pattern");
  await expect(page.getByText("Barrel 1 to barrel 2: 90 feet")).toBeVisible();
  await checkA11y(page, "/rules/patterns");
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Step 1 of 5/ })).toBeVisible();
  await expect(page.locator('li[aria-current="step"]')).toContainText("Cross the start line");
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Step 2 of 5/ })).toBeVisible();
  await page.getByRole("button", { name: "Stop" }).click();

  await page.getByRole("link", { name: "Pole bending", exact: true }).click();
  await expect(page.locator("svg[data-pattern-svg] title")).toHaveText("Pole bending pattern");

  await expect(page.getByTestId("no-saved")).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("NRHA Pattern 5 for Saturday");
  await page.getByLabel("Class or discipline (optional)").fill("Reining");
  await page.getByLabel("Or a link (optional)").fill("https://nrha.com/wp-content/uploads/2026/01/patterns.pdf");
  await page.getByRole("button", { name: "Save pattern" }).click();
  await expect(page.getByText("Pattern saved to your notes.")).toBeVisible();
  await expect(page.getByText("NRHA Pattern 5 for Saturday")).toBeVisible();

  // A photo of a posted pattern goes to the member's private files.
  await page.getByLabel("Name", { exact: true }).fill("Posted trail pattern");
  await page.getByLabel("Photo or PDF (optional)").setInputFiles({ name: "pattern.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
  await page.getByRole("button", { name: "Save pattern" }).click();
  await expect(page.getByText("Pattern saved to your notes.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open pattern.png" })).toHaveAttribute("href", /records/);
  await page.getByRole("button", { name: "Remove Posted trail pattern" }).click();
  await page.getByRole("button", { name: /^Tap again/ }).click();
  await expect(page.getByText("Pattern removed.")).toBeVisible();
  await expect(page.getByText("Posted trail pattern")).toHaveCount(0);
});

test("racing partnership on a seeded horse with shares", async ({ page }) => {
  const email = await signUpMember(page, "rules-race");
  const uid = await userIdOf(email);
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, jobs) values ($1, 'SAMPLE QUICK DASH', '{competing}') returning id`, [uid]);
  await sql(`insert into horsegpt.racing_partnerships (animal_id, name, expense_note, updated_by) values ($1, 'Bug Racing Partners', 'Split by share; manager pays bills monthly.', $2)`, [h.id, uid]);
  await sql(`insert into horsegpt.racing_partners (animal_id, seq, name, share_pct, is_managing) values ($1, 0, 'Casey Rider', 50, true), ($1, 1, 'Dale Ames', 30, false), ($1, 2, 'Lee Park', 20, false)`, [h.id]);

  await page.goto(`/horses/a-${h.id}/people/shares`);
  await page.getByRole("link", { name: "See or set up its racing partnership" }).click();
  await expect(page).toHaveURL(new RegExp(`/horses/a-${h.id}/people/shares/racing`));
  await expect(page.getByRole("heading", { name: "Bug Racing Partners" })).toBeVisible();
  const table = page.getByRole("table");
  await expect(table.getByRole("row", { name: /Casey Rider.*Managing partner.*50%/ })).toBeVisible();
  await expect(table.getByRole("row", { name: /Dale Ames.*30%/ })).toBeVisible();
  await expect(page.getByRole("paragraph").filter({ hasText: "Split by share; manager pays bills monthly." })).toBeVisible();
  await expect(page.getByRole("link", { name: /race record/ })).toHaveAttribute("href", "/results/horse/barrel/sample%20quick%20dash");
  await checkA11y(page, "racing partnership");

  // Change the shares: must total 100, then pick a new managing partner.
  await page.getByLabel("Share %").nth(0).fill("60");
  await page.getByRole("button", { name: "Save partnership" }).click();
  await expect(page.getByText(/Shares add up to 110%/)).toBeVisible();
  await page.getByLabel("Share %").nth(1).fill("20");
  await page.getByLabel("Managing partner").nth(1).check();
  await page.getByRole("button", { name: "Save partnership" }).click();
  await expect(page.getByText("The racing partnership is up to date.")).toBeVisible();
  await page.reload();
  await expect(table.getByRole("row", { name: /Casey Rider.*60%/ })).toBeVisible();
  await expect(table.getByRole("row", { name: /Dale Ames.*Managing partner.*20%/ })).toBeVisible();
});

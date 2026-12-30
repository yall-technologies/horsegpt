import { expect, test, type Locator, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Every screen where a member can save a Coggins: a positive is a red warning that stays, never a plain or green "Saved",
// never "good until", and books no usual next test. All data here is made up.
async function horse(page: Page, lang: "en" | "es" = "en") {
  const email = await signUpMember(page, "positive");
  const [{ id }] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, sex) select id, 'Sample Dusty', 'gelding' from auth.users where email = $1 returning id", [email]);
  if (lang === "es") await page.context().addCookies([{ name: "hg_lang", value: "es", url: page.url() }]);
  return id;
}
const saved = async (id: string) => (await sql<{ result: string | null; next: string | null; until: string | null; findings: string | null }>(
  "select details->>'result' result, next_due_on::text next, expires_on::text until, details->>'findings' findings from horsegpt.care_records where animal_id = $1 and kind = 'coggins' order by created_at", [id]));
const booked = (id: string) => sql("select id from horsegpt.calendar_events where animal_id = $1", [id]);

async function warns(said: Locator, es = false) {
  await expect(said).toContainText(es ? "Llama a tu veterinario ahora".toLowerCase() : "call your vet now", { timeout: 20_000 });
  await expect(said).toContainText(es ? "POSITIVO" : "reads POSITIVE");
  await expect(said).toContainText(es ? "Mira el papel" : "Look at the paper");
  await expect(said).not.toContainText(/good until|on the calendar|vale hasta/);
  await expect(said).toHaveClass(/bg-error-soft/);
}
async function addRecord(page: Page, result: "Positive" | "Negative", next?: string) {
  const form = page.locator("form:has(select[name=kind]):has([name=cost])");
  await form.locator("select[name=kind]").selectOption("coggins");
  await form.locator("select[name=result]").selectOption(result);
  if (next) await form.locator("select[name=next]").selectOption(next);
  await form.locator("button[type=submit]").click();
  return form.getByRole("status").filter({ hasText: /POSITIV/ });
}

test.beforeEach(() => { test.setTimeout(90_000); });

for (const lang of ["en", "es"] as const) {
  test(`Add a record keeps the warning on screen (${lang})`, async ({ page }) => {
    const id = await horse(page, lang);
    await page.goto(`/care/${id}?tab=vaccines&add=1`);
    const said = await addRecord(page, "Positive");
    await warns(said, lang === "es");
    await page.waitForTimeout(7000); // the short message at the top goes away after 6 seconds; this must not
    await expect(said).toBeVisible();
    if (lang === "en") await checkA11y(page, "add a positive coggins");
    expect(await saved(id)).toEqual([{ result: "Positive", next: null, until: null, findings: null }]);
    expect(await booked(id)).toHaveLength(0);
  });
  test(`the Coggins page (${lang})`, async ({ page }) => {
    const id = await horse(page, lang);
    await page.goto(`/health/coggins?horse=${id}`);
    await page.getByTestId("coggins-scan").getByRole("button", { name: /^(Type it instead|Escr)/ }).click();
    await page.locator("#cg-test").fill("2026-11-02");
    await page.locator("#cg-res").selectOption("positive");
    await page.locator("form:has(#cg-test) button[type=submit]").click();
    await warns(page.locator("form:has(#cg-test)").getByRole("status"), lang === "es");
    expect(await saved(id)).toEqual([{ result: "positive", next: null, until: null, findings: null }]);
    expect(await booked(id)).toHaveLength(0);
  });
}

test("Add a record on an area page, with a next test the member picked", async ({ page }) => {
  const id = await horse(page);
  await page.goto("/areas/travel?add=coggins");
  const said = await addRecord(page, "Positive", "3m");
  await expect(said).toContainText("reads POSITIVE", { timeout: 20_000 });
  await expect(said).toContainText("Next one is on the calendar for");
  await expect(said).toHaveClass(/bg-error-soft/);
  expect((await saved(id))[0].next).not.toBeNull();
});

test("the shots page", async ({ page }) => {
  const id = await horse(page);
  await page.goto("/health/shots");
  await page.getByRole("button", { name: "Log a shot, count or test" }).click();
  const form = page.getByRole("form", { name: "Log a vaccine, deworming, egg count or Coggins" });
  await form.locator("select[name=kind]").selectOption("coggins");
  await form.getByRole("checkbox", { name: "Sample Dusty" }).check();
  await form.locator("select[name=result]").selectOption("Positive");
  await form.locator("button[type=submit]").click();
  const said = form.getByRole("status");
  await expect(said).toContainText("A positive test means this horse can't travel or show", { timeout: 20_000 });
  await expect(said).toContainText("Look at the paper");
  await expect(said).toHaveClass(/bg-error-soft/);
  expect(await booked(id)).toHaveLength(0);
});

test("a saved negative changed to positive", async ({ page }) => {
  const id = await horse(page);
  await page.goto(`/care/${id}?tab=vaccines&add=1`);
  await addRecord(page, "Negative");
  await expect(page.locator("p.fixed[role=status]")).toContainText("Saved: Coggins test", { timeout: 20_000 }); // a negative is as before
  await page.goto(`/care/${id}?tab=vaccines`);
  await page.getByRole("button", { name: /^Change/ }).first().click();
  const form = page.locator("form:has([name=next_due_on])");
  await form.locator("select[name=result]").selectOption("Positive");
  await form.getByRole("button", { name: "Save the change" }).click();
  await warns(page.getByRole("status").filter({ hasText: "Changed." }));
});

test("quick log", async ({ page }) => {
  const id = await horse(page);
  await page.goto(`/log?q=${encodeURIComponent("Sample Dusty coggins came back positive")}`);
  const card = page.getByRole("region", { name: "Confirm" });
  await expect(card.getByRole("alert").first()).toContainText("reads POSITIVE");
  await card.getByRole("button", { name: "Save record" }).click();
  const said = page.locator("div.fixed[role=status]");
  await expect(said).toContainText("reads POSITIVE", { timeout: 20_000 });
  await expect(said).toContainText("Look at the paper");
  await expect(card.getByRole("alert").first()).toBeVisible();
  expect(await saved(id)).toEqual([{ result: null, next: null, until: null, findings: "Sample Dusty coggins came back positive" }]);
});

test("a due Coggins marked done with a note that says positive", async ({ page }) => {
  const id = await horse(page);
  await page.goto(`/care/${id}?tab=vaccines&add=1`);
  await addRecord(page, "Negative");
  await expect(page.locator("p.fixed[role=status]")).toBeVisible({ timeout: 20_000 });
  await sql("update horsegpt.calendar_events set starts_at = now() where animal_id = $1", [id]);
  await page.goto("/reminders");
  const row = page.getByRole("listitem").filter({ hasText: "Sample Dusty" }).filter({ hasText: "Coggins" }).first();
  await row.getByRole("button", { name: "Done: log it" }).click();
  await row.getByLabel("Note (optional)").fill("came back positive");
  await row.getByRole("button", { name: "Log it and book the next" }).click();
  const said = page.getByRole("status").filter({ hasText: "reads POSITIVE" });
  await expect(said).toContainText("Look at the paper", { timeout: 20_000 });
  await expect(said).toHaveClass(/bg-error-soft/);
});

import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// My Horses W5 on the real database: words typed in Spanish fill the horse form with the saved keys and read back
// before saving (spec 6.9, ST-054). Speech uses the same path; CI has no microphone, so the typed box is driven.
// Made-up "TEST" horse only.
test("typed Spanish words fill sex, colour and year, then save", async ({ page, context }) => {
  const email = await signUpMember(page, "words");
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name) select id, 'TEST Word Horse' from auth.users where email = $1 returning id`, [email]);
  await context.addCookies([{ name: "hg_lang", value: "es", url: new URL(page.url()).origin }]);
  await page.goto(`/horses/a-${h.id}/edit`);
  const say = page.getByRole("region", { name: "Say it" });
  await say.getByLabel("O escríbelo").fill("yegua alazana, nacida en 2019");
  await say.getByRole("button", { name: "Llenar" }).click();
  await expect(say.getByRole("status")).toContainText("yegua alazán, 2019");
  await expect(page.locator("#sex")).toHaveValue("mare");
  await expect(page.locator("#color")).toHaveValue("Chestnut");
  await expect(page.locator("#foal_year")).toHaveValue("2019");
  await checkA11y(page, "horse-edit-voice");
  await page.locator("form", { has: page.locator("#sex") }).getByRole("button", { name: /Save changes|Guardar/ }).click();
  await expect.poll(async () => (await sql<{ sex: string; color: string; foal_year: number }>(
    `select sex, color, foal_year from horsegpt.animals where id = $1`, [h.id]))[0]).toEqual({ sex: "mare", color: "Chestnut", foal_year: 2019 });
});

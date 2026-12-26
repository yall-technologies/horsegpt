import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkA11y, signUpMember, sql } from "./helpers";

test.setTimeout(100_000);
const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));

test("the Owner changes a horse setting, with a reason, and it is saved", async ({ page }) => {
  const email = await signUpMember(page, "horse-admin");
  const [{ id }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  await sql("insert into horsegpt.admins (user_id, role) values ($1, 'owner')", [id]);
  const value = async () => (await sql<{ value: unknown }>("select value from horsegpt.system_settings where key = 'horse_news_days'"))[0].value;
  const before = Number(await value());
  try {
    await page.goto("/admin/settings", { waitUntil: "networkidle" });
    await page.locator("summary", { has: page.getByRole("heading", { name: "Horses", exact: true }) }).click();
    const form = page.locator("form").filter({ has: page.getByLabel("Days of followed horse news", { exact: true }) });
    await form.getByLabel("Days of followed horse news", { exact: true }).fill(String(before + 1));
    await form.getByLabel(/^Reason/).fill("Sample check of the horse settings");
    await form.getByRole("button", { name: "Save" }).click();
    await expect.poll(async () => Number(await value()), { timeout: 20_000 }).toBe(before + 1);
  } finally {
    await sql("update horsegpt.system_settings set value = to_jsonb($1::int) where key = 'horse_news_days'", [before]);
    await sql("delete from horsegpt.admins where user_id = $1", [id]);
  }
});

test("the horse screens show in Spanish", async ({ page, context, baseURL }) => {
  const email = await signUpMember(page, "horse-es");
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name)
    select id, 'Sample Spanish Star', 'Star' from auth.users where email = $1 returning id`, [email]);
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  const at = `/horses/a-${id}`;
  const left: string[] = [];
  for (const path of ["/horses", "/horses/manage", "/horses/names", "/horses/missing", "/horses/following", "/horses/compare", "/horses/new/many", at,
    `${at}?tab=story`, `${at}?tab=photos`, `${at}/passport`, `${at}/safety`, `${at}/pedigree`, `${at}/dna`, `${at}/cards`, `${at}/audience`, `${at}/record`]) {
    await page.goto(path, { waitUntil: "networkidle" });
    await expect(page.locator("h1:visible").first()).toBeVisible();
    // Everything the list knows must have been swapped, and nothing may read half in each language in a heading or button.
    const words = await page.locator("main h1, main h2, main button, main label").allInnerTexts();
    for (const w of words.map((t) => t.replace(/\s+/g, " ").trim()))
      if (ES[w] && ES[w] !== w) left.push(`${path}: "${w}"`);
  }
  expect(left).toEqual([]);
  await page.goto(`${at}/safety`, { waitUntil: "networkidle" });
  await expect(page.getByText("Perdido o robado", { exact: true }).first()).toBeVisible();
  await checkA11y(page, "horse-safety-es");
  await page.screenshot({ path: test.info().outputPath("horse-safety-es.png"), fullPage: true });
});

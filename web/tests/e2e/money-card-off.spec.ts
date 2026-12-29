import { test, expect, type BrowserContextOptions, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// Paying a barn's bill by card starts off (money_card_pay). The client, the barn and a form sent by hand all meet the same answer.
// Run with a Stripe test key set, the key alone must not open the button; the switch has to be on too.
test.setTimeout(180_000);
const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));
const base = () => test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000";
const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where email = $1", [email]))[0]!.id;
async function picture(page: Page, path: string, name: string, words: string[]) {
  for (const lang of ["en", "es"]) {
    await page.context().addCookies([{ name: "hg_lang", value: lang, url: base() }]);
    await page.goto(path, { waitUntil: "networkidle" });
    for (const w of words) await expect(page.getByText(lang === "en" ? w : ES[w]!).first(), `${name} ${lang}: ${w}`).toBeVisible();
    await checkA11y(page, `${name}-${lang}`);
    await checkFits(page, `${name}-${lang}`);
    await page.screenshot({ path: test.info().outputPath(`${name}-${lang}.png`), fullPage: true });
  }
  await page.context().clearCookies({ name: "hg_lang" });
}

test("a barn's bill has no card button until the switch is on, whatever is sent", async ({ page, browser }) => {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: base() });
  const barnPage = await ctx.newPage();
  const owner = await userId(await signUpMember(barnPage, "cardbarn"));
  const me = await userId(await signUpMember(page, "cardclient"));
  const [barn] = await sql<{ id: string }>("insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', 'sample-card-barn-' || left($2::text, 8), 'Sample Card Barn') returning id", [owner, me]);
  await sql("insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at) values ($1, $2, 'client', now())", [barn!.id, me]);
  const [bill] = await sql<{ id: string }>("insert into horsegpt.client_invoices (barn_id, client_user_id, created_by, kind, status, number, issued_on, due_on) values ($1, $2, $3, 'invoice', 'sent', 'S-1', current_date, current_date + 10) returning id", [barn!.id, me, owner]);
  await sql("insert into horsegpt.invoice_lines (invoice_id, description, qty, unit_cents, source_kind) values ($1, 'Sample board', 1, 70000, 'board')", [bill!.id]);
  expect((await sql<{ enabled: boolean }>("select enabled from horsegpt.feature_flags where key = 'money_card_pay'"))[0]!.enabled).toBe(false);

  await picture(page, "/money/bills", "bill-card-off", ["Bills sent to you", "Waiting for payment"]);
  await page.goto("/money/bills", { waitUntil: "networkidle" });
  await expect(page.getByTestId("bill").getByText(/Online payment isn't switched on yet/)).toBeVisible();
  await expect(page.getByTestId("bill").getByRole("button", { name: /^Pay/ })).toHaveCount(0);
  await expect(page.getByText("Card payments are only for practice right now.")).toHaveCount(0);
  await page.evaluate((id) => {
    const f = Object.assign(document.createElement("form"), { method: "post", action: "/api/billing/invoice-checkout" });
    f.append(Object.assign(document.createElement("input"), { name: "invoice", value: id }));
    document.body.append(f);
    f.submit();
  }, bill!.id);
  await expect(page).toHaveURL(/\/money\/bills\?problem=off/);
  await expect(page.getByText("Online payment isn't switched on yet. Pay the sender directly.")).toBeVisible();

  await picture(barnPage, "/barn/billing", "barn-billing-card-off", ["Card payments are switched off.", "Clients pay you the way they usually do. When the money is in your hand, use \"Mark paid (cash or check)\"."]);
  await ctx.close();

  if (process.env.STRIPE_MODE !== "test") return;
  await sql("update horsegpt.feature_flags set enabled = true where key = 'money_card_pay'");
  await expect(async () => {
    await page.goto("/money/bills", { waitUntil: "networkidle" });
    await expect(page.getByTestId("bill").getByRole("button", { name: /^Pay/ })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 40_000 });
  await sql("update horsegpt.feature_flags set enabled = false where key = 'money_card_pay'");
});

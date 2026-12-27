import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// Enough reports hold an ad until staff look. Left up, it goes on as it was; taken down, the seller is told and buyers don't see it.
test.setTimeout(180_000);
test.use({ actionTimeout: 15_000 });

type One = { id: string };
type Ad = { status: string; held_at: Date | null; hidden_at: Date | null };
async function other(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const email = await signUpMember(page, tag);
  return { ctx, page, id: (await sql<One>("select id from auth.users where email = $1", [email]))[0]!.id };
}
const ad = async (id: string) => (await sql<Ad>("select status, held_at, hidden_at from horsegpt.listings where id = $1", [id]))[0]!;
async function report(page: Page, id: string, title: string) {
  await page.goto(`/market/${id}`);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.getByText("Report", { exact: true }).click();
  await page.getByRole("radio", { name: "Spam or a scam" }).check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent.", { exact: false })).toBeVisible();
}
// Every report on the ad is a line on the staff page; one decision closes them all.
async function decide(page: Page, title: string, label: string, confirm?: string) {
  await page.goto("/admin/reports");
  const line = page.getByRole("region", { name: "Waiting for a decision" }).getByRole("listitem").filter({ hasText: title }).first();
  await line.getByLabel("Your reason (saved in the log)").fill("We read the ad and the reports.");
  await line.getByRole("button", { name: label, exact: true }).click();
  if (confirm) await line.getByRole("button", { name: confirm, exact: true }).click();
}
const waiting = async (id: string) => (await sql("select 1 from horsegpt.reports where exact_kind = 'listing' and target_id = $1 and status = 'open'", [id])).length;
async function shot(page: Page, name: string) {
  await checkA11y(page, name);
  await checkFits(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

test("reported ads are held, left up as they were, or taken down for good", async ({ page, browser }) => {
  const seller = await other(browser, "repseller");
  const staff = await other(browser, "repstaff");
  await sql("insert into horsegpt.admins (user_id) values ($1)", [staff.id]);
  await signUpMember(page, "repbuyer");
  const title = `Reported mare ${Date.now().toString(36)}`;
  const { id } = (await sql<One>(
    `insert into horsegpt.listings (seller_id, kind, status, title, price_cents, price_mode, state, city, photos, description)
     values ($1, 'horse_sale', 'active', $2, 500000, 'obo', 'TX', 'Sample Town', $3::jsonb, 'Sample ad for the click-through test.') returning id`,
    [seller.id, title, JSON.stringify([{ path: `${seller.id}/sample/1-photo.jpg`, alt: null }])]))[0]!;
  // Two members reported it already, so the next one is the third.
  const earlier = [await other(browser, "repone"), await other(browser, "reptwo")];
  const two = () => sql(
    "insert into horsegpt.reports (reporter, target_kind, exact_kind, target_id, target_owner, reason) select unnest($2::uuid[]), 'post', 'listing', $1, $3, 'spam'",
    [id, earlier.map((e) => e.id), seller.id]);
  await two();

  await report(page, id, title);
  await expect.poll(async () => (await ad(id)).held_at).not.toBeNull();
  expect(await ad(id)).toMatchObject({ status: "active", hidden_at: null });
  await page.goto(`/market/${id}`);
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
  await seller.page.goto(`/market/${id}`);
  await expect(seller.page.getByText("Hidden while HorseGPT looks at reports about it.")).toBeVisible();
  await shot(seller.page, "ad-held");

  await decide(staff.page, title, "Leave it up");
  await expect.poll(async () => (await ad(id)).held_at).toBeNull();
  expect(await ad(id)).toMatchObject({ status: "active", hidden_at: null });
  expect(await waiting(id)).toBe(0);
  await two();
  await report(page, id, title);
  await expect.poll(async () => (await ad(id)).held_at).not.toBeNull();
  await staff.page.goto("/market/desk");
  await expect(staff.page.getByRole("link", { name: title })).toBeVisible();
  await shot(staff.page, "desk-reports");
  await staff.page.getByRole("link", { name: "Open the reports page" }).click();
  await expect(staff.page).toHaveURL(/\/admin\/reports/);
  await decide(staff.page, title, "Take the ad down", "Tap again to hide it");
  await expect.poll(async () => (await ad(id)).status).toBe("withdrawn");
  expect((await ad(id)).hidden_at).not.toBeNull();

  await seller.page.goto(`/market/${id}`);
  await expect(seller.page.getByText("HorseGPT staff took this ad down")).toBeVisible();
  await expect(seller.page.getByText("Hidden while HorseGPT looks")).toHaveCount(0);
  await expect(seller.page.getByRole("button", { name: "Put it live" })).toHaveCount(0);
  await shot(seller.page, "ad-taken-down");
  await seller.page.goto("/market/mine");
  await expect(seller.page.getByText("HorseGPT staff took this ad down")).toBeVisible();
  await expect(seller.page.getByRole("button", { name: "Put it live" })).toHaveCount(0);
  await page.goto(`/market/${id}`);
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0);
  for (const p of [seller, staff, ...earlier]) await p.ctx.close();
});

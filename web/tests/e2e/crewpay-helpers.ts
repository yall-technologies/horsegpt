import { expect, test, type Browser, type BrowserContextOptions, type Locator, type Page } from "@playwright/test";
import { SEED_MEMBER, seedTestMember } from "../fixtures/seed";
import { showWholePage } from "../fixtures/screens/whole-page";
import { checkA11y, signUpMember, sql, uniqueEmail } from "./helpers";

// Shared steps for the CrewPay click tests. Every name here is made up.

export async function newMember(page: Page, tag: string) {
  const email = await signUpMember(page, tag);
  const [u] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  return u.id;
}
/** Somebody else, in a browser of their own at the same screen size. */
export async function another(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions) });
  const page = await ctx.newPage();
  return { page, id: await newMember(page, tag), close: () => ctx.close() };
}
/** A 13 to 17 year old, in a browser of their own at the same screen size. */
export async function aTeen(browser: Browser, tag: string) {
  const who = { ...SEED_MEMBER, email: uniqueEmail(tag), first: "Terry", last: "Sample", age: "13_17" as const };
  const { userId: id } = await seedTestMember(who);
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions) });
  const page = await ctx.newPage();
  await page.goto("/sign-in?method=email&next=%2Fcrew%2Fmine");
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/crew\/mine/);
  return { page, id, close: () => ctx.close() };
}
/** Links a parent to a teen, as if staff had checked and approved it. */
export const linkParent = (parent: string, teen: string) => sql(
  `insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, relationship, approved_at)
   select g.link_id, t.link_id, 'parent', now() from horsegpt_lockbox.links g, horsegpt_lockbox.links t where g.user_id = $1 and t.user_id = $2`, [parent, teen]);
export async function newBarn(owner: string, name: string) {
  const [b] = await sql<{ id: string }>(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', $2, 'sample-crew-' || gen_random_uuid()::text) returning id`, [owner, name]);
  return b.id;
}
export const joinTeam = (barn: string, who: string, role = "staff") =>
  sql(`insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at) values ($1, $2, $3, now())`, [barn, who, role]);
export async function newWorker(owner: string, w: { name: string; barn?: string; user?: string; rate?: number }) {
  const [c] = await sql<{ id: string }>(`insert into horsegpt.money_crew (created_by, barn_id, user_id, name, worker_type, pay_by, rate_cents) values ($1, $2, $3, $4, 'employee', 'hour', $5) returning id`,
    [owner, w.barn ?? null, w.user ?? null, w.name, w.rate ?? 2000]);
  return c.id;
}
/** Opens a folded box and makes sure it stays open: a press while the page is still waking up can be lost. */
export async function openBox(box: Locator) {
  await expect(async () => {
    if ((await box.getAttribute("open")) === null) await box.locator("summary").first().click();
    await expect(box).toHaveAttribute("open", "", { timeout: 1000 });
  }).toPass();
  return box;
}
/** Opens a folded box by its title and gives back the box. */
export async function unfold(page: Page, title: string | RegExp) {
  return openBox(page.locator("details").filter({ has: page.locator("summary", { hasText: title }) }).last());
}
/** No sideways scroll, no serious accessibility problem, and a full picture of the page. */
export async function look(page: Page, name: string) {
  await expect(page.getByText("Part of this page didn't load")).toHaveCount(0);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(wide, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
  await checkA11y(page, name);
  const size = page.viewportSize()!;
  await showWholePage(page);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
  await page.setViewportSize(size);
}

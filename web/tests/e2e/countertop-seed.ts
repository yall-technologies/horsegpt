import { test, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// A sample feed store and the small steps both CounterTop tests use.
export const userId = async (email: string) => (await sql<{ id: string }>("select id from auth.users where email = $1", [email]))[0]!.id;
export const newTag = () => Date.now().toString(36);

export async function other(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const id = await userId(await signUpMember(page, tag));
  return { ctx, page, id };
}
export async function shot(page: Page, name: string) {
  await checkA11y(page, name);
  await checkFits(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

/** A store with a business page, tax, and two products: feed that is taxed at 7.25 percent and hay that isn't. */
export async function seedStore(owner: string, tag: string) {
  const one = async (q: string, args: unknown[]) => (await sql<{ id: string }>(q, args))[0]!.id;
  const page = await one("insert into horsegpt.profiles (kind, name, slug, owner_id) values ('business', $1, $2, $3) returning id", [`Sample Feed Page ${tag}`, `sample-feed-${tag}`, owner]);
  const shop = await one("insert into horsegpt.shops (owner_id, name, how_to_pay, profile_id) values ($1, $2, 'Cash or check at the counter.', $3) returning id", [owner, `Sample Feed ${tag}`, page]);
  await sql("insert into horsegpt.store_setup (shop_id, tax_percent, terms_days, receipt_note) values ($1, 7.25, 30, 'Thank you. Sample note.')", [shop]);
  const add = async (title: string, cents: number, stock: number, taxable: boolean) => {
    const product = await one("insert into horsegpt.shop_products (shop_id, title, status) values ($1, $2, 'live') returning id", [shop, title]);
    await sql("insert into horsegpt.store_items (product_id, taxable, vendor, cost_cents) values ($1, $2, 'Sample Mill', 900)", [product, taxable]);
    return one("insert into horsegpt.shop_variants (product_id, price_cents, stock) values ($1, $2, $3) returning id", [product, cents, stock]);
  };
  return { page, shop, name: `Sample Feed ${tag}`, feed: await add(`Sweet feed ${tag}`, 2000, 50, true), hay: await add(`Grass hay ${tag}`, 1500, 40, false) };
}
export type Store = Awaited<ReturnType<typeof seedStore>>;
export const openAccount = async (s: Store, name: string, member: string | null = null, more: { limit?: number } = {}) =>
  (await sql<{ id: string }>("insert into horsegpt.store_accounts (shop_id, name, member_id, limit_cents) values ($1, $2, $3, $4) returning id", [s.shop, name, member, more.limit ?? null]))[0]!.id;
export const pick = (s: Store, member: string) => sql("insert into horsegpt.store_members (user_id, shop_id, shown) values ($1, $2, true)", [member, s.shop]);
export const owed = async (account: string) => Number((await sql<{ o: string }>("select horsegpt.store_owed($1) o", [account]))[0]!.o);
export const stockOf = async (size: string) => (await sql<{ stock: number }>("select stock from horsegpt.shop_variants where id = $1", [size]))[0]!.stock;
export const box = (page: Page, title: string) => page.locator("details").filter({ has: page.locator("summary", { hasText: title }) }).first();
export const open = async (page: Page, title: string) => { const d = box(page, title); if (!(await d.evaluate((e) => (e as HTMLDetailsElement).open))) await d.locator("summary").first().click(); return d; };

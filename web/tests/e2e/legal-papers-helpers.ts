import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, checkFits, signUpMember, sql } from "./helpers";

// What the DealPapers click tests share: sample papers and plans, a second member, and the looks.
type One = { id: string };
export const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
export const newHorse = async (owner: string) => (await sql<One>("insert into horsegpt.animals (owner_id, name, barn_name, sex, breed, color, foal_year) values ($1, 'Sample Dusty Rose', 'Dusty', 'mare', 'Quarter Horse', 'Bay', 2018) returning id", [owner]))[0].id;
export const setSwitch = (key: string, on: boolean) => sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
/** The app keeps a switch for a few seconds, so open the page again until it shows. */
export const openUntil = (page: Page, path: string, shows: () => Promise<void>) => expect(async () => { await page.goto(path, { waitUntil: "networkidle" }); await shows(); }).toPass({ timeout: 60_000 });
export const paperRow = async (id: string) => (await sql<{ status: string; owner_signed: string | null; other_signed: string | null; sent: boolean; off: boolean; hand: string | null; horse_uuid: string | null; body: string }>(
  "select status, owner_signed, other_signed, sent_at is not null sent, off_at is not null off, hand_signed_on::text hand, horse_uuid, body from horsegpt.dealpapers where id = $1", [id]))[0];
export const planRow = async (id: string) => (await sql<{ guardian_id: string | null; answer: string | null; money_cents: number | null; care: string | null }>("select guardian_id, answer, money_cents::int, care from horsegpt.legal_care_plans where id = $1", [id]))[0];
export const idIn = (page: Page) => page.url().split("/").pop()!;

export const SALE = { maker_name: "Olive Sample", other_name: "Xavi Sample", horse: "Dusty, bay mare", price: "450000", sale_on: "2027-01-20", paid: "Check at pickup", known: "Cribs a little", state: "Texas" };
/** A paper or plan made the way the app does it, as that member. */
export async function asMember(user: string, call: string, params: unknown[]): Promise<string> {
  const [r] = await sql<One>(`with me as materialized (select set_config('request.jwt.claims', json_build_object('sub', $1::text, 'role', 'authenticated')::text, true) c) select ${call} as id from me`, [user, ...params]);
  return r.id;
}
export const newPaper = (owner: string, horse: string | null) => asMember(owner, "horsegpt.paper_save(null, 'bill_of_sale', $2::uuid, $3::jsonb)", [horse, JSON.stringify(SALE)]);
export const newPlan = (owner: string, horse: string) => asMember(owner, "horsegpt.care_plan_save($2::uuid, $3::jsonb)", [horse, JSON.stringify({ guardian_name: "Sam Sample", care: "Hay twice a day" })]);

export async function other(browser: Browser, tag: string) {
  const ctx = await browser.newContext({ ...(test.info().project.use as BrowserContextOptions), baseURL: test.info().project.use.baseURL ?? process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage();
  const id = await userId(await signUpMember(page, tag));
  // A name of their own, so the member search finds just them.
  const last = `Sample${id.replace(/[^a-z]/g, "").slice(0, 6)}`;
  await sql("update horsegpt.accounts set first_name = 'Xavi', last_name = $2 where user_id = $1", [id, last]);
  return { ctx, page, id, last };
}
export async function pick(page: Page, label: string, last: string) {
  await page.getByLabel(label).fill(last);
  await page.getByRole("list", { name: "Members found" }).getByRole("button").first().click();
  await expect(page.getByRole("button", { name: "Change", exact: true })).toBeVisible();
}
export const twice = async (page: Page, ...names: [string, string]) => { for (const name of names) await page.getByRole("button", { name, exact: true }).click(); };
/** Printed, only the paper, plan or sign is on the page. */
export async function prints(page: Page, sheet: string, name: string) {
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("article", { name: sheet })).toBeVisible();
  for (const other of [page.getByRole("button", { name: /^Print this/, includeHidden: true }), page.getByRole("heading", { level: 1, includeHidden: true }), page.locator("header, nav"), page.getByRole("region", { name: "Add your cell number", includeHidden: true })]) if (await other.count()) await expect(other.first()).not.toBeVisible();
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  await page.emulateMedia({ media: null });
}
export async function look(page: Page, name: string) {
  await checkA11y(page, name);
  await checkFits(page, name);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

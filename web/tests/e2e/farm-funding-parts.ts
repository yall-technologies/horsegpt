import { test, expect, type Page } from "@playwright/test";
import { checkA11y, sql } from "./helpers";

// Sample rows and small steps the FarmFund tests share.
export type One = { id: string };
export const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
export const newHorse = async (owner: string) => (await sql<One>("insert into horsegpt.animals (owner_id, name, barn_name, sex, breed) values ($1, 'Sample Dusty Rose', 'Dusty', 'mare', 'Quarter Horse') returning id", [owner]))[0].id;
export const day = (fromToday: number) => new Date(Date.now() + fromToday * 86_400_000).toISOString().slice(0, 10);
export const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
export const closeSheet = async (page: Page, name: string) => { if (await sheet(page, name).isVisible()) await sheet(page, name).getByRole("button", { name: "Close" }).click(); };
export const setSwitch = (key: string, on: boolean) => sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
/** The app keeps a switch for a few seconds, so open the page again until it shows. */
export const openUntil = (page: Page, path: string, shows: () => Promise<void>) => expect(async () => { await page.goto(path, { waitUntil: "networkidle" }); await shows(); }).toPass({ timeout: 60_000 });
export const newLoan = async (owner: string) => {
  const [l] = await sql<One>("insert into horsegpt.fund_loans (created_by, name, lender, owed_cents, rate_pct) values ($1, 'Sample tractor loan', 'Sample Farm Credit', 200000, 6) returning id", [owner]);
  await sql("insert into horsegpt.fund_loan_payments (loan_id, created_by, n, due_on, interest_cents, principal_cents, left_cents) values ($1, $2, 1, $3, 1000, 100000, 100000), ($1, $2, 2, $4, 500, 100000, 0)", [l.id, owner, day(5), day(35)]);
  return l.id;
};
export const newApplication = async (owner: string) => (await sql<One>("insert into horsegpt.fund_applications (created_by, name, due_on, applicant, statement, parts) values ($1, 'Sample barn grant', $2, 'Sample Farm', 'New roof for the hay barn.', '{owns,year,stock,land,losses,loans,results}') returning id", [owner, day(30)]))[0].id;
export const newLoss = async (owner: string) => (await sql<One>("insert into horsegpt.fund_losses (created_by, kind, cause, happened_on, what, worth_cents) values ($1, 'feed', 'flood', $2, 'Sample hay stack', 120000) returning id", [owner, day(-3)]))[0].id;

export async function look(page: Page, name: string) {
  await checkA11y(page, name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(1);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

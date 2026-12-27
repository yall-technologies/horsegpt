import { test, expect, type Browser, type BrowserContextOptions, type Page } from "@playwright/test";
import { checkA11y, sql } from "./helpers";

// Shared by StableCover's click tests (insurance*.spec.ts).
export type One = { id: string };
export const userId = async (email: string) => (await sql<One>("select id from auth.users where email = $1", [email]))[0].id;
export const newHorse = async (owner: string) => (await sql<One>("insert into horsegpt.animals (owner_id, name, barn_name, sex, breed) values ($1, 'Sample Dusty Rose', 'Dusty', 'mare', 'Quarter Horse') returning id", [owner]))[0].id;
export const day = (fromToday: number) => new Date(Date.now() + fromToday * 86_400_000).toISOString().slice(0, 10);
export const newPolicy = async (owner: string, horse: string | null, kind = "mortality") => (await sql<One>(
  `insert into horsegpt.stablecover_policies (owner_id, status, kind, kind_key, company, claim_phone, policy_no, horse_uuid, covers_cents, starts_on, ends_on) values ($1, 'bound', case when $2 = 'farm' then 'other' else $2 end, $2, 'Sample Mutual', '(555) 010-2000', 'SM-1', $3, 2500000, $4, $5) returning id`,
  [owner, kind, horse, day(-60), day(200)]))[0].id;
export const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
export const closeSheet = (page: Page, name: string) => sheet(page, name).getByRole("button", { name: "Close" }).click();
export const another = (browser: Browser) => browser.newContext({ ...(test.info().project.use as BrowserContextOptions) });
export const setSwitch = (key: string, on: boolean) => sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
/** The app keeps a switch for a few seconds, so open the page again until it shows. */
export const openUntil = (page: Page, path: string, shows: () => Promise<void>) => expect(async () => { await page.goto(path, { waitUntil: "networkidle" }); await shows(); }).toPass({ timeout: 60_000 });

export async function look(page: Page, name: string) {
  await checkA11y(page, name);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${name} scrolls sideways`).toBeLessThanOrEqual(1);
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}

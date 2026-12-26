import { expect, type Browser, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Made-up people and businesses for the directory's click-through tests.
export type Pro = { page: Page; pageId: string; name: string; slug: string; userId: string };

export async function userIdOf(email: string): Promise<string> {
  return (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;
}
/** A member with their own business page, listed in Find a pro, in its own browser window. */
export async function newPro(browser: Browser, tag: string): Promise<Pro> {
  const page = await (await browser.newContext()).newPage();
  const userId = await userIdOf(await signUpMember(page, tag));
  const slug = `sample-hoof-care-${userId.slice(0, 8)}`, name = `Sample Hoof Care ${userId.slice(0, 4)}`;
  const [{ id }] = await sql<{ id: string }>(
    `insert into horsegpt.profiles (owner_id, kind, name, slug, visibility, service_kind, city, state, lat, lng) values ($1, 'business', $2, $3, 'members', 'farrier', 'Sampleton', 'UT', 40, -111) returning id`, [userId, name, slug]);
  return { page, pageId: id, name, slug, userId };
}
export async function newMember(browser: Browser, tag: string): Promise<{ page: Page; userId: string; horse: string }> {
  const page = await (await browser.newContext()).newPage();
  const userId = await userIdOf(await signUpMember(page, tag));
  const horse = `SAMPLE BAY ${userId.slice(0, 4).toUpperCase()}`;
  await sql(`insert into horsegpt.animals (owner_id, name, breed, sex, color, foal_year) values ($1, $2, 'Quarter Horse', 'gelding', 'Bay', 2015)`, [userId, horse]);
  return { page, userId, horse };
}
/** Readable for everybody, and nothing runs off the side. The window comes to the front first. */
export async function looksRight(page: Page, label: string) {
  await page.bringToFront();
  await checkA11y(page, label);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${label} is wider than the screen`).toBeLessThanOrEqual(0);
}
export const inDays = (n: number): string => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

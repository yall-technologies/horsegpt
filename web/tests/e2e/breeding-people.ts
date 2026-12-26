import type { Browser, Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Shared by the breeding runs: two made-up members side by side, their horses, and a checked look at each screen.

export type Someone = { page: Page; id: string; email: string };
/** A second member in a browser of their own, the same size as the test's. */
export async function someone(page: Page, tag: string): Promise<Someone> {
  const email = await signUpMember(page, tag);
  const [{ id }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  return { page, id, email };
}
export async function another(browser: Browser, like: Page, tag: string): Promise<Someone> {
  const size = like.viewportSize();
  const context = await browser.newContext({ viewport: size, timezoneId: "America/Chicago", baseURL: new URL(like.url()).origin });
  context.setDefaultTimeout(15_000);
  return someone(await context.newPage(), tag);
}
export async function addHorse(owner: string, name: string, sex: "mare" | "stallion", more = "") {
  const [row] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, sex, breed, color, foal_year, visibility) values ($1, $2, $3, 'Quarter Horse', 'Bay', 2015, 'members') returning id`, [owner, name, sex]);
  if (more) await sql(more, [row.id]);
  return row.id;
}
export const follow = (a: string, b: string) => sql(
  "insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2), ($2, 'member', $1) on conflict do nothing", [a, b]);

/** The finished screen: right heading, nothing wider than the window, readable by a screen reader, and a picture when asked for. */
export async function look(page: Page, name: string) {
  await expect(page.locator("h1").first()).toBeVisible();
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(wide, `${name} is wider than the window`).toBeLessThanOrEqual(0);
  await checkA11y(page, name);
  if (process.env.SHOTS) await picture(page, name);
}
/** The page scrolls inside the window, so the window grows to hold all of it and goes back after. */
async function picture(page: Page, name: string) {
  const size = page.viewportSize()!;
  const height = await page.evaluate(() => Math.max(...[...document.querySelectorAll("main, body, main *")].map((e) => e.scrollHeight)));
  await page.setViewportSize({ width: size.width, height: Math.min(6000, height + 200) });
  await page.screenshot({ path: `${process.env.SHOTS}/${name}-${size.width < 800 ? "phone" : "laptop"}.png` });
  await page.setViewportSize(size);
}
/** Waits until a button works: before the page has woken up, a tap does nothing. */
export const awake = (button: Locator) => expect.poll(() => button.evaluate((e) => Object.keys(e).some((k) => k.startsWith("__react")))).toBe(true);
/** Press a button and wait for the words the screen answers with. */
export async function press(page: Page, name: string, answer: string | RegExp) {
  const button = page.getByRole("button", { name, exact: true }).first();
  await awake(button);
  await button.click();
  await expect(page.getByText(answer).filter({ visible: true }).first()).toBeVisible();
}
/** Opens a folded part. One that is open already, like foaling near the due date, stays open. */
export async function openPart(page: Page, words: string) {
  const part = page.locator("details", { has: page.locator("summary", { hasText: words }) }).first();
  await expect(part).toBeVisible();
  if (!(await part.evaluate((e: HTMLDetailsElement) => e.open))) await part.locator("summary").first().click();
}

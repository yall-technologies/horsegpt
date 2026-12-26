import { expect, type Browser, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Members, pages and friendships for the social feed's click-through tests. Everybody here is made up.
export type Someone = { page: Page; id: string; handle: string; close: () => Promise<void> };
export const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
export const PHOTO = { name: "barn.png", mimeType: "image/png", buffer: PNG };
export const tag = () => `t${randomUUID().slice(0, 8)}`;

export async function signUp(page: Page, name: string): Promise<Someone> {
  const email = await signUpMember(page, name);
  const [r] = await sql<{ id: string; public_handle: string }>(`select u.id, a.public_handle from auth.users u join horsegpt.accounts a on a.user_id = u.id where u.email = $1`, [email]);
  return { page, id: r.id, handle: r.public_handle, close: () => page.context().close() };
}
export async function another(browser: Browser, name: string): Promise<Someone> {
  return signUp(await (await browser.newContext()).newPage(), name);
}
export async function follow(who: string, target: string, kind = "member") {
  await sql(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, $2, $3)`, [who, kind, target]);
}
export async function befriend(a: string, b: string) { await follow(a, b); await follow(b, a); }

export async function seedPage(owner: string, name: string): Promise<{ id: string; slug: string; name: string }> {
  const slug = `sample-${tag()}`;
  const [p] = await sql<{ id: string }>(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, $3) returning id`, [owner, slug, name]);
  return { id: p.id, slug, name };
}

/** Writes a post through the form and answers its id. */
export async function post(page: Page, words: string, more: () => Promise<void> = async () => undefined): Promise<string> {
  await page.goto("/feed/new");
  await page.getByLabel("Your post").fill(words);
  await page.getByRole("radio", { name: /Everyone on HorseGPT/ }).check();
  await more();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page).toHaveURL(/\/feed\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop() ?? "";
}

/** Nothing runs off the side, and the accessibility rules hold. */
export async function good(page: Page, label: string) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${label} fits`).toBeLessThanOrEqual(1);
  await checkA11y(page, label);
}
export const card = (page: Page, words: string) => page.locator("[data-post]").filter({ hasText: words });

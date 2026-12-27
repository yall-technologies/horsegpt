import { expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { showWholePage } from "../fixtures/screens/whole-page";
import { sql } from "./helpers";
import { good, seedPage, signUp, type Someone } from "./social-seed";

export type Shop = Someone & { pageId: string; slug: string; name: string };
/** A member who runs a made-up farm page. */
export async function shop(page: Page, tag: string): Promise<Shop> {
  const who = await signUp(page, tag), farm = await seedPage(who.id, "Sample Oak Farm");
  return { ...who, pageId: farm.id, slug: farm.slug, name: farm.name };
}
/** Runs one database function as this member, the way a screen would. */
export async function rpc<T = string>(who: string, call: string, params: unknown[] = []): Promise<T> {
  const set = `with who as materialized (select set_config('request.jwt.claims', json_build_object('sub', '${who}', 'role', 'authenticated')::text, true)) select ${call} as out from who`;
  return (await sql<{ out: T }>(set, params))[0].out;
}
/** The form that holds this button, sent, with the words it should answer. */
export async function sendForm(page: Page, button: string, says: string | RegExp) {
  await page.getByRole("button", { name: button, exact: true }).first().click();
  await expect(page.locator("main").first().getByText(says).first()).toBeVisible();
}
/** Nothing off the side, accessible, no blank value; keeps a picture when SHOTS_DIR is set. */
export async function look(page: Page, name: string) {
  await expect(page.locator("main").first()).toBeVisible();
  await expect(page.locator('[aria-label="Loading"], .skeleton')).toHaveCount(0);
  expect(await page.locator("main").first().innerText(), `${name} has no broken words`).not.toMatch(/undefined|null|NaN|\[object|Yalls/i);
  await good(page, name);
  if (!process.env.SHOTS_DIR) return;
  const dir = join(process.env.SHOTS_DIR, (page.viewportSize()?.width ?? 0) < 700 ? "phone" : "laptop");
  mkdirSync(dir, { recursive: true });
  const before = page.viewportSize()!;
  await showWholePage(page);
  await page.screenshot({ path: join(dir, `${name}.png`), fullPage: true });
  await page.setViewportSize(before);
}

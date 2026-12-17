import { test, expect, type Page } from "@playwright/test";
import { signUpMember, sql } from "./helpers";

// 2.109 / 1.1: with a phone keyboard open, forms keep their top and the field being typed in stays visible.
// Chrome in tests has no on-screen keyboard, so this swaps in a stand-in visualViewport and "opens" a 300px keyboard.
// Runs in CI against the local database (new member + one horse), or against the dev stand-in (playwright.mock.config.ts):
//   MOCK_SUPABASE=http://localhost:55701 BASE_URL=http://localhost:55702 PW_EXECUTABLE_PATH=/opt/pw-browsers/chromium npx playwright test -c playwright.mock.config.ts keyboard-fit.spec.ts
const MOCK = process.env.MOCK_SUPABASE ?? "http://localhost:55701";
const KB = 300;

async function member(page: Page) {
  if (process.env.MOCK_SUPABASE) {
    await fetch(`${MOCK}/__care?mode=normal`);
    const c = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
    const base = test.info().project.use.baseURL ?? "http://localhost:55702";
    await page.context().addCookies([{ name: c.name, value: c.value, url: base }]);
  } else {
    const email = await signUpMember(page, "kbfit");
    await sql(`insert into horsegpt.animals (owner_id, name, sex) select id, 'Kb Test Horse', 'gelding' from auth.users where email = $1`, [email]);
  }
  await page.addInitScript(() => {
    const t = new EventTarget() as EventTarget & { height: number; width: number; offsetTop: number; offsetLeft: number; scale: number };
    t.height = window.innerHeight; t.width = window.innerWidth; t.offsetTop = 0; t.offsetLeft = 0; t.scale = 1;
    Object.defineProperty(window, "visualViewport", { configurable: true, get: () => t });
    (window as unknown as { __kb: (px: number) => void }).__kb = (px: number) => { t.height = window.innerHeight - px; t.dispatchEvent(new Event("resize")); };
  });
}
const openKeyboard = (page: Page) => page.evaluate((px) => (window as unknown as { __kb: (n: number) => void }).__kb(px), KB);
const visible = async (page: Page, sel: string) => page.evaluate(([s, kb]) => {
  const el = document.querySelector(s as string)!; const r = el.getBoundingClientRect();
  return r.top >= 0 && r.bottom <= window.innerHeight - (kb as number);
}, [sel, KB] as const);

test.use({ viewport: { width: 390, height: 844 } });

test("Today: typing in Quick log keeps the top bar and the field above the keyboard", async ({ page }) => {
  await member(page);
  await page.goto("/today");
  const input = page.locator("#quick-log-input");
  await input.focus();
  await openKeyboard(page);
  await expect(page.locator("html")).toHaveAttribute("data-kb", "1");
  await expect.poll(() => page.evaluate(() => document.querySelector("main")!.closest("div.flex")!.getBoundingClientRect().height)).toBeLessThanOrEqual(844 - KB + 1);
  await expect.poll(() => visible(page, "#quick-log-input"), { timeout: 3000 }).toBe(true);
  expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
});

test("A form sheet sits above the keyboard with its title showing", async ({ page }) => {
  await member(page);
  await page.goto("/health/shots");
  await page.getByRole("button", { name: "Log a shot, count or test" }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  const field = dialog.locator("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select").last();
  await field.focus();
  await openKeyboard(page);
  await expect(page.locator("html")).toHaveAttribute("data-kb", "1");
  await expect.poll(() => page.evaluate(() => { const r = document.querySelector("dialog[open]")!.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }))
    .toEqual([0, expect.any(Number)]);
  const bottom = await page.evaluate(() => document.querySelector("dialog[open]")!.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(844 - KB + 1);
  await expect(dialog.locator("h2")).toBeInViewport();
  await expect.poll(async () => field.evaluate((el, kb) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight - kb; }, KB), { timeout: 3000 }).toBe(true);
});

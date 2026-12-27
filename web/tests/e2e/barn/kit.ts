// Shared steps for the barn manager's click-through tests: a barn made once per file and size, and one person signed in for each.
import { expect, test as base, type Browser, type Page } from "@playwright/test";
import { seedBarn, type SampleBarn } from "../../fixtures/barn-seed";
import { SEED_MEMBER } from "../../fixtures/seed";

export { expect };
export { checkA11y, sql } from "../helpers";
export { BOARDER, HAND } from "../../fixtures/barn-seed";

/** One person's own browser window, signed in and on this barn. */
export async function windowFor(browser: Browser, who: typeof SEED_MEMBER, barn: string, use: object): Promise<Page> {
  const context = await browser.newContext(use);
  const page = await context.newPage();
  await page.goto("/sign-in?method=email&next=%2Fbarn");
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/barn/);
  await context.addCookies([{ name: "barn", value: barn, url: new URL(page.url()).origin }]);
  return page;
}

/** Each file names itself in `file`, which gives it its own barn, so one file's records never land in another's. */
export const test = base.extend<object, { file: string; ranch: SampleBarn; owner: Page }>({
  file: ["", { option: true, scope: "worker" }],
  ranch: [async ({ file: _file }, use, info) => { await use(await seedBarn(`Sample Creek ${info.project.name} ${Date.now().toString(36)}`)); }, { scope: "worker" }],
  owner: [async ({ browser, ranch }, use, info) => {
    const page = await windowFor(browser, SEED_MEMBER, ranch.barn, info.project.use);
    await use(page);
    await page.context().close();
  }, { scope: "worker" }],
});

type Boxes = Record<string, string | boolean>;
/** Opens a form by its button, fills the boxes by their names, saves, and waits for the words the barn answers with. */
export async function fillForm(page: Page, open: string, boxes: Boxes, save: string, says: string | RegExp) {
  await page.getByRole("button", { name: open, exact: true }).first().click();
  const sheet = page.getByRole("dialog");
  for (const [label, value] of Object.entries(boxes)) {
    const box = sheet.getByLabel(label, { exact: true });
    if (typeof value === "boolean") await box.setChecked(value);
    else if ((await box.evaluate((n) => n.tagName)) === "SELECT") await box.selectOption({ label: value });
    else await box.fill(value);
  }
  await sheet.getByRole("button", { name: save, exact: true }).click();
  await expect(page.getByText(says).first()).toBeVisible();
}
/** Nothing on the page is wider than the screen. */
export async function fitsScreen(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
}

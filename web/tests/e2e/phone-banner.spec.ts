import { expect, test, type Page } from "@playwright/test";
import { PASSWORD, signUpMember, sql } from "./helpers";

// The "Add your cell number" strip has its room from the first paint. If it came later, it would push the page down under a tap.
const strip = (page: Page) => page.getByRole("region", { name: "Add your cell number" });
const top = async (page: Page) => (await page.locator("#main").boundingBox())!.y;
const SCRIPTS = "**/_next/static/**/*.js";

/** Where the page starts before the app's own code has run (as on a slow phone), and once it has. */
async function starts(page: Page, path: string) {
  await page.route(SCRIPTS, (r) => r.abort());
  await page.goto(path);
  await expect(page.locator("#main")).toBeVisible();
  const before = { strip: await strip(page).isVisible(), top: await top(page) };
  await page.unroute(SCRIPTS);
  await page.goto(path);
  await page.waitForLoadState("networkidle");
  return { before, after: { strip: await strip(page).isVisible(), top: await top(page) } };
}

// Without this, the app's service worker answers for the scripts, and holding them back below does nothing.
test.use({ serviceWorkers: "block" });

test("the cell number strip never moves the page: not when it shows, not after Not now, not for a member with a number", async ({ page }) => {
  const email = await signUpMember(page, "strip");
  const shown = await starts(page, "/reminders");
  expect(shown.before.strip).toBe(true);
  expect(shown.after).toEqual(shown.before);

  await strip(page).getByRole("button", { name: "Not now" }).click();
  await expect(strip(page)).toHaveCount(0);
  const closed = await starts(page, "/reminders");
  expect(closed.before.strip).toBe(false);
  expect(closed.after).toEqual(closed.before);
  expect(closed.before.top).toBeLessThan(shown.before.top);

  // With a number saved, the strip isn't sent at all, and leaves no gap.
  await sql("update auth.users set phone = $1, phone_confirmed_at = now() where email = $2", [`1555${String(Date.now()).slice(-7)}`, email]);
  await page.evaluate(() => localStorage.clear());
  await page.context().clearCookies();
  await page.goto("/sign-in?next=/reminders&method=email");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/reminders$/);
  const has = await starts(page, "/reminders");
  expect(has.before).toEqual(closed.before);
  expect(has.after).toEqual(closed.before);
});

// Shared set-up for the per-flow tests: `test` here is Playwright's test with the seeded member already
// signed in (one fresh sign-in per test, through the real sign-in page). Each flow file imports it:
//
//   import { test, expect, SEED_MEMBER } from "./member";
//   test("my flow", async ({ page }) => { ... });   // page is signed in as SEED_MEMBER
//
// The member has finished set-up and owns one horse with a care record, a calendar item, an upload and a
// result (tests/fixtures/seed.ts). Tests may add more data, but should not delete the seeded rows.
import { test as base, expect, type Page } from "@playwright/test";
import { SEED_MEMBER } from "../../fixtures/seed";

export { expect, SEED_MEMBER };
export { checkA11y, openPlace, pageAlert } from "../helpers";

export async function signInAsMember(page: Page, next = "/chat") {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}&method=email`);
  await page.getByLabel("Email").fill(SEED_MEMBER.email);
  await page.getByLabel("Password").fill(SEED_MEMBER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(new RegExp(`${next.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}`));
}

export const test = base.extend<{ signedIn: void }>({
  signedIn: [async ({ page }, use) => {
    await signInAsMember(page);
    await use();
  }, { auto: true }],
});

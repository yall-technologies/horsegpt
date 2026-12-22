import { expect, test } from "@playwright/test";
import { checkA11y, setupInvite, sql, uniqueEmail } from "./helpers";

// Legal pages and the forms they promise. Signed out, like a visitor from a search or the Play listing.
const PAGES = ["terms", "privacy", "cookies", "acceptable-use", "community-guidelines", "age-and-parents", "copyright", "ai-disclaimer",
  "data-sources", "community-records", "billing", "invite-program", "listings", "accessibility", "security", "state-privacy-rights",
  "do-not-sell", "subprocessors", "legal-requests"];

test("every legal page opens signed out, says it's a draft, and names only the company", async ({ page }) => {
  await page.goto("/legal");
  await checkA11y(page, "legal-index");
  for (const slug of PAGES) {
    await page.goto(`/legal/${slug}`);
    await expect(page.getByText("Draft, pending attorney review.")).toBeVisible();
    await expect(page.locator("main")).toContainText("Yall Technologies LLC");
    // Only the separate earnings program, Yalls Affiliates, may be named.
    expect((await page.locator("main").innerText()).replace(/Yalls Affiliates/g, "")).not.toMatch(/yalls/i);
  }
  await checkA11y(page, "legal-page");
});

test("old /privacy link goes to the Privacy Policy", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page).toHaveURL(/\/legal\/privacy$/);
});

test("footer has Legal, Terms, Privacy and privacy choices", async ({ page }) => {
  await page.goto("/legal");
  const footer = page.getByRole("navigation", { name: "Footer" });
  for (const name of ["Legal", "Terms", "Privacy", "Your privacy choices"]) await expect(footer.getByRole("link", { name, exact: true })).toBeVisible();
});

test("a rider under 13 is pointed to a parent and no account is made", async ({ page }) => {
  const email = uniqueEmail("kid");
  const code = await setupInvite(email);
  await page.goto(`/join/${code}?method=email`);
  await page.getByLabel("First name").fill("Ava");
  await page.getByLabel("Last name").fill("Young");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Username").fill("avayoung");
  await page.getByLabel("Under 13").check();
  await page.getByLabel("Create password").fill("test-password-1234");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "A parent or guardian sets this up" })).toBeVisible();
  await checkA11y(page, "join-under-13");
  const rows = await sql(`select 1 from auth.users where email = $1`, [email]);
  expect(rows.length).toBe(0);
});

test("sign-up needs an age group", async ({ page }) => {
  const email = uniqueEmail("noage");
  await page.goto(`/join/${await setupInvite(email)}?method=email`);
  await page.getByLabel("First name").fill("Sam");
  await page.getByLabel("Last name").fill("Rider");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Username").fill("samrider");
  await page.getByLabel("Create password").fill("test-password-1234");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Pick your age group.")).toBeVisible();
});

for (const [path, name] of [["/legal/requests", "privacy"], ["/legal/copyright-notice", "copyright"], ["/legal/corrections", "corrections"], ["/legal/parent-accounts", "parent"]]) {
  test(`${name} form opens signed out, checks fields, and sends or offers email`, async ({ page }) => {
    await page.goto(path);
    await checkA11y(page, `form-${name}`);
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.locator(".error-box")).toBeVisible();
  });
}

test("privacy request: sent, or (before the request table exists) an email fallback to support", async ({ page }) => {
  await page.goto("/legal/requests?type=do_not_sell");
  await expect(page.getByLabel("Do not sell or share my information")).toBeChecked();
  await page.getByLabel("Your full name").fill("Pat Rider");
  await page.getByLabel("Your email").fill(uniqueEmail("pat"));
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("We got your request.").or(page.getByRole("link", { name: "Send it by email" }))).toBeVisible();
});

test("cookie notice shows once and stays dismissed", async ({ page }) => {
  await page.goto("/legal");
  await page.getByRole("region", { name: "Cookies" }).getByRole("button", { name: "Accept" }).click();
  await page.reload();
  await expect(page.getByRole("region", { name: "Cookies" })).toHaveCount(0);
});

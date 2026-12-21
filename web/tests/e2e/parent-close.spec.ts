import { test, expect, type Page } from "@playwright/test";
import { SEED_CLOSER, SEED_PARENT, SEED_TEEN } from "../fixtures/seed-parent";

// Parent view of a linked teen, the child-rider AI-training box, and close + reactivate.
// Accounts come from tests/fixtures/seed-parent.ts (run by global-setup).

async function signIn(page: Page, who: { email: string; password: string }, next: string) {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}&method=email`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("parent opens My teen: messages, activity and filters", async ({ page }) => {
  await signIn(page, SEED_PARENT, "/parent");
  await expect(page).toHaveURL(/\/parent$/);
  const teenLink = page.locator("main").getByRole("link", { name: new RegExp(`${SEED_TEEN.first} ${SEED_TEEN.last}`) }).first();
  await expect(teenLink).toBeVisible();
  await teenLink.click();
  await expect(page).toHaveURL(/\/parent\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: `${SEED_TEEN.first} ${SEED_TEEN.last}` })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Messages", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Activity", exact: true })).toBeVisible();
  // The teen follows the parent (seeded), so the activity list and the Follows filter show it.
  await expect(page.locator("main li").filter({ hasText: `${SEED_PARENT.first} ${SEED_PARENT.last}` }).first()).toBeVisible();
  await page.getByRole("navigation", { name: "Show" }).getByRole("link", { name: "Follows", exact: true }).click();
  await expect(page).toHaveURL(/show=follows/);
  await expect(page.locator("main li").filter({ hasText: "Follows" }).first()).toBeVisible();
  await page.getByRole("navigation", { name: "Show" }).getByRole("link", { name: "Posts" }).click();
  await expect(page.getByText("Nothing here yet")).toBeVisible();
});

test("a parent can't open a teen who isn't theirs", async ({ page }) => {
  await signIn(page, SEED_CLOSER, "/chat");
  await expect(page).toHaveURL(/\/chat/);
  await page.goto("/parent/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("add a child rider with AI training yes, then turn it off and on", async ({ page }, info) => {
  const first = `Kid${info.project.name}${Date.now().toString(36)}`;
  await signIn(page, SEED_PARENT, "/parent/kids");
  await expect(page).toHaveURL(/\/parent\/kids$/);
  await page.locator("#c-first").fill(first);
  await page.locator("#c-last").fill("Sample");
  await page.locator("#c-birth").fill("2017-05-04");
  await page.locator("input[name=agree]").check();
  await page.locator("input[name=ai_training]").check();
  await page.getByRole("button", { name: "Add child rider" }).click();
  const row = page.locator("main li").filter({ hasText: `${first} Sample` });
  await expect(row).toBeVisible();
  await expect(row).toContainText("AI training: Yes");
  await row.getByRole("button", { name: "Turn AI training off" }).click();
  await expect(row).toContainText("AI training: No");
  await row.getByRole("button", { name: "Turn AI training on" }).click();
  await expect(row).toContainText("AI training: Yes");
});

test("add a child rider with AI training no", async ({ page }, info) => {
  const first = `Kidno${info.project.name}${Date.now().toString(36)}`;
  await signIn(page, SEED_PARENT, "/parent/kids");
  await page.locator("#c-first").fill(first);
  await page.locator("#c-last").fill("Sample");
  await page.locator("#c-birth").fill("2018-02-01");
  await page.locator("input[name=agree]").check();
  await page.getByRole("button", { name: "Add child rider" }).click();
  const row = page.locator("main li").filter({ hasText: `${first} Sample` });
  await expect(row).toContainText("AI training: No");
  await expect(row.getByRole("button", { name: "Turn AI training on" })).toBeVisible();
});

test("close my account, then reactivate it", async ({ page }) => {
  await signIn(page, SEED_CLOSER, "/support/data");
  await expect(page).toHaveURL(/\/support\/data$/);
  const close = page.getByRole("button", { name: "Close my account" });
  await expect(close).toBeDisabled();
  await page.getByLabel("Type CLOSE to confirm").fill("close");
  await expect(close).toBeEnabled();
  await close.click();
  await expect(page).toHaveURL(/\/reactivate$/);
  await expect(page.getByRole("heading", { name: "Your account is closed" })).toBeVisible();
  await expect(page.getByText(`Hi ${SEED_CLOSER.first}.`)).toBeVisible();
  // A closed account is sent back here from the app.
  await page.goto("/chat");
  await expect(page).toHaveURL(/\/reactivate$/);
  await page.getByRole("button", { name: "Reactivate my account" }).click();
  await expect(page).not.toHaveURL(/\/reactivate/);
  await page.goto("/support/data");
  await expect(page.getByRole("button", { name: "Close my account" })).toBeVisible();
});

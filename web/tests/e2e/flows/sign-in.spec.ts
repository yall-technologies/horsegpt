import { test as base, expect } from "@playwright/test";
import { checkA11y, pageAlert } from "../helpers";
import { SEED_MEMBER, signInAsMember } from "./member";

// Flow: a member signs in, lands in the app, and signs out again. Wrong passwords are refused.
base("sign in, land in chat, sign out", async ({ page }) => {
  await signInAsMember(page);
  await expect(page.getByRole("heading", { name: "What do you want to know?" })).toBeVisible();
  await checkA11y(page, "chat-signed-in");
  await page.context().clearCookies();
  await page.goto("/today");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Ftoday/);
});

base("a wrong password is refused", async ({ page }) => {
  await page.goto("/sign-in?method=email");
  await page.getByLabel("Email").fill(SEED_MEMBER.email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(pageAlert(page)).toContainText("don't match a member");
  await checkA11y(page, "sign-in-error");
});

export { expect };

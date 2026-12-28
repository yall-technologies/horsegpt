import { test, expect } from "@playwright/test";
import { signUpMember } from "./helpers";

// A language is always shown by its own name, so somebody who picked Spanish can find the way back to English.
test("Look and language: in Spanish, English is still called English and switches back", async ({ page }) => {
  await signUpMember(page, "lang-names");
  await page.goto("/account");
  await page.locator("label", { hasText: /^Español$/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.reload();
  await expect(page.getByRole("heading", { name: "Apariencia e idioma" })).toBeVisible();
  // These words come from the list that swaps every screen's text, so once they show, the whole page has been through it.
  await expect(page.getByRole("main").getByText("Tu perfil", { exact: true }).first()).toBeVisible();
  await page.locator("label", { hasText: /^English$/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Look and language" })).toBeVisible();
});

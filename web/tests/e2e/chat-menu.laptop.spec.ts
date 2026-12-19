import { test, expect } from "@playwright/test";
import { ask, newMemberEachTest } from "./chat-setup";

// The top-bar chat menu is for laptops (phones use the sidebar list), so phone projects leave out *.laptop.spec.ts files.
newMemberEachTest();

test("the chat menu offers Rename, Copy link and Delete (laptop)", async ({ page }) => {
  await ask(page, "Rename me please");
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}/, { timeout: 30_000 });
  await page.getByRole("button", { name: "Chat options" }).click();
  const menu = page.getByRole("menu", { name: "Chat options" });
  await expect(menu.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Copy link" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Delete this chat" })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByLabel("New name for this chat").fill("Cool-out plan");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Cool-out plan" }).first()).toBeAttached({ timeout: 10_000 });
});

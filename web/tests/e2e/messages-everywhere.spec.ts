import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";
import { seedMember } from "./seed-member";

// Messages W36 on the real database: send with the keyboard, pick a chat background everyone sees, share words and a
// link into a chat, and open the storage screen. The other member is a made-up "Sample".
test("keyboard send, background, share to a chat, storage", async ({ page }) => {
  const other = await seedMember("Rider");
  await signUpMember(page, "everywhere");
  await page.goto(`/messages/new?member=${other.no}`);
  await page.getByLabel(/Message to/).fill("Are you hauling Saturday?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const chat = page.url();

  const laptop = await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches);
  await page.getByLabel("Write a message").fill("Leaving at six.");
  await page.getByLabel("Write a message").press(laptop ? "Enter" : "Control+Enter");
  const msgs = page.getByRole("region", { name: "Messages", exact: true });
  await expect(msgs.getByText("Leaving at six.")).toBeVisible();

  await page.goto(`${chat}/info`);
  const bg = page.getByRole("region", { name: "Background" });
  await bg.getByLabel("Hay").check();
  await bg.getByRole("button", { name: "Save background" }).click();
  await checkA11y(page, "chat-info-background");
  await page.goto(chat);
  await expect(page.locator('[data-chat-theme="hay"]')).toBeVisible();

  await page.goto("/messages/share?title=Sale%20list&url=https%3A%2F%2Fexample.test%2Fsale");
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("Sale list\nhttps://example.test/sale");
  await checkA11y(page, "share-to-chat");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(chat);
  await expect(msgs.getByText("https://example.test/sale")).toBeVisible();

  await page.goto("/messages/settings/storage");
  await expect(page.getByRole("heading", { level: 1, name: "Message storage" })).toBeVisible();
  await checkA11y(page, "message-storage");
});

import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";
import { seedMember } from "./seed-member";

// Messages W29 on the real database (no AI model is called): Catch me up starts off and turns on from settings;
// No AI in this chat hides Help me write and the sticker maker; @HorseGPT in a No AI chat is refused with the words kept.
test("AI in chats: Catch me up choice, No AI in this chat, @HorseGPT refused there", async ({ page }) => {
  const friend = await seedMember("Pal");
  await signUpMember(page, "aichat");
  await page.goto("/messages/settings");
  await page.getByRole("button", { name: "Turn on Catch me up" }).click();
  await expect(page.getByRole("button", { name: "Turn off Catch me up" })).toBeVisible();
  await checkA11y(page, "message-settings-ai");

  await page.goto(`/messages/new?member=${friend.no}`);
  await page.getByLabel(/Message to/).fill("Entries close Friday");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Help me write")).toBeVisible();
  await expect(page.getByRole("link", { name: "Make a sticker from a photo" })).toBeVisible();

  await page.getByText("Chat info").click();
  await page.getByRole("button", { name: "No AI in this chat" }).click();
  await expect(page.getByText("No AI in this chat is on.")).toBeVisible();
  await expect(page.getByText("Help me write")).toHaveCount(0);
  await page.getByLabel("Write a message").fill("@HorseGPT when is the farrier due?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("AI is off in this chat. Your words are still here.")).toBeVisible();
  await expect(page.getByLabel("Write a message")).toHaveValue("@HorseGPT when is the farrier due?");
  await checkA11y(page, "conversation-no-ai");
});

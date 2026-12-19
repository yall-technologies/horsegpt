import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";
import { seedMember } from "./seed-member";

// Messages W22-W23 on the real database: send a photo, describe it, find it with photo search, put it in an album,
// see links in the media tab, and keep the low-data choice. The other member is made with a made-up name.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("media: photo, describe, photo search, album, links tab, low-data mode", async ({ page }) => {
  const friend = await seedMember("Pal");
  await signUpMember(page, "media");
  await page.goto(`/messages/new?member=${friend.no}`);
  await page.getByLabel(/Message to/).fill("Entries close Friday: https://example.test/entries");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const thread = page.url().split("/").pop()!;

  await page.getByLabel("Photo or file").setInputFiles({ name: "arena.png", mimeType: "image/png", buffer: PNG });
  const bubble = page.locator("li[id^='m-']", { has: page.locator("img") }).last();
  await expect(bubble).toBeVisible();
  await bubble.getByLabel("Message actions").click();
  await bubble.getByRole("link", { name: "Describe photo" }).click();
  await expect(page.getByRole("heading", { name: "Describe photo" })).toBeVisible();
  await checkA11y(page, "describe-photo");
  await page.getByLabel("Describe this photo").fill("Gray gelding warming up in the arena");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/messages/${thread}`));
  await expect(page.getByRole("img", { name: "Gray gelding warming up in the arena" })).toBeVisible();

  await page.goto(`/messages/${thread}/media`);
  await expect(page.getByRole("heading", { name: "Photos, files and links" })).toBeVisible();
  await checkA11y(page, "media-tab");
  await page.getByLabel("Search photos, files and links").fill("gelding");
  await page.getByRole("search").getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("img", { name: "Gray gelding warming up in the arena" })).toBeVisible();

  await page.goto(`/messages/${thread}/media`);
  await page.getByLabel("New album").fill("Spring show");
  await page.getByRole("button", { name: "Make album" }).click();
  await expect(page.getByRole("heading", { name: "Spring show" })).toBeVisible();
  await page.getByRole("link", { name: "Photos, files and links" }).click();
  await page.getByText("Add to album").first().click();
  await page.getByRole("button", { name: "Add", exact: true }).first().click();
  await page.getByRole("link", { name: /Spring show/ }).click();
  await expect(page.getByRole("img", { name: "Gray gelding warming up in the arena" })).toBeVisible();

  await page.goto(`/messages/${thread}/media?tab=links`);
  await expect(page.getByRole("link", { name: "https://example.test/entries" })).toBeVisible();

  await page.goto("/messages/settings");
  await page.getByLabel(/Low-data mode/).check();
  await page.getByRole("form", { name: "Photos and data" }).getByRole("button", { name: "Save" }).click();
  await expect.poll(async () => (await sql<{ n: string }>(`select count(*) n from horsegpt_lockbox.member_media_prefs where low_data`))[0]?.n).not.toBe("0");
});

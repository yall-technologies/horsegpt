import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Messages W28 on the real database: a group owner starts a topic, posts in it, closes it (the send box goes away),
// then starts a community, adds the group and sees it on the Community home. Made-up "Sample" names only.
test("topics and community home", async ({ page }) => {
  await signUpMember(page, "topics");
  const name = `Sample Topic Club ${randomUUID().slice(0, 6)}`;
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(name);
  await page.getByLabel(/Anyone can join/).check();
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const [g] = await sql<{ id: string }>(`select id from horsegpt.groups where name = $1`, [name]);

  await page.goto(`/messages/g/${g.id}`);
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  await page.getByRole("link", { name: "Topics" }).click();
  await expect(page.getByRole("heading", { name: "Topics" })).toBeVisible();
  await checkA11y(page, "topics");
  await page.getByLabel("New topic").fill("Hauling");
  await page.getByLabel("Tags (optional)").fill("Trailer, Saturday");
  await page.getByRole("button", { name: "Start topic" }).click();
  await expect(page.getByRole("heading", { name: "Hauling" })).toBeVisible();
  await page.getByLabel("Write in this topic").fill("Room for two in my trailer Saturday");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Room for two in my trailer Saturday")).toBeVisible();
  await checkA11y(page, "topic");
  await page.getByRole("button", { name: "Close topic" }).click();
  await expect(page.getByText("This topic is closed. Posts stay here to read.")).toBeVisible();

  await page.goto("/messages/c");
  await checkA11y(page, "communities");
  await page.getByLabel("Name").fill(`Sample Circuit ${randomUUID().slice(0, 6)}`);
  await page.getByRole("button", { name: "Start community" }).click();
  await expect(page).toHaveURL(/\/messages\/c\/[0-9a-f-]{36}$/);
  await expect(page.getByText("This community has no groups yet.")).toBeVisible();
  await page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "Add" }).click();
  await expect(page.getByRole("link", { name: "Open chat" })).toBeVisible();
  await checkA11y(page, "community-home");
});

import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Messages W27 on the real database: a group's admin tags themself, writes a welcome note and shares an invite link;
// a second member opens the link, joins, and sees the welcome note in the chat; the owner hands the chat to them. Made-up "Sample" names only.
test("group chat: tag, welcome note, invite link join", async ({ page, browser }) => {
  await signUpMember(page, "chatadmin");
  const name = `Sample Link Club ${randomUUID().slice(0, 6)}`;
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(name);
  await page.getByLabel(/Anyone can join/).check();
  await page.getByRole("button", { name: "Start the group" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const [g] = await sql<{ id: string }>(`select id from horsegpt.groups where name = $1`, [name]);

  await page.goto(`/messages/g/${g.id}`);
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const thread = page.url().split("/").pop()!;
  await page.goto(`/messages/${thread}/info`);
  await expect(page.getByRole("heading", { name: "Chat info" })).toBeVisible();
  await checkA11y(page, "chat-info");
  await page.getByLabel("Tag").first().fill("Trainer");
  await page.getByRole("button", { name: "Save", exact: true }).first().click();
  await expect(page.getByText("Trainer", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Welcome note").fill("Haul times go in the pinned list.");
  await page.getByRole("button", { name: "Save welcome note" }).click();
  await page.getByRole("button", { name: "Show invite link" }).click();
  const code = page.locator("code", { hasText: "/messages/join/" });
  await expect(code).toBeVisible();
  const link = (await code.textContent())!.trim();

  const ctx = await browser.newContext();
  const b = await ctx.newPage();
  await signUpMember(b, "linkjoiner");
  await b.goto(link);
  await expect(b.getByRole("heading", { name })).toBeVisible();
  await checkA11y(b, "invite-link");
  await b.getByRole("button", { name: "Join", exact: true }).click();
  await expect(b).toHaveURL(new RegExp(`/messages/${thread}$`));
  await expect(b.getByText("Haul times go in the pinned list.")).toBeVisible();
  await ctx.close();

  // The owner hands the chat to the person who joined and stays on as an admin.
  await page.goto(`/messages/${thread}/info`);
  await page.getByText("Make owner", { exact: true }).click();
  await page.getByRole("button", { name: /^Hand over to / }).click();
  await expect(page.getByText("Make owner", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Admin", { exact: true })).toBeVisible();
  await expect(page.getByText("Owner", { exact: true })).toBeVisible();
});

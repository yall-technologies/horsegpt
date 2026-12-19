import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Messages W31 on the real database: a member makes a folder and sees it as a filter chip; filters open; the owner of
// a page saves a reply, adds a keyword reply and turns on the away message. Made-up "Sample" names only.
test("folders, filters and page inbox tools", async ({ page }) => {
  const email = await signUpMember(page, "inboxplus");
  await page.goto("/messages/folders");
  await expect(page.getByRole("heading", { level: 1, name: "Folders" })).toBeVisible();
  await checkA11y(page, "folders");
  await page.getByRole("textbox", { name: "Name" }).last().fill("Buyers");
  await page.getByRole("button", { name: "Make folder" }).click();
  await expect(page.getByRole("link", { name: /Buyers/ })).toBeVisible();

  await page.goto("/messages");
  const filters = page.getByRole("navigation", { name: "Filters and folders" });
  await expect(filters.getByRole("link", { name: /Buyers/ })).toBeVisible();
  await filters.getByRole("link", { name: "Unread" }).click();
  await expect(page).toHaveURL(/filter=unread/);
  await checkA11y(page, "inbox-filter");

  const [{ id }] = await sql<{ id: string }>(
    `insert into horsegpt.profiles (owner_id, kind, slug, name) select id, 'farm', $2, 'Sample Lesson Barn'
       from auth.users where email = lower($1) returning id`, [email, `sample-${randomUUID().slice(0, 8)}`]);
  await page.goto(`/messages/p/${id}/tools`);
  await expect(page.getByRole("heading", { level: 1, name: "Inbox tools" })).toBeVisible();
  await page.getByLabel("Title").fill("Prices");
  await page.getByLabel("Reply", { exact: true }).fill("Lessons are listed on our page.");
  await page.getByLabel("Shortcut (optional)").fill("price");
  await page.getByRole("button", { name: "Save reply" }).click();
  await expect(page.getByText("Lessons are listed on our page.")).toBeVisible();
  await page.getByLabel("When a message says").fill("price");
  await page.getByRole("button", { name: "Add keyword reply" }).click();
  await expect(page.getByText(/answers with/)).toBeVisible();
  const away = page.getByRole("form", { name: "Away message" });
  await away.getByLabel(/Send it now/).check();
  await away.getByLabel("Message").fill("Out riding. We'll answer by five.");
  await away.getByRole("button", { name: "Save away message" }).click();
  await expect(away.getByLabel(/Send it now/)).toBeChecked();
  await checkA11y(page, "page-tools");
});

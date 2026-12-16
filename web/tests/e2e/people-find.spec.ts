import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Find people (/people): search a member and a farm page by name, open the member, follow, and the follow
// survives a reload. The other member and the farm are made straight in the test database with made-up names.

test("Find people: search by name, open a member, follow sticks after reload", async ({ page }) => {
  const first = `Zephyrine${randomUUID().slice(0, 4)}`;
  const email = `${first.toLowerCase()}@example.test`;
  const [inv] = await sql<{ code: string }>(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: inv.code, first_name: first, last_name: "Sample", residence_state: "TX", is_18_plus: true }]);
  const farm = `${first} Test Farm`;
  await sql(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, $3)`, [id, `sample-${randomUUID().slice(0, 8)}`, farm]);

  await signUpMember(page, "people");
  await page.goto("/people");
  await expect(page.getByText("Type at least 2 letters")).toBeVisible();
  await page.getByLabel("Name to search").fill(first);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(new RegExp(`/people\\?q=${first}`));
  await expect(page.getByRole("heading", { name: "Members" })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(farm) })).toBeVisible();
  await checkA11y(page, "find people results");

  await page.locator('a[href^="/members/"]', { hasText: first }).first().click();
  await expect(page).toHaveURL(/\/members\//);
  await page.getByRole("button", { name: new RegExp(`^Follow ${first}`) }).click();
  await expect(page.getByRole("button", { name: /Tap to unfollow/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Tap to unfollow/ })).toBeVisible();

  await page.goto("/people?q=qxqvj");
  await expect(page.getByText('No one found for "qxqvj"')).toBeVisible();
});

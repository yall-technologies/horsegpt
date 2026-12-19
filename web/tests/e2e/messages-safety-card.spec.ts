import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";
import { seedMember } from "./seed-member";

// Messages W34 on the real database: a new 1:1 chat shows the safety card (information only); Block and report sends
// the report and the block together and goes back to the inbox. The other member is a made-up "Sample".
test("new-chat safety card and block and report", async ({ page }) => {
  const other = await seedMember("Seller");
  const email = await signUpMember(page, "safety");
  await page.goto(`/messages/new?member=${other.no}`);
  await page.getByLabel(/Message to/).fill("Is the gelding still for sale?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const card = page.getByRole("region", { name: /About / });
  await expect(card.getByText(/Joined /)).toBeVisible();
  await expect(card.getByText("Doesn't follow you")).toBeVisible();
  await checkA11y(page, "safety-card");
  await card.locator("summary").filter({ hasText: "Block and report" }).click();
  await card.getByLabel("What's wrong").selectOption("spam");
  await card.getByRole("button", { name: "Block and report" }).click();
  await expect(page).toHaveURL(/\/messages\?blocked=1$/);
  const rows = await sql<{ n: string }>(
    `select count(*) n from horsegpt.blocks b join auth.users u on u.id = b.blocker where u.email = lower($1) and b.blocked = $2`, [email, other.id]);
  expect(rows[0].n).toBe("1");
});

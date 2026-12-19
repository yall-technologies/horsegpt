import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";
import { seedMember } from "./seed-member";

// Messages W30 on the real database: a card's buttons show under its message and open the owning app's own page.
// The buttons are put on the message straight in the test database (as Marketplace's door would through
// dm_send_buttons); made-up names and paths only.
test("card buttons open the owning app", async ({ page }) => {
  const friend = await seedMember("Pal");
  await signUpMember(page, "buttons");
  await page.goto(`/messages/new?member=${friend.no}`);
  await page.getByLabel(/Message to/).fill("Sample saddle for sale");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
  const thread = page.url().split("/").pop()!;
  const [m] = await sql<{ id: string }>(`select id from horsegpt_lockbox.dm_messages where thread_id = $1 order by created_at desc limit 1`, [thread]);
  await sql(`insert into horsegpt_lockbox.dm_message_buttons (message_id, slot, kind, label, target_app, target_path) values
    ($1, 1, 'offer', 'Make offer', 'marketplace', '/marketplace'), ($1, 2, 'open', 'See listing', 'marketplace', '/marketplace')`, [m.id]);
  await page.reload();
  const actions = page.getByRole("group", { name: "Actions" });
  await expect(actions.getByRole("link", { name: "Make offer" })).toHaveAttribute("href", "/marketplace");
  await expect(actions.getByRole("link", { name: "See listing" })).toBeVisible();
  await checkA11y(page, "card-buttons");
});

import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { another, join } from "./messages-helpers";

// The parent's screens for a group chat the child is no longer in.
test("a linked parent opens a group chat the child has left, up to that moment", async ({ page, browser }) => {
  const parent = await join(page, "left-parent");
  const teen = await another(browser, "left-child");
  const owner = await another(browser, "left-owner");
  // Ages are fixed at sign-up, so the test member is made younger with the database's own guards off.
  await sql(`begin; set local session_replication_role = replica; update horsegpt.accounts set adult_on = (current_date + interval '3 years')::date, is_18_plus = false, age_group = '13_17' where user_id = '${teen.id}'; commit`);
  await sql(`insert into horsegpt_lockbox.guardian_links (guardian_link, minor_link, relationship, approved_at)
    select g.link_id, m.link_id, 'parent', now() from horsegpt_lockbox.links g, horsegpt_lockbox.links m where g.user_id = $1 and m.user_id = $2`, [parent.id, teen.id]);
  const [group] = await sql<{ id: string }>(`insert into horsegpt.groups (owner_id, name, slug) values ($1, 'Sample Trail Friends', 'left-' || left(gen_random_uuid()::text, 8)) returning id`, [owner.id]);
  await sql(`insert into horsegpt.group_members (group_id, user_id, role, status) values ($1, $2, 'owner', 'active'), ($1, $3, 'member', 'active') on conflict do nothing`, [group.id, owner.id, teen.id]);
  const says = (words: string) => sql(`insert into horsegpt_lockbox.group_messages (group_id, sender_link, body) select $1, link_id, $3 from horsegpt_lockbox.links where user_id = $2`, [group.id, owner.id, words]);
  await says("Meet at the east gate");
  await sql(`delete from horsegpt.group_members where group_id = $1 and user_id = $2`, [group.id, teen.id]);
  await says("Moved to the west gate");
  await page.goto(`/parent/${teen.id}`);
  const row = page.getByRole("link", { name: /Sample Trail Friends/ });
  await expect(row).toContainText("no longer in it since");
  await expect(row).toContainText("1 message");
  await row.click();
  await expect(page.getByText("is no longer in this chat. You see what was said until then.")).toBeVisible();
  await expect(page.getByText("Meet at the east gate")).toBeVisible();
  await expect(page.getByText("Moved to the west gate")).toHaveCount(0);
  await checkA11y(page, "parent-left-chat");
  await Promise.all([teen.close(), owner.close()]);
});

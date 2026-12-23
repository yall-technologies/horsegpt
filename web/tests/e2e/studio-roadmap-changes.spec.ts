import { expect, test, type Page } from "@playwright/test";
import { signInAsMember } from "./flows/member";
import { sql } from "./helpers";

async function asAdmin(page: Page) {
  await signInAsMember(page);
  const [row] = await sql<{ id: string }>(
    `select id from auth.users where lower(email) = lower($1)`,
    [process.env.E2E_MEMBER_EMAIL ?? "e2e.member@example.test"],
  );
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [row.id]);
  return row.id;
}

test("studio roadmap change requests send a signed-out visitor to sign-in", async ({ page }) => {
  await page.goto("/studio/roadmap");
  await expect(page).toHaveURL(/sign-in/);
});

test("admin can log and accept a roadmap change request", async ({ page }) => {
  const userId = await asAdmin(page);
  const marker = `E2E governance ${Date.now()}`;
  try {
    await page.goto("/studio/roadmap");
    const panel = page.getByTestId("roadmap-change-requests");
    await expect(panel.getByRole("heading", { name: "Change requests" })).toBeVisible();
    await panel.getByLabel("Change type").selectOption("rescope");
    await panel.getByLabel("Item ID").fill("S-0-04-05");
    await panel.getByLabel("Why this change").fill(marker);
    await panel.getByLabel("Pull request link").fill("https://github.com/yall-technologies/horsegpt/pull/50");
    await panel.getByLabel("Reason (saved in the audit log)").first().fill("Log the RC-1 request from the studio page.");
    await panel.getByRole("button", { name: "Log change request" }).click();
    await expect(page.getByText(`Logged a rescope request for S-0-04-05.`)).toBeVisible();
    await page.goto("/studio/roadmap");
    const row = page.getByTestId("roadmap-change-row").filter({ hasText: marker });
    await expect(row).toBeVisible();
    await expect(row).toContainText("RC-1 done");
    await expect(row).toContainText("RC-2 done");
    await expect(row).toContainText("proposed");
    await row.getByLabel("Reason (saved in the audit log)").first().fill("Accept the logged roadmap change request.");
    await row.getByRole("button", { name: "Accept request" }).click();
    const decided = page.getByTestId("roadmap-change-row").filter({ hasText: marker });
    await expect(decided).toContainText("accepted");
    await expect(decided).toContainText("RC-4 done");
    await expect(decided.getByRole("button", { name: "Accept request" })).toHaveCount(0);
  } finally {
    await sql(`delete from horsegpt.roadmap_change_requests where rationale = $1`, [marker]);
    await sql(`delete from horsegpt.admins where user_id = $1`, [userId]);
  }
});

test("admin AI chats lists real member chats, opens one and logs it", async ({ page }) => {
  const userId = await asAdmin(page);
  const title = `Sample chat ${Date.now()}`;
  const [chat] = await sql<{ id: string }>(
    `insert into horsegpt_lockbox.conversations (link_id, title) select link_id, $2 from horsegpt_lockbox.links where user_id = $1 returning id`, [userId, title]);
  await sql(`insert into horsegpt_lockbox.messages (conversation_id, link_id, role, content)
    select id, link_id, 'user', 'How much hay for a sample horse?' from horsegpt_lockbox.conversations where id = $1`, [chat.id]);
  const opened = async () => (await sql(`select 1 from horsegpt.audit_log where actor = $1 and action = 'ai_chat.open' and target_id = $2`, [userId, chat.id])).length;
  try {
    await page.goto("/studio/ai-chats");
    const row = page.getByRole("button", { name: new RegExp(title) });
    await expect(row).toBeVisible();
    expect(await opened()).toBe(0);
    await row.click();
    await expect(page.getByText("How much hay for a sample horse?")).toBeVisible();
    expect(await opened()).toBe(1);
  } finally {
    await sql(`delete from horsegpt_lockbox.conversations where id = $1`, [chat.id]);
    await sql(`delete from horsegpt.admins where user_id = $1`, [userId]);
  }
});

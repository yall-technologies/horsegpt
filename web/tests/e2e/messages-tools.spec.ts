import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, sql } from "./helpers";
import { another, join, options, pair, say } from "./messages-helpers";

// The safety tools inside a chat: the scam warning, reporting, blocking, and folding away what a muted person writes.
const SCAM = "I will mail a cashier's check and you refund the difference";
const shot = (page: Page, name: string) => page.screenshot({ path: `${process.env.SHOT_DIR ?? "test-results"}/${name}-${test.info().project.name}.png`, fullPage: true });
const reported = async (by: string, target: string) => (await sql(`select 1 from horsegpt.reports where reporter = $1 and target_id = $2`, [by, target])).length;
async function sendReport(page: Page) {
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent.")).toBeVisible();
}

test("a private chat: the scam warning comes with the message, then report the message, report the person, and block", async ({ page, browser }) => {
  test.slow();
  const { a, b, chat } = await pair(page, browser);
  const warning = b.page.getByTestId("scam-warning");
  await say(a.page, SCAM);
  await expect(b.page.getByText(SCAM)).toBeVisible({ timeout: 30_000 });
  await expect(warning.filter({ hasText: "cashier's check" })).toHaveCount(1);
  await expect(a.page.getByTestId("scam-warning")).toHaveCount(0);
  await checkA11y(b.page, "chat-scam-warning");
  await shot(b.page, "chat-scam-warning");

  const menu = await options(b.page, SCAM);
  await menu.getByText("Report", { exact: true }).click();
  await shot(b.page, "chat-message-menu");
  await sendReport(b.page);
  const [m] = await sql<{ id: string }>(`select id from horsegpt_lockbox.dm_messages where thread_id = $1 and body = $2`, [chat, SCAM]);
  expect(await reported(b.id, m.id)).toBe(1);

  await b.page.goto(`/messages/${chat}/info`);
  const safety = b.page.getByRole("region", { name: "Safety" });
  await safety.getByText("Report", { exact: true }).click();
  await sendReport(b.page);
  expect(await reported(b.id, a.id)).toBe(1);
  await shot(b.page, "chat-details-safety");
  await safety.getByRole("button", { name: "Block this member" }).click();
  await safety.getByRole("button", { name: /^Tap again to block/ }).click();
  await expect(b.page).toHaveURL(/\/messages$/);
  await a.page.goto(`/messages/${chat}`);
  await expect(a.page.getByLabel(/^Write a message/)).toHaveCount(0);
  await b.page.goto(`/messages/${chat}`);
  await expect(b.page.getByText("This conversation isn't here")).toBeVisible();
  await b.page.goto("/safety");
  await b.page.getByRole("button", { name: "Unblock" }).click();
  await expect(b.page.getByRole("button", { name: "Unblock" })).toHaveCount(0);
  await b.page.goto(`/messages/${chat}`);
  await expect(b.page.getByText(SCAM)).toBeVisible();
  await b.close();
});

test("a group chat: a muted person's messages fold away until unmuted, and a message can be reported and its sender blocked", async ({ page, browser }) => {
  test.slow();
  const a = await join(page, "folder");
  const b = await another(browser, "loud");
  await sql(`update horsegpt.accounts set first_name = 'Robin', last_name = 'Loud' where user_id = $1`, [b.id]);
  const slug = `sample-crew-${randomUUID().slice(0, 8)}`;
  const [g] = await sql<{ id: string }>(`insert into horsegpt.groups (owner_id, name, slug) values ($1, 'Sample crew', $2) returning id`, [a.id, slug]);
  await sql(`insert into horsegpt.group_members (group_id, user_id, role, status, joined_at) values ($1, $2, 'owner', 'active', now()), ($1, $3, 'member', 'active', now()) on conflict (group_id, user_id) do update set status = 'active'`, [g.id, a.id, b.id]);
  const words = "Who left the gate open?";
  await b.page.goto(`/groups/${slug}/chat`);
  await b.page.getByLabel("Write a message to the group").fill(words);
  await b.page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(b.page.getByRole("list", { name: "Messages" }).getByText(words)).toBeVisible();

  await a.page.goto(`/messages/${g.id}`);
  await expect(a.page.getByText(words)).toBeVisible();
  await (await options(a.page, words)).getByRole("button", { name: /^Mute Robin/ }).click();
  const fold = a.page.getByText(/^You muted Robin.*tap to show this/);
  await expect(fold).toBeVisible();
  await expect(a.page.getByText(words)).toBeHidden();
  await a.page.reload();
  await expect(a.page.getByText(words)).toBeHidden();
  await checkA11y(a.page, "chat-muted-person");
  await shot(a.page, "chat-muted-person");
  await fold.click();
  await expect(a.page.getByText(words)).toBeVisible();
  await (await options(a.page, words)).getByRole("button", { name: /^Unmute Robin/ }).click();
  await expect(fold).toHaveCount(0);
  await expect(a.page.getByText(words)).toBeVisible();

  const menu = await options(a.page, words);
  await menu.getByText("Report", { exact: true }).click();
  await sendReport(a.page);
  await menu.getByRole("button", { name: /^Block Robin/ }).click();
  await menu.getByRole("button", { name: /^Tap again to block/ }).click();
  await expect.poll(async () => (await sql(`select 1 from horsegpt.blocks where blocker = $1 and blocked = $2`, [a.id, b.id])).length).toBe(1);
  await b.close();
});

import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, sql } from "./helpers";
import { signInAsMember } from "./flows/member";

// The scam check end to end on the real database: a member reports an ad, a member who gets a scam message sees
// why it looks wrong, and an admin takes the ad down and adds a sign. The seller is made straight in the database.

async function seller(): Promise<string> {
  const id = randomUUID();
  const email = `seller-${id.slice(0, 8)}@example.test`;
  const [inv] = await sql<{ code: string }>(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: inv.code, first_name: "Seller", last_name: "Sample", residence_state: "TX", is_18_plus: true }]);
  return id;
}

test("report a scam ad, read the warning in a message, and take the ad down as an admin", async ({ page }, info) => {
  const tag = `${info.project.name} ${randomUUID().slice(0, 6)}`;
  const other = await seller();
  const [ad] = await sql<{ id: string }>(
    `insert into horsegpt.listings (seller_id, kind, title, status, photos) values ($1, 'horse_sale', $2, 'active', $3) returning id`,
    [other, `Mare ${tag}, pay with gift cards`, JSON.stringify([{ path: `${other}/one.jpg` }])]);
  await signInAsMember(page);
  const [me] = await sql<{ id: string }>(`select id from auth.users where lower(email) = lower($1)`, [process.env.E2E_MEMBER_EMAIL ?? "e2e.member@example.test"]);

  await page.goto(`/market/${ad.id}`);
  await page.locator("summary", { hasText: "Report" }).last().click();
  const box = page.locator("details[open] form");
  await box.getByRole("radio").first().check();
  await box.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Report sent.")).toBeVisible();
  await expect.poll(async () => (await sql(`select 1 from horsegpt.reports where target_id = $1 and reporter = $2`, [ad.id, me.id])).length).toBe(1);

  const [t] = await sql<{ id: string }>(`select id from (select set_config('request.jwt.claims', $1, false)) c, lateral (select horsegpt.dm_open($2) id) o`,
    [JSON.stringify({ sub: me.id, role: "authenticated" }), other]);
  for (const from of [me.id, other]) {
    await sql(`insert into horsegpt_lockbox.dm_messages (thread_id, sender_link, body)
      select $1, link_id, 'I will mail a cashier''s check and you refund the difference' from horsegpt_lockbox.links where user_id = $2`, [t.id, from]);
  }
  await page.goto(`/messages/${t.id}`);
  await expect(page.getByTestId("scam-warning")).toHaveCount(1);
  await expect(page.getByTestId("scam-warning")).toContainText("cashier's check");
  await checkA11y(page);
  await page.screenshot({ path: `${process.env.SHOT_DIR ?? "test-results"}/scam-message-${info.project.name}.png`, fullPage: true });

  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [me.id]);
  try {
    await page.goto("/studio/moderation");
    await expect(page.getByText(`Ad: Mare ${tag}`).first()).toBeVisible();
    await expect(page.getByText("Automatic check").first()).toBeVisible();
    await page.getByText("Add a sign", { exact: true }).click();
    await page.getByLabel("The words or the address").fill(`sign ${tag}`);
    await page.getByLabel("What the member reads").fill("A made-up sign for this test.");
    await page.locator("#sign-new-reason").fill("End to end test");
    await page.getByRole("button", { name: "Add it" }).click();
    await expect(page.getByText("Added. It counts from now on.")).toBeVisible();
    await checkA11y(page);
    await page.screenshot({ path: `${process.env.SHOT_DIR ?? "test-results"}/scam-admin-${info.project.name}.png`, fullPage: true });
    const card = page.locator("li", { hasText: `Ad: Mare ${tag}` }).first();
    await card.getByRole("textbox").fill("Asks for gift cards");
    const down = card.getByRole("button", { name: /take the ad down|tap again|sure/i });
    await down.click();
    const isDown = async () => (await sql(`select 1 from horsegpt.listings where id = $1 and hidden_at is not null`, [ad.id])).length;
    if (await down.isVisible().catch(() => false) && !(await isDown())) await down.click({ timeout: 3000 }).catch(() => undefined); // some buttons ask twice
    await expect.poll(isDown).toBe(1);
  } finally {
    await sql(`delete from horsegpt.admins where user_id = $1`, [me.id]);
  }
});

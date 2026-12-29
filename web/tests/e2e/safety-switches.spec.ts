import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Refunds, running a failed notice again and muting each have an Admin switch. Off takes the button away and keeps the page.
// Refunds start off, so that switch goes back to off at the end.
const KEYS = ["refund_desk", "notice_resend", "mute_everywhere"];
const flip = (on: boolean) => sql(`update horsegpt.feature_flags set enabled = $1 where key = any($2)`, [on, KEYS]);
const row = async (q: string, p: unknown[]) => (await sql<{ id: string }>(q, p))[0].id;

test("an admin can switch off refunds, running a notice again and muting a chat", async ({ page, browser }) => {
  test.slow(); // a switch is read again within 15 seconds
  const code = randomUUID().slice(0, 8), shot = (name: string) => `/tmp/safety-${name}-${test.info().project.name}.png`;
  const mail = await signUpMember(page, "switch-admin");
  const other = await browser.newContext();
  const giverMail = await signUpMember(await other.newPage(), "switch-giver");
  const id = (email: string) => row(`select id from auth.users where email = $1`, [email]);
  const [admin, giver] = [await id(mail), await id(giverMail)];
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [admin]);
  const farm = await row(`insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Farm', $2) returning id`, [admin, `farm-${code}`]);
  const fund = await row(`insert into horsegpt.fundraisers (profile_id, created_by, title, story, goal_cents) values ($1, $2, 'Winter hay', 'Hay for the winter', 100000) returning id`, [farm, admin]);
  await sql(`insert into horsegpt.fundraiser_donations (fundraiser_id, donor_id, amount_cents, status, paid_at, payment_intent) values ($1, $2, 2500, 'paid', now(), $3)`, [fund, giver, `pi_${code}`]);
  await sql(`select horsegpt.svc_notice_failed(jsonb_build_object('id', $1::text, 'type', 'charge.refunded', 'created', extract(epoch from now())::bigint), 'Sample trouble')`, [`evt_${code}`]);
  const chat = await row(`insert into horsegpt.barnline_threads (member_a, member_b) values (least($1::uuid, $2::uuid), greatest($1::uuid, $2::uuid)) returning id`, [admin, giver]);
  await sql(`insert into horsegpt.barnline_messages (thread_id, sender_id, body) values ($1, $2, 'See you at the barn')`, [chat, giver]);
  const [{ no }] = await sql<{ no: string }>(`select member_no::text as no from horsegpt.accounts where user_id = $1`, [giver]);

  const jobs = page.locator("section > div").filter({ hasText: `evt_${code}` }).getByRole("button", { name: "Run again" });
  const back = page.getByText("Give money back");
  const mute = page.getByRole("button", { name: "Mute chat" });
  const see = async (on: boolean) => {
    const n = on ? 1 : 0;
    await expect(async () => {
      await page.goto("/admin/dlq");
      await expect(page.getByText(`evt_${code}`)).toBeVisible();
      await expect(jobs).toHaveCount(n, { timeout: 1500 });
    }).toPass({ timeout: 40_000 });
    await page.screenshot({ path: shot(`notices-${on ? "on" : "off"}`), fullPage: true });
    await expect(async () => {
      await page.goto(`/admin/members/${no}`);
      await expect(page.getByText("Gift to Winter hay")).toBeVisible();
      await expect(back).toHaveCount(n, { timeout: 1500 });
    }).toPass({ timeout: 40_000 });
    await page.getByText("Gift to Winter hay").scrollIntoViewIfNeeded();
    await page.screenshot({ path: shot(`payments-${on ? "on" : "off"}`), fullPage: true });
    await expect(async () => {
      await page.goto(`/messages/${chat}`);
      await expect(page.getByRole("region", { name: "Safety" })).toBeVisible();
      await expect(mute).toHaveCount(n, { timeout: 1500 });
    }).toPass({ timeout: 40_000 });
    await page.screenshot({ path: shot(`chat-${on ? "on" : "off"}`), fullPage: true });
  };
  try {
    await flip(true);
    await see(true);
    await checkA11y(page, "chat-safety");
    await flip(false);
    await see(false);
  } finally {
    await flip(true);
    await sql(`update horsegpt.feature_flags set enabled = false where key = 'refund_desk'`);
    await sql(`delete from horsegpt.admins where user_id = $1`, [admin]);
    await other.close();
  }
});

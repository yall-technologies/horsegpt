import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { makeMember, onDevice, tapTwice, type TestMember } from "../fixtures/account-members";
import { checkA11y, pageAlert, sql } from "./helpers";

// Team seats, invite earnings and the thinking-ahead cards on the real tables. Stripe is never called and no money is real.
const size = (project: string) => ({ viewport: project === "phone" ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
const SLOW_MS = 2500;
const SHARE_BPS = [4000, 3000, 2000, 1000];

/** A paid Business plan as the payment event leaves it: the plan, and the first seat for the person who pays. */
async function businessPlan(who: TestMember, seats: number) {
  await sql(`with s as (insert into horsegpt.subscriptions (account_id, plan_slug, status, stripe_subscription_id, seats, billing_interval, current_period_end)
                        values ($1, 'business', 'active', $2, $3, 'month', now() + interval '20 days') returning id)
             insert into horsegpt.team_seats (subscription_id, user_id, role, accepted_at) select id, $1, 'owner', now() from s`,
    [who.id, `sub_${randomUUID().replace(/-/g, "").slice(0, 14)}`, seats]);
}

test("somebody who pays for Business gives a seat, the person takes it, and it is taken back", async ({ browser }, info) => {
  const [boss, hand] = [await makeMember("boss"), await makeMember("hand")];
  await businessPlan(boss, 2);
  const page = await onDevice(browser, boss, "/plans/team", size(info.project.name));
  await page.getByLabel("Their email").fill(hand.email);
  await page.getByRole("button", { name: "Give a seat" }).click();
  const seat = page.getByRole("listitem").filter({ hasText: hand.email });
  await expect(seat).toContainText("Not taken yet");
  await expect(page.getByText("Every seat is taken.")).toBeVisible();
  await checkA11y(page, "team seats");

  const theirs = await onDevice(browser, hand, "/plans", size(info.project.name));
  await theirs.getByRole("button", { name: "Take this seat" }).click();
  await expect(theirs.getByRole("heading", { name: "Your plan: Business" })).toBeVisible();

  await page.reload();
  const taken = page.getByRole("listitem").filter({ hasText: hand.first }).filter({ hasNotText: "Not taken yet" }).last();
  await tapTwice(taken, /^Take back/, /Tap again/);
  await expect(page.getByLabel("Their email")).toBeVisible();
  await theirs.reload();
  await expect(theirs.getByRole("heading", { name: "Your plan: Business" })).toHaveCount(0);
});

test("invite earnings show each level, waiting and ready money, and practice sales on their own", async ({ browser }, info) => {
  const me = await makeMember("earner");
  const line = (tier: number, cents: number, daysAgo: number, practice: boolean) => sql(
    `insert into horsegpt.plan_affiliate_earnings (sale_event_id, tier, affiliate_id, payee_id, entry_kind, plan_slug, net_cents, pool_bps, tier_bps, before_bps, amount_cents, available_on, test_mode)
     values (gen_random_uuid(), $2, $1, $1, 'sale', 'plus', 2000, 3333, $3, 0, $4, current_date + 14 - $5::int, $6)`, [me.id, tier, SHARE_BPS[tier - 1], cents, daysAgo, practice]);
  await line(1, 266, 0, false);
  await line(2, 200, 20, false);
  await line(1, 999, 20, true);
  const page = await onDevice(browser, me, "/invite/earnings", size(info.project.name));
  const money = page.getByRole("region", { name: "Your money" });
  await expect(money).toContainText("$2.66");
  await expect(money).toContainText("$2.00");
  await expect(money).toContainText("$9.99");
  await expect(page.getByRole("region", { name: "Every sale" }).getByRole("listitem")).toHaveCount(3);
  await checkA11y(page, "invite earnings");
  await page.getByRole("link", { name: "See it in your wallet" }).click();
  await expect(page).toHaveURL(/\/wallet/);
  await expect(page.getByText("$2.66").first()).toBeVisible();
  await expect(page.getByText("$9.99")).toHaveCount(0);
  await page.getByRole("link", { name: "See every invite sale" }).click();
  await expect(page).toHaveURL(/\/invite\/earnings/);
});

test("a card is made from a member's own horse, put off, brought back, and a kind is turned off", async ({ browser }, info) => {
  const me = await makeMember("ahead");
  const [farm] = await sql<{ id: string }>(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, 'Sample Ahead Farm') returning id`, [me.id, `ahead-${me.id.slice(0, 8)}`]);
  await sql(`insert into horsegpt.animals (owner_id, farm_id, name) values ($1, $2, 'Sample Gelding')`, [me.id, farm.id]);
  const page = await onDevice(browser, me, "/ai/proactive", size(info.project.name));
  const heading = page.getByRole("heading", { name: "Facts missing on this horse" });
  await expect(heading).toBeVisible();
  await checkA11y(page, "thinking ahead");
  await page.getByRole("button", { name: "Later" }).first().click();
  await expect(page.getByText("Put off. It comes back in a few days.")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(heading).toBeVisible();
  const kind = page.getByLabel("Facts missing on this horse");
  await kind.uncheck();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Facts missing on this horse")).not.toBeChecked();
  await expect(heading).toHaveCount(0);
});

test("a wrong seat email is refused in plain words", async ({ browser }) => {
  const boss = await makeMember("solo");
  await businessPlan(boss, 3);
  const page = await onDevice(browser, boss, "/plans/team");
  await page.getByLabel("Their email").fill(boss.email);
  await page.getByRole("button", { name: "Give a seat" }).click();
  await expect(pageAlert(page).first()).toContainText("already has a seat");
});

test("a tap before the page's scripts have loaded never takes a seat back", async ({ browser }) => {
  const [boss, hand] = [await makeMember("slow"), await makeMember("kept")];
  await businessPlan(boss, 2);
  await sql(`insert into horsegpt.team_seats (subscription_id, user_id, role, accepted_at) select id, $2, 'member', now() from horsegpt.subscriptions where account_id = $1`, [boss.id, hand.id]);
  const page = await onDevice(browser, boss, "/plans");
  await page.route("**/*.js*", async (route) => { await new Promise((go) => setTimeout(go, SLOW_MS)); await route.continue(); });
  await page.goto("/plans/team", { waitUntil: "commit" });
  await page.getByRole("button", { name: "Take back" }).click({ noWaitAfter: true });
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Every seat is taken.")).toBeVisible();
  expect((await sql(`select 1 from horsegpt.team_seats where user_id = $1 and removed_at is null`, [hand.id])).length).toBe(1);
});

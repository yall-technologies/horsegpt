// Cost per member: totals by plan for admins only, never saying who.
import { randomUUID } from "node:crypto";
import { db, as, asOwner, check, finish, mustFail } from "./harness/rls-harness.mjs";
import { assert, member, one } from "./harness/wave4-helpers.mjs";

const admin = async () => { const id = await member(); await asOwner(); await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]); return id; };
const report = async (boss) => { await as("authenticated", boss); return (await one(`select horsegpt.admin_member_cost() r`)).r; };
const plan = (r, slug) => r.plans.find((p) => p.slug === slug);
const subscribe = async (id) => {
  await asOwner();
  await db.query(`insert into horsegpt.subscriptions (account_id, beneficiary_id, plan_slug, status, stripe_subscription_id, current_period_end)
    values ($1, $1, 'plus', 'active', $2, now() + interval '20 days')`, [id, `sub_${randomUUID().replaceAll("-", "")}`]);
};
const asked = async (id, usd, daysAgo = 0, tokens = 100) => {
  await asOwner();
  await db.query(`insert into horsegpt.ai_usage (user_id, input_tokens, cost_usd, created_at) values ($1, $4, $2, now() - make_interval(days => $3))`, [id, usd, daysAgo, tokens]);
};

await check("AI cost and plan money land on the plan the member is on now", async () => {
  const [boss, free, paid] = [await admin(), await member(), await member()];
  const before = await report(boss);
  await subscribe(paid);
  await asked(paid, 0.25); await asked(paid, 9, 31); await asked(free, 0.05); await asked(null, 0.5); await asked(free, 0);
  const r = await report(boss);
  const add = (slug, k) => Math.round((plan(r, slug)[k] - plan(before, slug)[k]) * 100) / 100;
  assert(add("plus", "ai_cents") === 25 && add("free", "ai_cents") === 5, JSON.stringify(r.plans));
  assert(add("plus", "paying") === 1 && add("plus", "members") === 1 && add("plus", "money_cents") > 0, "the plan's money");
  assert(r.no_member_ai_cents - before.no_member_ai_cents === 50 && r.unpriced_calls - before.unpriced_calls === 1, "AI with no member, and AI with no price");
  assert(!JSON.stringify(r).includes(paid), "no ids");
});

await check("bills start empty, not zero", async () => {
  const r = await report(await admin());
  assert(r.bills.hosting === null && r.bills.texts === null && r.bills.other === null, JSON.stringify(r.bills));
});

await check("the card fee is the share really kept from plan payments", async () => {
  const boss = await admin();
  await asOwner();
  await db.query(`insert into horsegpt.invoices (stripe_invoice_id, status, currency, gross_cents, fee_cents, net_cents, paid_at) values ($1, 'paid', 'usd', 2000, 88, 1912, now())`, [`in_${randomUUID().replaceAll("-", "")}`]);
  const share = Number((await report(boss)).card_fee_share);
  assert(share > 0 && share < 1, String(share));
});

await check("members and signed-out people can't read it", async () => {
  await as("authenticated", await member());
  await mustFail(`select horsegpt.admin_member_cost()`);
  await as("anon", null);
  await mustFail(`select horsegpt.admin_member_cost()`);
});

await finish();

// A creator's monthly membership pays the creator's own Stripe account, less HorseGPT's share, every month. Made-up people and made-up
// Stripe answers. Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_pay_members.mjs
import assert from "node:assert/strict";
import { check, finish } from "./harness/rls-harness.mjs";
import { evt, rid } from "./harness/billing_admin-helpers.mjs";
import { flag, member, one, q, service } from "./harness/market-helpers.mjs";
import { cardPages, money, paidPage, pay } from "./harness/card-pages.mjs";
import { pressLearn } from "./harness/learn-doors.mjs";
import { changed, CLEARED, clearedSeller, on, says } from "./harness/seller-helpers.mjs";
import { sells } from "./harness/seller-sells.mjs";
import { notice, stripeHas, StripeError } from "./harness/stripe-doors.mjs";

const problem = (to) => new URL(to).searchParams.get("problem");
const charges = (creator) => q("select * from horsegpt.seller_charges where kind = 'membership' and item_id = $1 order by created_at, state desc", [creator]);
const earnings = (creator) => q("select * from horsegpt.creator_earnings where creator_id = $1 order by created_at, stripe_ref", [creator]);
const mine = (who) => q("select * from horsegpt.learn_memberships where member_id = $1 order by status", [who]);
/** What Stripe adds once a monthly page is paid: a subscription and its first bill, and no single payment. */
function monthly(page) {
  if (page.extra) return page.extra;
  const subscription = rid("sub_");
  stripeHas(`/subscriptions/${subscription}`, { id: subscription, status: "active", metadata: page.params.subscription_data.metadata, current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400 });
  page.extra = { subscription, invoice: rid("in_"), payment_intent: null };
  return page.extra;
}
const join1 = (page) => { if (page.status === "open") monthly(page); return pay(page); };
/** Next month's bill on the same subscription. */
const nextMonth = async (page) => (await notice(evt("invoice.paid", { id: rid("in_"), object: "invoice", subscription: page.extra.subscription, amount_paid: 900, currency: "usd", subscription_details: { metadata: page.params.subscription_data.metadata } })))[0].result;

/** A cleared creator with a $9.00 membership, and somebody who wants it. */
async function stand(answers) {
  await on(answers);
  const seller = await clearedSeller();
  await sells(seller.uid);
  const buyer = await member(), told = [];
  stripeHas(`/accounts/${seller.id}`, (p) => { if (p?.settings) told.push(p.settings.payouts.schedule.delay_days); return { id: seller.id, metadata: {}, ...CLEARED }; });
  return { ...seller, buyer, told, pages: cardPages(), join: (who = buyer) => pressLearn(who, "join", { creator: seller.uid, back: "/learn/videos" }) };
}

await check("a membership: the creator's own account is paid all but HorseGPT's share, counted once, and nobody owes them for it", async () => {
  const s = await stand();
  assert.equal(await s.join(), s.pages[0].url);
  assert.deepEqual([s.pages[0].params.mode, money(s.pages[0])], ["subscription", { to: s.id, seller: s.id, fee: 20 }]);
  assert.equal(await join1(s.pages[0]), "learn_paid");
  const [c, ...more] = await charges(s.uid), [e, ...others] = await earnings(s.uid), [m] = await mine(s.buyer);
  assert.deepEqual([more.length, others.length, c.state, c.seller_id, c.sale_id, c.amount_cents, c.cut_cents], [0, 0, "paid", s.uid, m.id, 900, 180]);
  assert.deepEqual([c.subscription_id, c.payment_intent, m.status, m.stripe_subscription_id], [s.pages[0].extra.subscription, null, "active", c.subscription_id]);
  assert.deepEqual([e.gross_cents, e.platform_fee_cents, e.net_cents, e.seller_charge_id, e.payout_id], [900, 180, 720, c.id, `card:${c.id}`]);
  await q("update horsegpt.creator_earnings set test_mode = false, available_on = current_date where id = $1", [e.id]);
  assert.equal(await service("svc_learn_mark_paid_out", [e.id], "tr_second"), 0, "it is never picked to be paid out again");
});

await check("next month: the same share, even if ours was changed since, counted once and not owed a second time", async () => {
  const s = await stand({ costs: "seller" });
  await s.join();
  assert.equal(money(s.pages[0]).fee, Number(((180 + 57) * 100 / 900).toFixed(2)), "a share of each month, never an amount");
  await join1(s.pages[0]);
  await q("update horsegpt.system_settings set value = '5000' where key = 'learn_platform_fee_bps'");
  assert.equal(await nextMonth(s.pages[0]), "learn_paid");
  const [c] = await charges(s.uid), all = await earnings(s.uid);
  assert.deepEqual(all.map((e) => [e.platform_fee_cents, e.card_cost_cents, e.seller_charge_id, e.payout_id]), Array(2).fill([180, 57, c.id, `card:${c.id}`]));
});

await check("the first bill's notice comes before the page's: still one month, and the page is marked paid", async () => {
  const s = await stand();
  await s.join();
  const { invoice, subscription } = monthly(s.pages[0]);
  await notice(evt("invoice.paid", { id: invoice, object: "invoice", subscription, amount_paid: 900, currency: "usd" }));
  assert.equal((await charges(s.uid))[0].state, "open");
  assert.equal(await join1(s.pages[0]), "learn_duplicate");
  assert.deepEqual([(await charges(s.uid))[0].state, (await earnings(s.uid)).length], ["paid", 1]);
});

await check("two taps: one page and one subscription, though each tap makes its own membership", async () => {
  const s = await stand();
  assert.equal(await s.join(), await s.join());
  assert.equal(s.pages.length, 1);
  assert.equal(await join1(s.pages[0]), "learn_paid");
  assert.deepEqual((await mine(s.buyer)).map((m) => m.status), ["active", "pending"]);
  assert.equal((await earnings(s.uid)).length, 1);
  assert.equal(problem(await s.join()), "have");
  assert.equal(s.pages.length, 1);
});

await check("paid, and the notice isn't here yet: another tap goes to the page that records it, not to a second subscription", async () => {
  const s = await stand();
  await s.join();
  monthly(s.pages[0]);
  paidPage(s.pages[0]);
  assert.match(await s.join(), new RegExp(`/learn/paid\\?session_id=${s.pages[0].id}`));
  assert.equal(s.pages.length, 1);
});

await check("the wrong seller is never paid: a new price or a new Stripe account closes the old page first", async () => {
  const s = await stand();
  await s.join();
  await q("update horsegpt.learn_creator_plans set monthly_cents = 1200 where creator_id = $1", [s.uid]);
  await s.join();
  const next = "acct_madeupnext0001";
  await q("set local session_replication_role = replica"); // a saved account only changes when staff start a seller over
  await q("update horsegpt.pay_accounts set stripe_account_id = $2 where owner_id = $1 and kind = 'seller'", [s.uid, next]);
  await q("set local session_replication_role = origin");
  await s.join();
  assert.deepEqual(s.pages.map((p) => [p.status, money(p).to, p.params.line_items[0].price_data.unit_amount]), [["expired", s.id, 900], ["expired", s.id, 1200], ["open", next, 1200]]);
  assert.equal(await join1(s.pages[0]), "closed");
  const other = await clearedSeller();
  await sells(other.uid);
  await pressLearn(s.buyer, "join", { creator: other.uid, back: "/learn/videos" });
  assert.deepEqual([money(s.pages[3]).to, (await charges(other.uid))[0].seller_id], [other.id, other.uid]);
});

await check("a creator who stops being cleared before the member pays: the page is closed, and no new one opens", async () => {
  const s = await stand();
  await s.join();
  says(s.id, { ...CLEARED, capabilities: { card_payments: "active", transfers: "inactive" } });
  assert.equal((await changed(s.id)).status, 200);
  assert.equal(await join1(s.pages[0]), "closed");
  assert.equal(problem(await s.join()), "nocards");
  assert.deepEqual([(await earnings(s.uid)).length, s.pages.length], [0, 1]);
});

await check("creators keep their wait: Stripe is told before the first member; without its yes there is no sale", async () => {
  const s = await stand({ wait: "keep" });
  stripeHas(`/accounts/${s.id}`, new StripeError("down", 500));
  assert.equal(problem(await s.join()), "failed");
  assert.equal(s.pages.length, 0);
  stripeHas(`/accounts/${s.id}`, (p) => { s.told.push(p.settings.payouts.schedule.delay_days); return {}; });
  await s.join();
  assert.deepEqual([s.told, s.pages.length], [["14"], 1]);
});

await check("switched off, nothing names the creator, and HorseGPT owes them as always", async () => {
  const s = await stand();
  await flag("seller_signup", false);
  await s.join();
  const { params } = s.pages[0];
  assert.deepEqual([money(s.pages[0]).to, params.expires_at, params.metadata.seller_charge, params.subscription_data.metadata.seller_charge], [undefined, undefined, undefined, undefined]);
  assert.equal(await join1(s.pages[0]), "learn_paid");
  const [e] = await earnings(s.uid);
  assert.deepEqual([e.seller_charge_id, e.payout_id, e.paid_out_at], [null, null, null]);
  assert.equal((await one("select count(*)::int n from horsegpt.seller_charges")).n, 0);
});
await finish();

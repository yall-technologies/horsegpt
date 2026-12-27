// A paid course or video pays the creator's own Stripe account, less HorseGPT's share. Made-up people and made-up Stripe answers.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_pay_learn.mjs
import assert from "node:assert/strict";
import { check, finish } from "./harness/rls-harness.mjs";
import { call, flag, member, one, q, service } from "./harness/market-helpers.mjs";
import { cardPages, money, paidPage, pay } from "./harness/card-pages.mjs";
import { pressLearn } from "./harness/learn-doors.mjs";
import { changed, CLEARED, clearedSeller, on, says } from "./harness/seller-helpers.mjs";
import { sells } from "./harness/seller-sells.mjs";
import { stripeHas, StripeError } from "./harness/stripe-doors.mjs";

const problem = (to) => new URL(to).searchParams.get("problem");
const charges = (item) => q("select * from horsegpt.seller_charges where item_id = $1 order by created_at, state desc", [item]);
const earnings = (creator) => q("select * from horsegpt.creator_earnings where creator_id = $1", [creator]);
const summary = async (creator) => (await call(creator, "select * from horsegpt.learn_my_earnings_summary()"))[0];
/** A cleared creator with a course and a video, and somebody who wants them. */
async function stand(answers) {
  await on(answers);
  const seller = await clearedSeller(), things = await sells(seller.uid), buyer = await member();
  const told = [];
  stripeHas(`/accounts/${seller.id}`, (p) => { if (p?.settings) told.push(p.settings.payouts.schedule.delay_days); return { id: seller.id, metadata: {}, ...CLEARED }; });
  const buy = (kind = "course", who = buyer) => pressLearn(who, "buy", { kind, id: things[kind], back: "/learn/videos" });
  return { ...seller, ...things, buyer, buy, told, pages: cardPages() };
}

for (const [kind, cents, cut] of [["course", 1500, 300], ["video", 500, 100]]) {
  await check(`a ${kind}: the creator's own account is paid all but HorseGPT's share, once, and nobody owes them for it`, async () => {
    const s = await stand(), item = s[kind];
    assert.equal(await s.buy(kind), s.pages[0].url);
    assert.deepEqual(money(s.pages[0]), { to: s.id, seller: s.id, fee: cut });
    assert.equal(await pay(s.pages[0]), "learn_paid");
    const [c, ...more] = await charges(item), [e, ...others] = await earnings(s.uid);
    assert.deepEqual([more.length, others.length, c.state, c.seller_id, c.amount_cents, c.payment_intent], [0, 0, "paid", s.uid, cents, s.pages[0].intent]);
    assert.deepEqual([e.gross_cents, e.platform_fee_cents, e.net_cents, e.card_cost_cents, e.seller_charge_id, e.payout_id], [cents, cut, cents - cut, 0, c.id, `card:${c.id}`]);
    const total = await summary(s.uid);
    assert.deepEqual([total.paid_out_cents, total.pending_cents, total.available_cents], [String(cents - cut), "0", "0"]);
    await q("update horsegpt.creator_earnings set test_mode = false, available_on = current_date where id = $1", [e.id]);
    assert.equal(await service("svc_learn_mark_paid_out", [e.id], "tr_second"), 0, "it is never picked to be paid out again");
    assert.deepEqual((await q("select cents, state from horsegpt.cash_earnings($1)", [s.uid])), [{ cents: cents - cut, state: "paid" }]);
    assert.equal((await call(s.buyer, "select horsegpt.learn_unlocked($1, $2) u", [kind, item]))[0].u, true);
  });
}

await check("the creator pays the card costs: they come out as well, and HorseGPT's share, so the commissions, stay the same", async () => {
  const s = await stand({ costs: "seller" });
  await s.buy();
  assert.equal(money(s.pages[0]).fee, 300 + 74);
  await pay(s.pages[0]);
  const [e] = await earnings(s.uid), total = await summary(s.uid);
  assert.deepEqual([e.platform_fee_cents, e.net_cents, e.card_cost_cents], [300, 1200, 74]);
  assert.deepEqual([total.gross_cents, total.fee_cents, total.net_cents], ["1500", "374", "1126"]);
});

await check("the share kept with the page counts, not one that was changed before the buyer paid", async () => {
  const s = await stand();
  await s.buy();
  await q("update horsegpt.system_settings set value = '5000' where key = 'learn_platform_fee_bps'");
  await pay(s.pages[0]);
  assert.equal((await earnings(s.uid))[0].platform_fee_cents, 300);
});

await check("two taps: one page and one payment, though each tap makes its own purchase", async () => {
  const s = await stand();
  assert.equal(await s.buy(), await s.buy());
  assert.equal(s.pages.length, 1);
  assert.equal(await pay(s.pages[0]), "learn_paid");
  const mine = await q("select status from horsegpt.learn_purchases where buyer_id = $1 order by status", [s.buyer]);
  assert.deepEqual(mine.map((p) => p.status), ["paid", "pending"]);
  assert.equal((await earnings(s.uid)).length, 1);
  assert.equal(problem(await s.buy()), "have");
  assert.equal(s.pages.length, 1);
});

await check("paid, and the notice isn't here yet: another tap goes to the page that records it, not to a second card page", async () => {
  const s = await stand();
  await s.buy();
  paidPage(s.pages[0]);
  assert.match(await s.buy(), new RegExp(`/learn/paid\\?session_id=${s.pages[0].id}`));
  assert.equal(s.pages.length, 1);
});

await check("the price or the creator changed: the old page is closed, and the right creator is paid the right price", async () => {
  const s = await stand();
  await s.buy();
  await q("update horsegpt.learn_prices set price_cents = 2000 where item_id = $1", [s.course]);
  await s.buy();
  const next = await clearedSeller();
  await q("update horsegpt.learn_prices set creator_id = $2 where item_id = $1", [s.course, next.uid]);
  await s.buy();
  assert.deepEqual(s.pages.map((p) => [p.status, money(p).to, money(p).fee]), [["expired", s.id, 300], ["expired", s.id, 400], ["open", next.id, 400]]);
  await pay(s.pages[2]);
  assert.deepEqual([(await earnings(s.uid)).length, (await earnings(next.uid)).length], [0, 1]);
});

await check("a creator who stops being cleared before the buyer pays: the page is closed, and no new one opens", async () => {
  const s = await stand();
  await s.buy();
  says(s.id, { ...CLEARED, capabilities: { card_payments: "active", transfers: "inactive" } });
  assert.equal((await changed(s.id)).status, 200);
  assert.equal(await pay(s.pages[0]), "closed");
  assert.equal(problem(await s.buy()), "nocards");
  assert.deepEqual([(await earnings(s.uid)).length, s.pages.length], [0, 1]);
});

await check("creators keep their wait: Stripe is told once, before the first sale; without its yes there is no sale", async () => {
  const s = await stand({ wait: "keep" });
  stripeHas(`/accounts/${s.id}`, new StripeError("down", 500));
  assert.equal(problem(await s.buy()), "failed");
  assert.equal(s.pages.length, 0);
  stripeHas(`/accounts/${s.id}`, (p) => { s.told.push(p.settings.payouts.schedule.delay_days); return {}; });
  await s.buy();
  await s.buy("video");
  assert.deepEqual([s.told, s.pages.length], [["14"], 2]);
  await q("update horsegpt.system_settings set value = '\"none\"' where key = 'seller_creator_wait'");
  await s.buy("course", await member());
  await s.buy("video", await member());
  assert.deepEqual(s.told, ["14", "minimum"]);
});

await check("a creator who never had a wait isn't changed at Stripe, and switched off nothing names the creator", async () => {
  const s = await stand();
  await s.buy();
  assert.deepEqual(s.told, []);
  await flag("seller_signup", false);
  const other = await member();
  await s.buy("course", other);
  assert.deepEqual([money(s.pages[1]).to, s.pages[1].params.expires_at, s.pages[1].params.metadata.seller_charge], [undefined, undefined, undefined]);
  assert.equal(await pay(s.pages[1]), "learn_paid");
  const [e] = await q("select * from horsegpt.creator_earnings where buyer_id = $1", [other]);
  assert.deepEqual([e.seller_charge_id, e.payout_id, e.paid_out_at], [null, null, null], "HorseGPT owes this one, as always");
  assert.equal((await one("select count(*)::int n from horsegpt.seller_charges")).n, 1);
});
await finish();

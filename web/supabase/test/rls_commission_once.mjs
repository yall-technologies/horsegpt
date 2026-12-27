// Every payment reaches the commission system once: made-up Stripe notices go through both real doors, then the real sender.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_commission_once.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { check, db, as, finish } from "./harness/rls-harness.mjs";
import { admin, asOwner, evt, HASH, member, one, rid, setPrices, subObject } from "./harness/billing_admin-helpers.mjs";
import { joinSeller, notice, sellerNotice, sendCommissions, stripeHas, waitOver } from "./harness/stripe-doors.mjs";

/** What the commission system was sent, as "kind payment_key cents". Money only: invites and sign-ups are left out. */
const sent = async (reply) => (await sendCommissions(reply)).filter((m) => m.payment_key).map((m) => `${m.kind} ${m.payment_key} ${m.data.gross_cents ?? "?"}`);
/** Sends whatever the set-up left in line, so a check sees only its own payments. */
const settle = async () => { await sendCommissions(); await asOwner(); };
const said = (answers) => answers.map((a) => `${a.status} ${a.result}`);

function bill(id, { cus, sub, cents, meta = {} }) {
  const tail = id.slice(3), charge = `ch_${tail}`, intent = `pi_${tail}`;
  const inv = { id, object: "invoice", customer: cus, subscription: sub, amount_paid: cents, amount_due: cents, currency: "usd", tax: 0,
    charge, payment_intent: intent, status: "paid", subscription_details: { metadata: meta } };
  stripeHas(`/subscriptions/${sub}`, { id: sub, metadata: meta });
  stripeHas(`/charges/${charge}`, { id: charge, payment_intent: intent, balance_transaction: { fee: 88 } });
  stripeHas(`/payment_intents/${intent}`, { id: intent, invoice: id });
  stripeHas(`/invoices/${id}`, inv);
  return inv;
}
async function giveBack(charge, intent, cents) {
  const refund = { id: rid("re_"), object: "refund", amount: cents, currency: "usd", status: "succeeded", charge, payment_intent: intent };
  stripeHas("/refunds", { data: [refund] });
  await notice(evt("charge.refunded", { id: charge, payment_intent: intent, refunded: true, amount_refunded: cents }));
  await notice(evt("refund.created", refund));
  return refund.id;
}
async function paidPlan(payment_status = "paid") {
  await setPrices();
  const uid = await member();
  await as("authenticated", uid);
  const intent = (await one(`select horsegpt.billing_start_checkout('plus', 'month', 1, true, 'terms-v1', $1) id`, [HASH])).id;
  await settle();
  const cus = rid("cus_"), sub = rid("sub_");
  const checkout = { id: rid("cs_test_"), mode: "subscription", payment_status, client_reference_id: intent, customer: cus, subscription: sub, metadata: {} };
  assert.deepEqual(said(await notice(evt("checkout.session.completed", checkout))), ["200 checkout_completed", "200 platform"]);
  await notice(evt("customer.subscription.created", subObject({ id: sub, customer: cus, intent })));
  return { cus, sub, cents: 2000, checkout };
}
async function payBill(plan) {
  const inv = bill(rid("in_"), plan);
  await notice(evt("invoice.paid", inv));
  await notice(evt("invoice.payment_succeeded", inv));
  return inv;
}

await check("a plan: the first payment, each renewal, a refund and a chargeback are each told once", async () => {
  const plan = await paidPlan();
  const first = await payBill(plan);
  assert.deepEqual(await sent(), [`sale_paid sale:${first.id} 2000`]);
  const second = await payBill(plan);
  assert.deepEqual(await sent(), [`sale_paid sale:${second.id} 2000`]);
  assert.deepEqual(await sent(), [], "nothing is left to send");
  const refund = await giveBack(first.charge, first.payment_intent, 2000);
  assert.deepEqual(await sent(), [`refund refund:${refund} 2000`]);
  const dispute = rid("dp_");
  await notice(evt("charge.dispute.created", { id: dispute, charge: second.charge, payment_intent: second.payment_intent, amount: 2000, currency: "usd", status: "needs_response" }));
  assert.deepEqual(await sent(), [`chargeback chargeback:${dispute} 2000`]);
});

await check("a plan paid by a bank debit that clears days later is told once, when it clears", async () => {
  const plan = await paidPlan("unpaid");
  assert.deepEqual(await sent(), []);
  await notice(evt("checkout.session.async_payment_succeeded", { ...plan.checkout, payment_status: "paid" }));
  const inv = await payBill(plan);
  assert.deepEqual(await sent(), [`sale_paid sale:${inv.id} 2000`]);
});

await check("a free start tells nothing, and the first bill with money is told once", async () => {
  const plan = await paidPlan("no_payment_required");
  await payBill({ ...plan, cents: 0 });
  assert.deepEqual(await sent(), []);
  const inv = await payBill(plan);
  assert.deepEqual(await sent(), [`sale_paid sale:${inv.id} 2000`]);
});

async function publishedVideo(author) {
  await as("authenticated", author);
  const video = (await one(`insert into horsegpt.learn_videos (title, provider, video_key) values ('Paid video', 'youtube', 'abcdefghijk') returning id`)).id;
  await as("authenticated", await admin());
  await db.query(`select horsegpt.learn_admin_set('video', $1, 'publish')`, [video]);
  await as("authenticated", author);
  return video;
}

await check("a Learn sale is told once with its amount, and so is its refund", async () => {
  const author = await member(), buyer = await member();
  const video = await publishedVideo(author);
  await db.query(`select horsegpt.learn_price_set('video', $1, 'paid', 1500)`, [video]);
  await as("authenticated", buyer);
  const buy = await one(`select * from horsegpt.learn_purchase_start('video', $1)`, [video]);
  await settle();
  const metadata = { kind: "learn_purchase", purchase_id: buy.purchase_id, buyer_id: buyer };
  const session = { id: rid("cs_test_"), mode: "payment", status: "complete", payment_status: "paid", amount_total: 1500, currency: "usd", payment_intent: rid("pi_"), metadata };
  assert.deepEqual(said(await notice(evt("checkout.session.completed", session))), ["200 learn_paid", "200 platform"]);
  assert.deepEqual(await sent(), [`sale_paid sale:${session.id} 1500`]);
  stripeHas(`/payment_intents/${session.payment_intent}`, { id: session.payment_intent, metadata });
  stripeHas("/checkout/sessions", { data: [session] });
  const refund = await giveBack(rid("ch_"), session.payment_intent, 1500);
  assert.deepEqual(await sent(), [`refund refund:${refund} -1500`]);
});

await check("a Learn membership: the first month and the next month are each told once", async () => {
  const creator = await member(), fan = await member();
  await as("authenticated", creator);
  await db.query(`select horsegpt.learn_creator_plan_set(900, 'Drills')`);
  await as("authenticated", fan);
  const { membership_id } = await one(`select * from horsegpt.learn_membership_start($1)`, [creator]);
  await settle();
  const meta = { kind: "learn_membership", membership_id, member_id: fan, creator_id: creator };
  const club = { cus: rid("cus_"), sub: rid("sub_"), cents: 900, meta };
  const month1 = bill(rid("in_"), club);
  await notice(evt("checkout.session.completed", { id: rid("cs_test_"), mode: "subscription", status: "complete", payment_status: "paid", amount_total: 900,
    currency: "usd", invoice: month1.id, subscription: club.sub, metadata: meta }));
  await notice(evt("invoice.paid", month1));
  assert.deepEqual(await sent(), [`sale_paid sale:${month1.id} 900`]);
  const month2 = await payBill(club);
  assert.deepEqual(await sent(), [`sale_paid sale:${month2.id} 900`]);
});

async function ticket() {
  await asOwner();
  const show = await one(`insert into horsegpt.events (name, slug, starts_on) values ('Made-up show', $1, current_date + 30) returning id`, [rid("show-")]);
  return { kind: "event_ticket", ticket_id: randomUUID(), event_id: show.id, qty: "1" };
}
const ONE_TIME = {
  "a show ticket": ticket,
  "a barn bill": () => ({ kind: "barn_invoice", invoice_id: randomUUID() }),
  "a gift to a fundraiser": () => ({ donation_id: randomUUID() }),
};
for (const [what, metadata] of Object.entries(ONE_TIME)) {
  await check(`${what} paid by card is still told once, and so is its refund`, async () => {
    const session = { id: rid("cs_test_"), mode: "payment", payment_status: "paid", amount_total: 1500, currency: "usd", payment_intent: rid("pi_"), metadata: await metadata() };
    await settle();
    await notice(evt("checkout.session.completed", session));
    await notice(evt("checkout.session.async_payment_succeeded", session));
    assert.deepEqual(await sent(), [`sale_paid sale:${session.id} ?`]);
    stripeHas(`/payment_intents/${session.payment_intent}`, { id: session.payment_intent, metadata: {} });
    stripeHas("/invoice_payments", { data: [] });
    const refund = await giveBack(rid("ch_"), session.payment_intent, 1500);
    assert.deepEqual(await sent(), [`refund refund:${refund} 1500`]);
  });
}

await check("a connected seller's payments, which only the second door hears about, are each told once", async () => {
  await settle();
  await joinSeller();
  const session = { id: rid("cs_test_"), mode: "payment", payment_status: "paid", metadata: {} };
  await sellerNotice(evt("checkout.session.completed", session));
  await sellerNotice(evt("checkout.session.completed", { id: rid("cs_test_"), mode: "subscription", payment_status: "paid", metadata: {} }));
  const inv = { id: rid("in_"), amount_paid: 700 }, dispute = rid("dp_");
  await sellerNotice(evt("invoice.paid", inv));
  const refund = evt("charge.refunded", { id: rid("ch_") });
  await sellerNotice(refund);
  await sellerNotice(refund);
  await sellerNotice(evt("charge.dispute.created", { id: dispute }));
  assert.deepEqual(await sent(), [`sale_paid sale:${session.id} ?`, `subscription_renewed sale:${inv.id} ?`, `refund refund:${refund.id} ?`, `chargeback chargeback:${dispute} ?`]);
});

await check("a marketplace sale's two messages carry the same payment key", async () => {
  await settle();
  const order = randomUUID();
  await db.query(`insert into horsegpt.tradingpost_orders (id, seller_id, buyer_id, amount_cents, status, idempotency_key, released_at)
                  values ($1, $2, $3, 2500, 'paid', $4, now())`, [order, randomUUID(), randomUUID(), `once-${order}`]);
  await db.query(`select horsegpt.lane4_settle_marketplace_sale($1)`, [order]);
  assert.deepEqual(await sent(), [`marketplace_order_settled sale:${order} 2500`, `sale_paid sale:${order} 2500`]);
});

await check("a commission system that is away or busy gets the message later; one that refuses is not asked again", async () => {
  await settle();
  await joinSeller();
  const pay = async () => {
    const id = rid("cs_test_");
    await sellerNotice(evt("checkout.session.completed", { id, mode: "payment", payment_status: "paid", metadata: {} }));
    return [`sale_paid sale:${id} ?`];
  };
  const first = await pay();
  assert.deepEqual(await sent("down"), []);
  assert.deepEqual(await sent(), [], "it waits before the next try");
  await waitOver();
  assert.deepEqual(await sent(503), first);
  await waitOver();
  assert.deepEqual(await sent(), first);
  assert.deepEqual(await sent(), []);
  const second = await pay();
  assert.deepEqual(await sent(400), second);
  await waitOver();
  assert.deepEqual(await sent(), []);
});
await finish();

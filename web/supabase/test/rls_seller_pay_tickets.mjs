// A card ticket pays the producer's own Stripe account. Made-up people and made-up Stripe answers.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_pay_tickets.mjs
import assert from "node:assert/strict";
import { check, finish } from "./harness/rls-harness.mjs";
import { flag, member, one, q } from "./harness/market-helpers.mjs";
import { cardPages, money, paidPage, pay } from "./harness/card-pages.mjs";
import { changed, CLEARED, clearedSeller, on, says } from "./harness/seller-helpers.mjs";
import { sells } from "./harness/seller-sells.mjs";
import { stripeHas, StripeError } from "./harness/stripe-doors.mjs";
import { pressBuy } from "./harness/ticket-doors.mjs";

const NO_CARDS = "The producer can't take cards right now. Buy at the gate, or ask them.", TRY_AGAIN = "Card checkout didn't start. Try again in a minute.";
const charges = (ticket) => q("select * from horsegpt.seller_charges where item_id = $1 order by created_at, state desc", [ticket]);
const orders = (ticket) => q("select * from horsegpt.event_ticket_orders where ticket_id = $1", [ticket]);
/** A cleared producer with a card ticket, and somebody who wants one. */
async function stand(answers) {
  await on(answers);
  const seller = await clearedSeller(), { ticket } = await sells(seller.uid);
  return { ...seller, ticket, buyer: await member(), pages: cardPages() };
}

await check("the producer's own account is paid the whole ticket, and it is counted once however often Stripe says so", async () => {
  const { uid, id, ticket, buyer, pages } = await stand();
  assert.match(await pressBuy(buyer, ticket, 2), /checkout\.stripe\.test/);
  assert.deepEqual(money(pages[0]), { to: id, seller: id, fee: undefined });
  assert.equal(await pay(pages[0]), "ticket_recorded");
  const [c, ...more] = await charges(ticket);
  assert.deepEqual([more.length, c.state, c.seller_id, c.stripe_account, c.amount_cents, c.payment_intent, c.session_id], [0, "paid", uid, id, 3000, pages[0].intent, pages[0].id]);
  assert.equal((await orders(ticket)).length, 1);
});

await check("the seller pays the card costs: they come out of the sale, and later answers leave this one alone", async () => {
  const { ticket, buyer, pages } = await stand({ costs: "seller" });
  await pressBuy(buyer, ticket);
  assert.equal(money(pages[0]).fee, 74, "2.9% of $15.00 rounded up, and 30 cents");
  await q("update horsegpt.system_settings set value = '\"horsegpt\"' where key = 'seller_costs_paid_by'");
  await pay(pages[0]);
  assert.equal((await charges(ticket))[0].costs_paid_by, "seller");
});

await check("a repeated tap goes on with the same page; another number of tickets closes it and opens a new one", async () => {
  const { ticket, buyer, pages } = await stand();
  const first = await pressBuy(buyer, ticket);
  assert.equal(await pressBuy(buyer, ticket), first);
  assert.equal(pages.length, 1);
  assert.notEqual(await pressBuy(buyer, ticket, 3), first);
  assert.deepEqual(pages.map((p) => p.status), ["expired", "open"]);
  assert.equal(await pay(pages[0]), "closed");
  assert.equal(await pay(pages[1]), "ticket_recorded");
  assert.deepEqual((await orders(ticket)).map((o) => o.qty), [3]);
});

await check("a page whose saving was lost is found again by the next tap, not opened twice", async () => {
  const { ticket, buyer, pages } = await stand();
  await pressBuy(buyer, ticket);
  await q("update horsegpt.seller_charges set session_id = null where item_id = $1", [ticket]);
  assert.equal(await pressBuy(buyer, ticket), pages[0].url);
  assert.equal(pages.length, 1);
});

await check("a page that was paid sends the buyer on to their ticket; one that ran out is replaced", async () => {
  const { ticket, buyer, pages } = await stand();
  await pressBuy(buyer, ticket);
  pages[0].status = "expired";
  assert.equal(await pressBuy(buyer, ticket), pages[1].url);
  paidPage(pages[1]);
  assert.match(await pressBuy(buyer, ticket), new RegExp(`/event/.+paid=${pages[1].id}$`));
  assert.equal(pages.length, 2);
});

await check("the event gets a new owner: the page that paid the old one is closed, and the new owner is paid", async () => {
  const { ticket, buyer, pages, id } = await stand();
  await pressBuy(buyer, ticket);
  const next = await clearedSeller();
  await q("set local session_replication_role = replica"); // only staff can hand an event over
  await q("update horsegpt.events set owner_id = $2 where id = (select event_id from horsegpt.event_ticket_types where id = $1)", [ticket, next.uid]);
  await q("set local session_replication_role = origin");
  await pressBuy(buyer, ticket);
  assert.deepEqual(pages.map((p) => [p.status, money(p).to]), [["expired", id], ["open", next.id]]);
});

await check("a producer who stops being cleared: open pages are closed before anybody pays, and no new one opens", async () => {
  const { ticket, buyer, pages, id } = await stand();
  await pressBuy(buyer, ticket);
  says(id, { ...CLEARED, charges_enabled: false });
  assert.equal((await changed(id)).status, 200);
  assert.equal(await pay(pages[0]), "closed");
  assert.equal((await charges(ticket))[0].state, "closed");
  assert.equal(await pressBuy(buyer, ticket), NO_CARDS);
  assert.equal(pages.length, 1);
});

await check("cleared when the buyer pressed, not when Stripe opened the page: the page is closed and nobody is sent to it", async () => {
  const { ticket, buyer, pages, uid } = await stand();
  stripeHas("/checkout/sessions", async (params) => {
    await q("update horsegpt.pay_accounts set stripe_state = 'needs' where owner_id = $1", [uid]);
    const page = { id: "cs_test_late0001", url: "https://checkout.stripe.test/late", status: "open", params };
    stripeHas(`/checkout/sessions/${page.id}/expire`, () => { page.status = "expired"; return page; });
    pages.push(page);
    return page;
  });
  assert.equal(await pressBuy(buyer, ticket), NO_CARDS);
  assert.deepEqual(pages.map((p) => p.status), ["expired"]);
  assert.equal((await charges(ticket))[0].state, "closed");
});

await check("paid just as the producer stopped being cleared: kept as paid, and staff are told once", async () => {
  const { ticket, buyer, pages, id } = await stand();
  await pressBuy(buyer, ticket);
  paidPage(pages[0]);
  says(id, { ...CLEARED, charges_enabled: false });
  assert.equal((await changed(id)).status, 200, "a page that was paid already can't be closed, and that is no fault");
  pages[0].status = "open";
  assert.equal(await pay(pages[0]), "ticket_recorded");
  assert.equal((await charges(ticket))[0].state, "paid");
  assert.equal((await q("select 1 from horsegpt.admin_alerts where message like 'A seller was paid by card as they stopped%'")).length, 1);
});

await check("a payment that names another page, or another amount, isn't counted for the seller, and staff are told", async () => {
  const { ticket, buyer, pages } = await stand();
  await pressBuy(buyer, ticket);
  const [c] = await charges(ticket);
  const paid = async (session, cents) => (await one("select horsegpt.svc_seller_charge_paid($1, $2, $3, 'usd', 'pi_x', null) r", [c.id, session, cents])).r;
  assert.equal(await paid("cs_test_somebodyelse", 1500), "refused_session");
  assert.equal(await paid(pages[0].id, 1), "refused_amount");
  assert.equal((await charges(ticket))[0].state, "open");
  assert.equal((await q("select 1 from horsegpt.admin_alerts where message like 'A card payment to a seller doesn''t match%'")).length, 1);
});

await check("Stripe doesn't answer: the buyer can try again, and the next tap opens one page", async () => {
  const { ticket, buyer } = await stand();
  stripeHas("/checkout/sessions", new StripeError("down", 500));
  assert.equal(await pressBuy(buyer, ticket), TRY_AGAIN);
  const pages = cardPages();
  assert.equal(await pressBuy(buyer, ticket), pages[0].url);
  assert.equal((await charges(ticket)).length, 1);
});

await check("switched off: no seller is named and nothing is kept", async () => {
  const { ticket, buyer, pages } = await stand();
  await flag("seller_signup", false);
  const real = globalThis.fetch, sent = [];
  globalThis.fetch = async (url, init) => { sent.push([String(url), init.body]); return Response.json({ url: "https://checkout.stripe.test/old" }); };
  try { assert.equal(await pressBuy(buyer, ticket), "https://checkout.stripe.test/old"); } finally { globalThis.fetch = real; }
  assert.equal(sent[0][0], "https://api.stripe.com/v1/checkout/sessions");
  assert.doesNotMatch(sent[0][1], /transfer_data|on_behalf_of|seller_charge|expires_at/);
  assert.deepEqual([pages.length, (await charges(ticket)).length], [0, 0]);
});
await finish();

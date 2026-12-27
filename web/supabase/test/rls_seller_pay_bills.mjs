// A barn or vet bill paid by card pays the barn's or practice's own Stripe account. Made-up people and made-up Stripe answers.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_pay_bills.mjs
import assert from "node:assert/strict";
import { check, finish } from "./harness/rls-harness.mjs";
import { pressPay, sentBill } from "./harness/bill-doors.mjs";
import { flag, member, one, q } from "./harness/market-helpers.mjs";
import { cardPages, money, paidPage, pay } from "./harness/card-pages.mjs";
import { changed, CLEARED, clearedSeller, on, says } from "./harness/seller-helpers.mjs";
import { stripeHas, StripeError } from "./harness/stripe-doors.mjs";

const problem = (to) => new URL(to).searchParams.get("problem");
const charges = (bill) => q("select * from horsegpt.seller_charges where item_id = $1 order by created_at, state desc", [bill]);
const status = async (bill) => (await one("select status from horsegpt.client_invoices where id = $1", [bill])).status;
/** A cleared barn owner who sent a $450.00 bill to somebody. */
async function stand(answers, kind) {
  await on(answers);
  const seller = await clearedSeller(), client = await member(), bill = await sentBill(seller.uid, client, kind);
  return { ...seller, client, bill: bill.id, page: bill.page, pages: cardPages(), press: (who = client) => pressPay(who, bill.id) };
}

for (const [who, kind] of [["barn", "farm"], ["vet", "business"]]) {
  await check(`a ${who} bill: the page owner's own account is paid the whole bill, counted once however often Stripe says so`, async () => {
    const s = await stand({}, kind);
    assert.equal(await s.press(), s.pages[0].url);
    assert.deepEqual(money(s.pages[0]), { to: s.id, seller: s.id, fee: undefined });
    assert.equal(await pay(s.pages[0]), "paid");
    const [c, ...more] = await charges(s.bill);
    assert.deepEqual([more.length, c.state, c.seller_id, c.buyer_id, c.amount_cents, c.cut_cents, c.card_cost_cents, c.payment_intent], [0, "paid", s.uid, s.client, 45000, 0, 0, s.pages[0].intent]);
    assert.equal(await status(s.bill), "paid");
    assert.equal(problem(await s.press()), "not_open");
  });
}

await check("the barn pays the card costs: only those come out of the bill", async () => {
  const s = await stand({ costs: "seller" });
  await s.press();
  assert.equal(money(s.pages[0]).fee, 1305 + 30, "2.9% of $450.00, and 30 cents");
});

await check("a repeated tap goes on with the same page; paid and no notice yet, it goes back to the bills", async () => {
  const s = await stand();
  assert.equal(await s.press(), await s.press());
  paidPage(s.pages[0]);
  assert.match(await s.press(), new RegExp(`/money/bills\\?paid=${s.bill}$`));
  assert.equal(s.pages.length, 1);
});

await check("the wrong barn is never paid: a changed bill or a page with a new owner closes the old card page first", async () => {
  const s = await stand();
  await s.press();
  await q("insert into horsegpt.invoice_lines (invoice_id, description, unit_cents) values ($1, 'Hay', 1000)", [s.bill]);
  await s.press();
  const next = await clearedSeller();
  await q("set local session_replication_role = replica"); // only staff can hand a page over
  await q("update horsegpt.profiles set owner_id = $2 where id = $1", [s.page, next.uid]);
  await q("set local session_replication_role = origin");
  await s.press();
  assert.deepEqual(s.pages.map((p) => [p.status, money(p).to, p.params.line_items.length]), [["expired", s.id, 2], ["expired", s.id, 3], ["open", next.id, 3]]);
  assert.equal(await pay(s.pages[1]), "closed");
  assert.equal(await pay(s.pages[2]), "paid");
  assert.deepEqual((await charges(s.bill)).filter((c) => c.state === "paid").map((c) => c.seller_id), [next.uid]);
});

await check("a barn that stops being cleared before the client pays: the page is closed, and no new one opens", async () => {
  const s = await stand();
  await s.press();
  says(s.id, { ...CLEARED, capabilities: { card_payments: "active", transfers: "inactive" } });
  assert.equal((await changed(s.id)).status, 200);
  assert.equal(await pay(s.pages[0]), "closed");
  assert.equal(problem(await s.press()), "no_cards");
  assert.deepEqual([await status(s.bill), s.pages.length], ["sent", 1]);
});

await check("the bill was cancelled while its page was open: it stays cancelled, and the payment to the barn is still on the books", async () => {
  const s = await stand();
  await s.press();
  await q("update horsegpt.client_invoices set status = 'void' where id = $1", [s.bill]);
  assert.equal(await pay(s.pages[0]), "refused_not_open");
  const [c] = await charges(s.bill);
  assert.deepEqual([await status(s.bill), c.state, c.payment_intent], ["void", "paid", s.pages[0].intent]);
});

await check("somebody else's bill opens no page, and when Stripe doesn't answer nothing is charged", async () => {
  const s = await stand();
  assert.equal(problem(await s.press(await member())), "gone");
  stripeHas("/checkout/sessions", new StripeError("down", 500));
  assert.equal(problem(await s.press()), "failed");
  assert.deepEqual([s.pages.length, await status(s.bill)], [0, "sent"]);
});

await check("switched off, nothing names the barn, and the bill is paid the way it always was", async () => {
  const s = await stand();
  await flag("seller_signup", false);
  await s.press();
  const { params } = s.pages[0];
  assert.deepEqual([money(s.pages[0]).to, params.expires_at, params.metadata.seller_charge], [undefined, undefined, undefined]);
  assert.equal(await pay(s.pages[0]), "paid");
  assert.deepEqual([await status(s.bill), (await charges(s.bill)).length], ["paid", 0]);
});
await finish();

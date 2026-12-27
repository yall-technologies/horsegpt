// A gift to a fundraiser pays the page owner's own Stripe account. Made-up people and made-up Stripe answers.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_pay_gifts.mjs
import assert from "node:assert/strict";
import { check, finish } from "./harness/rls-harness.mjs";
import { openThanks, pressGive } from "./harness/gift-doors.mjs";
import { flag, member, q } from "./harness/market-helpers.mjs";
import { cardPages, money, paidPage } from "./harness/card-pages.mjs";
import { changed, CLEARED, clearedSeller, on, says } from "./harness/seller-helpers.mjs";
import { sells } from "./harness/seller-sells.mjs";
import { stripeHas, StripeError } from "./harness/stripe-doors.mjs";

const NO_GIFTS = "Card gifts are paused for this fundraiser. Nothing was charged.", TRY_AGAIN = "Checkout didn't open. Nothing was charged. Try again in a minute.";
const charges = (item) => q("select * from horsegpt.seller_charges where item_id = $1 order by created_at, state desc", [item]);
const gifts = (who) => q("select * from horsegpt.fundraiser_donations where donor_id = $1 order by status, amount_cents", [who]);
const thanksFor = (page) => page.params.success_url.replace("{CHECKOUT_SESSION_ID}", page.id);
/** The giver pays, and Stripe sends them back to the thank-you page. */
function gave(page) {
  if (page.status !== "open") return "closed";
  const paid = paidPage(page);
  stripeHas(`/checkout/sessions/${page.id}`, () => ({ ...paid, status: "complete", url: null }));
  return thanksFor(page);
}
/** A cleared page owner with a fundraiser, and somebody who wants to give. */
async function stand(answers) {
  await on(answers);
  const seller = await clearedSeller(), { gift } = await sells(seller.uid), giver = await member();
  return { ...seller, fund: gift, giver, pages: cardPages(), give: (amount, more, who = giver) => pressGive(who, gift, amount, more) };
}

await check("the page owner's own account is paid the whole gift, counted once however often the thank-you page is opened", async () => {
  const s = await stand();
  assert.equal(await s.give(), s.pages[0].url);
  assert.deepEqual([money(s.pages[0]), s.pages[0].params.submit_type], [{ to: s.id, seller: s.id, fee: undefined }, "donate"]);
  const back = gave(s.pages[0]);
  for (let i = 0; i < 3; i += 1) assert.equal(await openThanks(s.giver, back), true);
  const [c, ...more] = await charges(s.fund), [g, ...others] = await gifts(s.giver);
  assert.deepEqual([more.length, others.length, c.state, c.seller_id, c.sale_id, c.amount_cents, c.cut_cents, c.payment_intent], [0, 0, "paid", s.uid, g.id, 2500, 0, s.pages[0].intent]);
  assert.deepEqual([g.status, g.stripe_session], ["paid", s.pages[0].id]);
  assert.equal((await q("select id from horsegpt.notifications where user_id = $1 and kind = 'donation'", [s.uid])).length, 1);
});

await check("the page owner pays the card costs: only those come out of the gift", async () => {
  const s = await stand({ costs: "seller" });
  await s.give("100");
  assert.equal(money(s.pages[0]).fee, 290 + 30);
});

await check("two taps: one page and one gift counted; another amount or message closes it and opens a new one", async () => {
  const s = await stand();
  assert.equal(await s.give(), await s.give());
  assert.equal(s.pages.length, 1);
  await s.give("25", { message: "For hay" });
  await s.give("50", { message: "For hay" });
  assert.deepEqual(s.pages.map((p) => [p.status, p.params.line_items[0].price_data.unit_amount]), [["expired", 2500], ["expired", 2500], ["open", 5000]]);
  assert.equal(gave(s.pages[0]), "closed");
  assert.equal(await openThanks(s.giver, gave(s.pages[2])), true);
  assert.deepEqual((await gifts(s.giver)).filter((g) => g.status === "paid").map((g) => [g.amount_cents, g.message]), [[5000, "For hay"]]);
});

await check("paid, but the giver never came back: another tap goes to the thank-you page, not to a second card page", async () => {
  const s = await stand();
  await s.give();
  const back = gave(s.pages[0]);
  assert.equal(await s.give(), back);
  assert.equal(await openThanks(s.giver, back), true);
  assert.deepEqual([s.pages.length, (await gifts(s.giver)).filter((g) => g.status === "paid").length], [1, 1]);
});

await check("the wrong page owner is never paid: when the page changes hands, the old card page is closed first", async () => {
  const s = await stand();
  await s.give();
  const next = await clearedSeller();
  await q("set local session_replication_role = replica"); // only staff can hand a page over
  await q("update horsegpt.profiles set owner_id = $2 where id = (select profile_id from horsegpt.fundraisers where id = $1)", [s.fund, next.uid]);
  await q("set local session_replication_role = origin");
  await s.give();
  assert.deepEqual(s.pages.map((p) => [p.status, money(p).to]), [["expired", s.id], ["open", next.id]]);
});

await check("a page owner who stops being cleared before the giver pays: the page is closed, and no new one opens", async () => {
  const s = await stand();
  await s.give();
  says(s.id, { ...CLEARED, capabilities: { card_payments: "active", transfers: "inactive" } });
  assert.equal((await changed(s.id)).status, 200);
  assert.equal(gave(s.pages[0]), "closed");
  assert.equal(await s.give(), NO_GIFTS);
  assert.deepEqual([s.pages.length, (await gifts(s.giver)).map((g) => g.status)], [1, ["pending"]]);
});

await check("the books don't answer on the thank-you page: it isn't thanked yet, and opening it again counts both", async () => {
  const s = await stand();
  await s.give();
  const back = gave(s.pages[0]), doors = globalThis.stripeDoors.db, real = doors.rpc;
  doors.rpc = (name, args) => (name === "svc_seller_charge_paid" ? { data: null, error: { message: "down" } } : real(name, args));
  try { assert.equal(await openThanks(s.giver, back), false); } finally { doors.rpc = real; }
  assert.deepEqual([(await gifts(s.giver))[0].status, (await charges(s.fund))[0].state], ["pending", "open"]);
  assert.equal(await openThanks(s.giver, back), true);
  assert.deepEqual([(await gifts(s.giver))[0].status, (await charges(s.fund))[0].state], ["paid", "paid"]);
});

await check("an unpaid page, or somebody else's address, counts nothing; Stripe not answering charges nothing", async () => {
  const s = await stand();
  await s.give();
  assert.equal(await openThanks(s.giver, thanksFor(s.pages[0])), false);
  assert.equal(await openThanks(await member(), gave(s.pages[0])), false);
  assert.equal((await gifts(s.giver))[0].status, "pending");
  stripeHas("/checkout/sessions", new StripeError("down", 500));
  assert.equal(await s.give("50"), TRY_AGAIN);
});

await check("switched off, nothing names the page owner, and the gift goes the way it always did", async () => {
  const s = await stand();
  await flag("seller_signup", false);
  await s.give();
  const { params } = s.pages[0];
  assert.deepEqual([money(s.pages[0]).to, params.expires_at, params.metadata.seller_charge], [undefined, undefined, undefined]);
  assert.equal(await openThanks(s.giver, gave(s.pages[0])), true);
  assert.deepEqual([(await gifts(s.giver))[0].status, (await charges(s.fund)).length], ["paid", 0]);
});
await finish();

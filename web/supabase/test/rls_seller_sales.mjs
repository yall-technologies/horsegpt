// Event tickets, paid Learn and gifts to fundraisers ask the same question the other card sales do: has Stripe cleared the seller? Only while seller
// sign-up is on. Made-up people and made-up Stripe answers. Usage: DATABASE_URL=postgres://... node supabase/test/rls_seller_sales.mjs
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { check, finish } from "./harness/rls-harness.mjs";
import { call, flag, member, nope, one, q, run } from "./harness/market-helpers.mjs";
import { pressGive } from "./harness/gift-doors.mjs";
import { pressLearn } from "./harness/learn-doors.mjs";
import { changed, CLEARED, clearedSeller, on, says } from "./harness/seller-helpers.mjs";
import { stripeHas } from "./harness/stripe-doors.mjs";

const NO_GIFTS = "Card gifts are paused for this fundraiser. Nothing was charged.";
const CHECKOUT = "https://checkout.stripe.test/pay";
/** Everything one member sells: a card ticket at their event, a paid course, a paid video, a monthly membership and a fundraiser of their page. */
async function sells(owner) {
  await q("insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Productions', 'approved')", [owner]);
  const [{ id: event }] = await call(owner, "insert into horsegpt.events (name, slug, starts_on, status) values ('Sample Show', $1, current_date + 3, 'published') returning id", [`sample-${randomUUID()}`]);
  const ticket = (await one("insert into horsegpt.event_ticket_types (event_id, name, price_cents, sale) values ($1, 'Day pass', 1500, 'stripe') returning id", [event])).id;
  const course = (await one("insert into horsegpt.learn_courses (title, slug, author_id, status) values ('Sample course', $1, $2, 'published') returning id", [`sample-${randomUUID()}`, owner])).id;
  const video = (await one("insert into horsegpt.learn_videos (title, provider, video_key, author_id, status) values ('Sample video', 'youtube', 'abcdefghijk', $1, 'published') returning id", [owner])).id;
  await q("insert into horsegpt.learn_prices (item_kind, item_id, creator_id, access, price_cents) values ('course', $1, $3, 'paid', 1500), ('video', $2, $3, 'paid', 500)", [course, video, owner]);
  await q("insert into horsegpt.learn_creator_plans (creator_id, monthly_cents) values ($1, 900)", [owner]);
  const page = (await one("insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Barn', $2) returning id", [owner, `sample-${randomUUID()}`])).id;
  const gift = (await one("insert into horsegpt.fundraisers (profile_id, created_by, title, story, goal_cents) values ($1, $2, 'Sample hay fund', 'Hay for the winter.', 100000) returning id", [page, owner])).id;
  return { ticket, course, video, creator: owner, gift };
}
const asks = async (buyer, things) => Promise.all(Object.entries(things).map(([kind, id]) => run(buyer, "sale_takes_cards", kind, id)));
/** Presses every Learn button and gives to the fundraiser. Answers where each one went, and how many checkouts Stripe was asked for. */
async function pressAll(buyer, { course, video, creator, gift }) {
  let asked = 0;
  stripeHas("/checkout/sessions", () => { asked += 1; return { id: `cs_test_${randomUUID().slice(0, 8)}`, url: CHECKOUT }; });
  const went = [];
  for (const [door, form] of [["buy", { kind: "course", id: course }], ["buy", { kind: "video", id: video }], ["join", { creator }]]) went.push(await pressLearn(buyer, door, { ...form, back: "/learn/videos" }));
  const gave = await pressGive(buyer, gift);
  return { went: [...went.map((w) => (w === CHECKOUT ? "checkout" : new URL(w).searchParams.get("problem"))), gave === CHECKOUT ? "checkout" : gave], asked };
}

await check("switched off: tickets, Learn and gifts are paid the way they always were", async () => {
  await flag("seller_signup", false);
  const things = await sells(await member()), buyer = await member();
  assert.deepEqual(await asks(buyer, things), [true, true, true, true, true]);
  assert.deepEqual(await pressAll(buyer, things), { went: ["checkout", "checkout", "checkout", "checkout"], asked: 4 });
});

await check("switched on: a seller Stripe hasn't cleared takes no cards, Stripe isn't asked and nothing is saved", async () => {
  await on();
  const things = await sells(await member()), buyer = await member();
  assert.deepEqual(await asks(buyer, things), [false, false, false, false, false]);
  assert.deepEqual(await pressAll(buyer, things), { went: ["nocards", "nocards", "nocards", NO_GIFTS], asked: 0 });
  assert.equal((await q("select id from horsegpt.learn_purchases where buyer_id = $1 union all select id from horsegpt.learn_memberships where member_id = $1 union all select id from horsegpt.fundraiser_donations where donor_id = $1", [buyer])).length, 0);
});

await check("switched on: a cleared seller does, until Stripe stops them", async () => {
  await on();
  const { uid, id } = await clearedSeller(), things = await sells(uid), buyer = await member();
  assert.deepEqual(await asks(buyer, things), [true, true, true, true, true]);
  assert.deepEqual(await pressAll(buyer, things), { went: ["checkout", "checkout", "checkout", "checkout"], asked: 4 });
  says(id, { ...CLEARED, charges_enabled: false });
  await changed(id);
  assert.deepEqual(await asks(buyer, things), [false, false, false, false, false]);
  assert.equal((await pressAll(await member(), things)).asked, 0);
});

await check("switched on: something that isn't there, or a kind nobody sells, takes no cards; signed out can't ask", async () => {
  await on();
  const buyer = await member();
  for (const kind of ["ticket", "course", "video", "creator", "gift", "other"]) assert.equal(await run(buyer, "sale_takes_cards", kind, randomUUID()), false);
  assert.equal(await run(buyer, "sale_takes_cards", null, null), false);
  await nope("anon", /permission denied/, "sale_takes_cards", "ticket", randomUUID());
});
await finish();

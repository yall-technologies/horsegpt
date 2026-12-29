// Who may agree to a price on an ad that belongs to a page (20261226210200): an adult who runs the page may; a helper under 18 can say no, and nothing more.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_page_helpers.mjs
import { check, finish } from "./harness/rls-harness.mjs";
import { ad, answer, assert, call, family, member, no, nope, offer, one, parentYes, q, row, run, save } from "./harness/market-helpers.mjs";

const ADULT = /HG_ADULT_ANSWERS/;
const orders = async (listing) => (await q("select 1 from horsegpt.tradingpost_orders where listing_uuid = $1", [listing])).length;
let n = 0;
/** A page run by a grown-up, with one more admin on it, and an ad of the page. */
async function page(helper, owner = null) {
  const boss = owner ?? await member();
  const id = (await one("insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Farm', $2) returning id", [boss, `sample-help-${Date.now()}-${n++}`])).id;
  await q("insert into horsegpt.org_members (profile_id, user_id, role, status) values ($1, $2, 'admin', 'active')", [id, helper]);
  return { boss, listing: await ad(boss, { profile_id: id }), buyer: await member() };
}
const inquiry = async (listing, buyer, kind = "offer") => (await one("insert into horsegpt.listing_inquiries (listing_id, buyer_id, kind, body, offer_cents) values ($1, $2, $3, 'Sample words', $4) returning id", [listing, buyer, kind, kind === "offer" ? 1000 : null])).id;
const move = "update horsegpt.listing_inquiries set status = $2 where id = $1";

await check("a helper under 18 can't accept or counter, with or without a linked parent; no deal opens and the offer stays open", async () => {
  const { teen } = await family();
  const p = await page(teen), o = await offer(p.buyer, p.listing);
  await nope(teen, ADULT, "market_offer_answer", o, "accept", null, null);
  await nope(teen, ADULT, "market_offer_answer", o, "counter", 450000, null);
  assert((await row("market_offers", o)).status === "open" && (await orders(p.listing)) === 0 && (await row("listings", p.listing)).status === "active", "something moved");
  await answer(p.boss, o, "accept");
  assert((await orders(p.listing)) === 1, "the grown-up's own yes still opens the deal");
});
await check("a helper under 18 can still say no", async () => {
  const { teen } = await family();
  const p = await page(teen), o = await offer(p.buyer, p.listing);
  await answer(teen, o, "decline");
  assert((await row("market_offers", o)).status === "declined", "not declined");
});
await check("a helper under 18 can't send a special price; the grown-up can", async () => {
  const { teen } = await family();
  const p = await page(teen);
  await save(p.buyer, p.listing);
  await nope(teen, ADULT, "market_special_send", p.listing, 300000);
  assert((await run(p.boss, "market_special_send", p.listing, 300000)) === 1, "not sent");
});
await check("a grown-up helper accepts as before", async () => {
  const helper = await member();
  const p = await page(helper);
  await answer(helper, await offer(p.buyer, p.listing), "accept");
  assert((await orders(p.listing)) === 1, "no deal");
});
await check("a helper under 18 on another teen's ad can't accept either, and that teen's own accept still waits for their parent", async () => {
  const { teen: helper } = await family(), { teen: seller, parent } = await family();
  const p = await page(helper, seller);
  await parentYes(parent, p.listing);
  const o = await offer(p.buyer, p.listing);
  await nope(helper, ADULT, "market_offer_answer", o, "accept", null, null);
  await answer(seller, o, "accept");
  assert((await row("market_offers", o)).status === "waiting_seller_parent" && (await orders(p.listing)) === 0, "didn't wait");
});
await check("the older message route: a helper under 18 can't mark an offer accepted; other answers and the grown-up's yes still work", async () => {
  const { teen } = await family();
  const p = await page(teen), i = await inquiry(p.listing, p.buyer);
  await no(teen, ADULT, move, [i, "accepted"]);
  await no(p.buyer, /HG_INQUIRY_LOCKED/, move, [i, "accepted"]);
  assert((await call(teen, `${move} returning status`, [i, "answered"]))[0]?.status === "answered", "answering still works");
  assert((await call(p.boss, `${move} returning status`, [i, "accepted"]))[0]?.status === "accepted", "the grown-up accepts");
  const visit = await inquiry(p.listing, p.buyer, "visit");
  assert((await call(teen, `${move} returning status`, [visit, "accepted"]))[0]?.status === "accepted", "a visit has no price");
});
await check("the older message route on a teen's own ad: an offer from a grown-up or from another teen can't be marked accepted", async () => {
  const { teen, parent } = await family(), { teen: friend } = await family();
  const own = await ad(teen);
  await parentYes(parent, own);
  const [a, b] = [await inquiry(own, await member()), await inquiry(own, friend)];
  assert((await call(teen, `${move} returning id`, [a, "accepted"])).length === 0, "a grown-up's message goes to the parent, so the teen can't reach it");
  await no(teen, ADULT, move, [b, "accepted"]);
  for (const i of [a, b]) assert((await row("listing_inquiries", i)).status === "open", "moved");
});
await finish();

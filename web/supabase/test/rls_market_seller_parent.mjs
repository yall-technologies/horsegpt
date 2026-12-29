// A seller under 18 can't accept an offer until a linked parent says yes (20261226210100 to 210400).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_seller_parent.mjs
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { linkParent } from "./harness/profiles_social-helpers.mjs";
import { ad, answer, assert, block, call, family, flag, member, nope, offer, one, parentYes, q, row, run, save, seenBy, tick } from "./harness/market-helpers.mjs";

const WAIT = "waiting_seller_parent";
const orders = async (listing) => (await q("select * from horsegpt.tradingpost_orders where listing_uuid = $1", [listing])).length;
const status = async (o) => (await row("market_offers", o)).status;
const title = async (uid, like) => (await q("select 1 from horsegpt.notifications where user_id = $1 and title ilike $2", [uid, `%${like}%`])).length;
const waiting = (parent) => call(parent, "select * from horsegpt.market_parent_waiting()");
const unlink = (teen) => q("update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'removed' where minor_link = (select link_id from horsegpt_lockbox.links where user_id = $1)", [teen]);
const birthday = async (teen) => {
  await asOwner();
  await db.query("set local session_replication_role = replica");
  await db.query("update horsegpt.accounts set adult_on = current_date where user_id = $1", [teen]);
  await db.query("set local session_replication_role = origin");
};
/** A 15 year old whose parent said yes to the ad, and a buyer. */
async function sale(set = {}) {
  const { parent, teen } = await family();
  const listing = await ad(teen, set);
  await parentYes(parent, listing);
  return { parent, teen, listing, buyer: await member() };
}
const agreed = async (set) => { const s = await sale(set); const o = await offer(s.buyer, s.listing); const out = await answer(s.teen, o, "accept"); return { ...s, o, out }; };

await check("the teen accepts: no deal, the parent is asked, both sides are told who it waits for", async () => {
  const s = await agreed();
  assert(s.out === null && (await status(s.o)) === WAIT && (await orders(s.listing)) === 0 && (await row("listings", s.listing)).status === "active", "a deal opened");
  assert((await title(s.parent, "wants to accept an offer")) === 1, "parent not asked");
  assert((await title(s.buyer, "parent or guardian has to say yes")) === 1, "buyer not told");
  const [w, ...rest] = (await waiting(s.parent)).filter((x) => x.what === "accept");
  assert(w && !rest.length && w.id === s.o && Number(w.cents) === 400000 && w.who, "parent's list");
  for (const who of [s.teen, s.buyer]) {
    const [x] = await call(who, "select * from horsegpt.market_offers_list(null)");
    assert(x.status === WAIT && !x.my_turn && !x.order_id, "list");
  }
  await nope(s.teen, /HG_ANSWERED/, "market_offer_answer", s.o, "accept", null, null);
  await nope(s.buyer, /HG_ANSWERED/, "market_offer_answer", s.o, "accept", null, null);
  await nope(s.buyer, /HG_OPEN_OFFER/, "market_offer_make", s.listing, 300000, "", null);
});
await check("only a linked parent of the seller answers; a yes opens one deal", async () => {
  const s = await agreed();
  const other = await family();
  for (const who of [s.teen, s.buyer, other.parent, other.teen, "anon"]) await nope(who, /HG_NOT_PARENT|permission denied/, "market_offer_parent", s.o, true);
  await nope(s.parent, /HG_BAD_KIND/, "market_offer_parent", s.o, null);
  await run(s.parent, "market_offer_parent", s.o, true);
  const f = await row("market_offers", s.o);
  assert(f.status === "accepted" && f.seller_parent === "yes" && (await orders(s.listing)) === 1 && (await row("listings", s.listing)).status === "pending", "no deal");
  assert((await title(s.teen, "Your parent said yes")) >= 1 && (await title(s.buyer, "You have a deal")) === 1, "not told");
  await nope(s.parent, /HG_ANSWERED/, "market_offer_parent", s.o, true);
  await nope(s.parent, /HG_ANSWERED/, "market_offer_parent", s.o, false);
});
await check("the parent says no: closed, both told, and the buyer can offer again", async () => {
  const s = await agreed();
  await run(s.parent, "market_offer_parent", s.o, false);
  const f = await row("market_offers", s.o);
  assert(f.status === "declined" && f.seller_parent === "no" && (await orders(s.listing)) === 0, "not closed");
  assert((await title(s.teen, "Your parent said no to this offer")) === 1 && (await title(s.buyer, "parent or guardian said no")) === 1, "not told");
  await nope(s.teen, /HG_ANSWERED/, "market_offer_answer", s.o, "accept", null, null);
  await offer(s.buyer, s.listing, 450000);
});
await check("the parent never answers: it runs out, both are told, and a late yes is refused", async () => {
  const s = await agreed();
  await q("update horsegpt.market_offers set expires_at = now() - interval '1 minute' where id = $1", [s.o]);
  await nope(s.parent, /HG_ANSWERED/, "market_offer_parent", s.o, true);
  assert(!(await waiting(s.parent)).some((x) => x.id === s.o), "still asked");
  await tick();
  assert((await status(s.o)) === "expired" && (await orders(s.listing)) === 0, "not closed");
  assert((await title(s.teen, "ran out before your parent")) === 1 && (await title(s.buyer, "ran out before the seller")) === 1, "not told");
});
await check("the buyer accepts the teen's counter price: it waits too", async () => {
  const s = await sale();
  const c = await answer(s.teen, await offer(s.buyer, s.listing), "counter", 450000);
  assert((await answer(s.buyer, c, "accept")) === null && (await status(c)) === WAIT && (await orders(s.listing)) === 0, "a deal opened");
  assert((await title(s.teen, "parent or guardian has to say yes")) === 1 && (await title(s.parent, "wants to accept an offer")) === 1, "not told");
  await run(s.parent, "market_offer_parent", c, true);
  assert((await one("select amount_cents c from horsegpt.tradingpost_orders where listing_uuid = $1", [s.listing])).c === 450000, "price");
});
await check("the teen's special price waits; the price the parent said yes to on the ad does not", async () => {
  const s = await sale();
  await save(s.buyer, s.listing);
  await run(s.teen, "market_special_send", s.listing, 100000);
  const sp = (await one("select id from horsegpt.market_saver_prices where listing_id = $1", [s.listing])).id;
  assert((await run(s.buyer, "market_buy", s.listing, sp)) === null && (await orders(s.listing)) === 0, "a deal opened");
  const f = await one("select * from horsegpt.market_offers where listing_id = $1", [s.listing]);
  assert(f.status === WAIT && f.amount_cents === 100000, "not waiting");
  await run(s.buyer, "market_offer_answer", f.id, "take_back", null, null);
  assert((await title(s.teen, "took the offer back")) === 1, "teen not told");
  assert(await run(s.buyer, "market_buy", s.listing, null), "asking price");
});
await check("the parent's yes is for the ad they saw: a price, word or photo the teen changes meanwhile has to be read again", async () => {
  const { parent, teen } = await family();
  const buyer = await member();
  const listing = await ad(teen);
  const change = async (set, v) => { await run(teen, "is_member"); await db.query(`update horsegpt.listings set ${set} = $2 where id = $1`, [listing, v]); };
  const live = async () => (await row("listings", listing)).parent_ok;
  // still waiting, page open, then the teen changes it: the old page's yes is refused, and so is a yes that names nothing
  for (const [set, v] of [["price_cents", 100], ["title", "Something else"], ["description", "New words"]]) {
    const old = await seenBy(parent, listing);
    await change(set, v);
    await nope(parent, /HG_AD_CHANGED/, "listing_parent_answer", listing, true, old);
    await nope(parent, /HG_AD_CHANGED/, "listing_parent_answer", listing, true, null);
    await nope(parent, /HG_AD_CHANGED/, "listing_parent_answer", listing, true);
    assert((await live()) === "waiting" && (await seenBy(parent, listing)) !== old, `${set}: went through`);
    await nope(buyer, /HG_NOT_FOUND/, "market_buy", listing, null);
  }
  await parentYes(parent, listing);
  assert((await live()) === "yes", "the new ad can't be approved");
  // after the yes: a new price closes the ad to buyers at once, for the teen and for whoever runs the page
  await change("price_cents", 90000);
  assert((await live()) === "waiting" && (await orders(listing)) === 0, "a new price stayed up");
  await nope(buyer, /HG_NOT_FOUND/, "market_buy", listing, null);
  await nope(buyer, /HG_NOT_FOUND/, "market_buy", listing, null, 90000);
  // going back to the old price is still a change, and a no never needs the mark
  await change("price_cents", 100);
  await nope(buyer, /HG_NOT_FOUND/, "market_buy", listing, null);
  await run(parent, "listing_parent_answer", listing, false);
  await change("price_cents", 70000);
  await parentYes(parent, listing);
  await run(buyer, "market_buy", listing, null, 70000);
  assert(Number((await one("select amount_cents c from horsegpt.tradingpost_orders where listing_uuid = $1", [listing])).c) === 70000, "price");
});
await check("an offer the parent is asked about can't move: a changed ad stops their yes until they read the ad again", async () => {
  const s = await agreed();
  await run(s.teen, "is_member");
  await db.query("update horsegpt.listings set description = 'New words' where id = $1", [s.listing]);
  await nope(s.parent, /HG_AD_DOWN/, "market_offer_parent", s.o, true);
  await parentYes(s.parent, s.listing);
  await run(s.parent, "market_offer_parent", s.o, true);
  assert((await one("select amount_cents c from horsegpt.tradingpost_orders where listing_uuid = $1", [s.listing])).c === 400000, "price");
});
await check("either side can step back while it waits, and nobody else can", async () => {
  for (const side of ["teen", "buyer"]) {
    const s = await agreed();
    await nope(await member(), /HG_NOT_FOUND/, "market_offer_answer", s.o, "take_back", null, null);
    await answer(s[side], s.o, "take_back");
    assert((await status(s.o)) === "taken_back", side);
    await nope(s.parent, /HG_ANSWERED/, "market_offer_parent", s.o, true);
  }
});
await check("no linked parent: the ad is closed at once, nothing can be agreed, and the minute job closes what waits", async () => {
  const s = await agreed();
  const late = await member();
  const second = await offer(late, s.listing);
  await unlink(s.teen);
  await nope(s.parent, /HG_NOT_PARENT/, "market_offer_parent", s.o, true);
  await nope(s.teen, /HG_NEEDS_PARENT/, "market_offer_answer", second, "accept", null, null);
  await nope(await member(), /HG_NOT_FOUND/, "market_buy", s.listing, null);
  assert((await call(late, "select * from horsegpt.market_find($1)", [{}])).every((x) => x.id !== s.listing), "still listed");
  await tick();
  assert((await status(s.o)) === "declined" && (await row("listings", s.listing)).parent_ok === "no_parent", "not closed");
  assert((await title(s.teen, "This offer is closed")) === 1 && (await title(s.buyer, "This offer is closed")) === 1 && (await title(s.teen, "Your ad is hidden")) === 1, "not told");
  await tick();
  assert((await title(s.teen, "Your ad is hidden")) === 1, "told twice");
  // a new parent doesn't inherit the old one's yes
  await linkParent(await member(), s.teen);
  await nope(await member(), /HG_NOT_FOUND/, "market_buy", s.listing, null);
});
await check("the buyer accepts a counter after the parent link ended: refused", async () => {
  const s = await sale();
  const c = await answer(s.teen, await offer(s.buyer, s.listing), "counter", 450000);
  await unlink(s.teen);
  await nope(s.buyer, /HG_SELLER_PARENT/, "market_offer_answer", c, "accept", null, null);
});
await check("two parents: when one link ends, the other still answers", async () => {
  const s = await sale();
  const second = await member();
  await linkParent(second, s.teen);
  const o = await offer(s.buyer, s.listing);
  await answer(s.teen, o, "accept");
  await q("update horsegpt_lockbox.guardian_links set ended_at = now(), end_reason = 'removed' where guardian_link = (select link_id from horsegpt_lockbox.links where user_id = $1)", [s.parent]);
  await tick();
  assert((await status(o)) === WAIT, "closed too early");
  await nope(s.parent, /HG_NOT_PARENT/, "market_offer_parent", o, true);
  await run(second, "market_offer_parent", o, true);
  assert((await orders(s.listing)) === 1, "no deal");
});
await check("the seller turns 18 while it waits: no deal by itself, the parent can't answer, the seller can", async () => {
  const s = await agreed();
  await birthday(s.teen);
  await nope(s.parent, /HG_NOT_PARENT/, "market_offer_parent", s.o, true);
  assert(!(await waiting(s.parent)).some((x) => x.id === s.o), "parent still asked");
  await tick();
  assert((await status(s.o)) === "open" && (await orders(s.listing)) === 0 && (await title(s.teen, "You are 18 now")) === 1, "not handed over");
  assert(await answer(s.teen, s.o, "accept"), "seller can't accept");
  assert((await orders(s.listing)) === 1, "no deal");
});
await check("the seller turns 18 after the buyer took their counter: the buyer says yes once more", async () => {
  const s = await sale();
  const c = await answer(s.teen, await offer(s.buyer, s.listing), "counter", 450000);
  await answer(s.buyer, c, "accept");
  await birthday(s.teen);
  await tick();
  assert((await title(s.buyer, "No parent has to say yes any more")) === 1, "buyer not told");
  assert(await answer(s.buyer, c, "accept"), "no deal");
});
await check("the ad went to somebody else, was hidden, or one side blocked the other: the parent's yes is refused", async () => {
  const a = await agreed();
  await run(await member(), "market_buy", a.listing, null);
  await nope(a.parent, /HG_TAKEN/, "market_offer_parent", a.o, true);
  assert(!(await waiting(a.parent)).some((x) => x.id === a.o), "still asked");
  const b = await agreed();
  await q("update horsegpt.listings set held_at = now() where id = $1", [b.listing]);
  await nope(b.parent, /HG_AD_DOWN/, "market_offer_parent", b.o, true);
  const c = await agreed();
  await block(c.buyer, c.teen);
  await nope(c.parent, /HG_AD_DOWN/, "market_offer_parent", c.o, true);
  await run(c.parent, "market_offer_parent", c.o, false);
});
await check("the parent is the buyer: their own offer needs no second yes", async () => {
  const s = await sale();
  assert(await answer(s.teen, await offer(s.parent, s.listing), "accept"), "waits for the buyer");
});
await check("two under 18: each side's own parent says yes, neither for the other", async () => {
  const s = await sale();
  const b = await family();
  const o = await offer(b.teen, s.listing);
  await nope(s.parent, /HG_NOT_PARENT/, "market_offer_parent", o, true);
  await run(b.parent, "market_offer_parent", o, true);
  await answer(s.teen, o, "accept");
  await nope(b.parent, /HG_ANSWERED/, "market_offer_parent", o, true);
  await run(s.parent, "market_offer_parent", o, true);
  assert((await orders(s.listing)) === 1, "no deal");
});
await check("a grown-up who runs the page the ad is on can't accept for the teen", async () => {
  const s = await sale();
  const boss = await member();
  await asOwner();
  const page = (await one("insert into horsegpt.profiles (owner_id, kind, name, slug) values ($1, 'farm', 'Sample Farm', 'sample-' || substr(md5(random()::text), 1, 8)) returning id", [boss])).id;
  await q("select set_config('horsegpt.market_parent', 'on', true)");
  await q("update horsegpt.listings set profile_id = $2 where id = $1", [s.listing, page]);
  await q("select set_config('horsegpt.market_parent', 'off', true)");
  const o = await offer(s.buyer, s.listing);
  assert((await answer(boss, o, "accept")) === null && (await status(o)) === WAIT && (await orders(s.listing)) === 0, "a deal opened");
  assert((await title(s.teen, "parent or guardian has to say yes")) === 1, "teen not told");
});
await check("the database's last lock: no path opens a deal at a price no parent said yes to; helpers are closed to members", async () => {
  const s = await sale();
  const open = (cents, o = null) => q("select horsegpt.market_deal_open($1, $2, $3, 'ad', $4, null, null, null)", [s.listing, s.buyer, cents, o]);
  const refused = async (cents, o) => { await db.query("savepoint x"); const e = await open(cents, o).then(() => null, (x) => x); await db.query("rollback to x"); assert(/HG_SELLER_PARENT/.test(e?.message ?? ""), `opened: ${e?.message}`); };
  await refused(400000);
  const o = await offer(s.buyer, s.listing);
  await refused(400000, o);
  await refused(500000, o);
  for (const who of [s.teen, s.buyer, "anon"]) {
    await nope(who, /permission denied/, "market_ask_parent", o);
    await nope(who, /permission denied/, "market_parent_first", s.teen, s.buyer);
  }
  await flag("market_offers", true);
});
await check("grown-up sellers: nothing changed", async () => {
  const [seller, buyer] = [await member(), await member()];
  const id = await ad(seller);
  const o = await offer(buyer, id);
  assert(await answer(seller, o, "accept"), "no deal");
  assert((await row("market_offers", o)).seller_parent === null, "marked");
});
await finish();

// Auctions and the every-minute job (20261226210400).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_auctions.mjs
import { check, db, finish } from "./harness/rls-harness.mjs";
import { bid, lot } from "./harness/wave4-helpers.mjs";
import { ad, assert, deal, family, member, nope, offer, one, q, row, service, told } from "./harness/market-helpers.mjs";

await check("place_bid: members yes; teens, signed out, the host, low bids and closed lots no", async () => {
  const host = await member();
  const a = await member();
  const { teen } = await family();
  const w = await lot(host);
  await nope(teen, /HG_ADULTS_ONLY/, "place_bid", w.lot, 100000, null);
  await nope("anon", /permission denied/, "place_bid", w.lot, 100000, null);
  await nope(host, /HG_OWN_LOT/, "place_bid", w.lot, 100000, null);
  await nope(a, /HG_BID_TOO_LOW/, "place_bid", w.lot, 1, null);
  assert((await bid(a, w.lot, 100000)).you_lead, "leads");
  await q("select set_config('horsegpt.allow_auction_system', 'on', true)");
  await db.query("update horsegpt.auction_lots set ends_at = now() - interval '1 second' where id = $1", [w.lot]);
  await nope(await member(), /HG_LOT_CLOSED/, "place_bid", w.lot, 200000, null);
});
await check("market_tick: the job only; a won lot opens one deal at the winning price", async () => {
  const host = await member();
  const a = await member();
  const w = await lot(host);
  await bid(a, w.lot, 100000);
  await q("select set_config('horsegpt.allow_auction_system', 'on', true)");
  await db.query("update horsegpt.auction_lots set ends_at = now() - interval '1 second' where id = $1", [w.lot]);
  for (const who of [a, host, "anon"]) await nope(who, /permission denied/, "market_tick");
  await service("market_tick");
  await service("market_tick");
  const d = await q("select amount_cents, buyer_id, kind from horsegpt.tradingpost_orders where listing_uuid = $1", [w.listing]);
  assert(d.length === 1 && d[0].buyer_id === a && d[0].kind === "auction" && d[0].amount_cents === 100000, JSON.stringify(d));
  assert((await told(a, "auction_won")) === 1, "winner told");
});
await check("market_minute_run: the job only; offers run out and an unquestioned card sale is released", async () => {
  const { seller, buyer, id } = await deal();
  const late = await member();
  const o = await offer(late, await ad(seller));
  await q("update horsegpt.market_offers set expires_at = now() - interval '1 minute' where id = $1", [o]);
  await q("update horsegpt.tradingpost_orders set status = 'paid', got_item_at = now() - interval '10 days' where id = $1", [id]);
  for (const who of [seller, buyer, "anon"]) await nope(who, /permission denied/, "market_minute_run");
  await service("market_minute_run");
  assert((await row("market_offers", o)).status === "expired" && (await row("tradingpost_orders", id)).released_at, "ran");
  assert((await told(late, "offer_expired")) === 1, "told");
});

await finish();

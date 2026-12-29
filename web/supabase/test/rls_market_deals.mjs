// Offers, deals, problems and money (20261226210200).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_deals.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { ad, answer, assert, block, call, deal, family, flag, member, no, nope, offer, one, q, row, rowCounts, run, save, service, setting, staff, told, wipe } from "./harness/market-helpers.mjs";

const listSql = "select * from horsegpt.market_offers_list($1)";
await check("offers: make, tell, list, counter, take back, accept; wrong person, price and time refused", async () => {
  const [seller, buyer, other] = [await member(), await member(), await member()];
  const id = await ad(seller);
  await nope(seller, /HG_OWN_LISTING/, "market_offer_make", id, 1000, "", null);
  await nope("anon", /permission denied/, "market_offer_make", id, 1000, "", null);
  await nope(buyer, /HG_BAD_OFFER/, "market_offer_make", id, 0, "", null);
  await nope(buyer, /HG_BAD_OFFER/, "market_offer_make", id, 1000, "", 2000);
  const o = await offer(buyer, id);
  assert((await told(seller, "offer_new")) === 1, "seller told");
  await nope(buyer, /HG_OPEN_OFFER/, "market_offer_make", id, 1000, "", null);
  await nope(seller, /permission denied/, "market_offer_tell", o);
  await nope(buyer, /permission denied/, "market_may_buy", id);
  assert((await call(other, listSql, [id])).length === 0 && (await call(seller, listSql, [id]))[0].my_turn, "lists");
  await no("anon", /permission denied/, listSql, [id]);
  await nope(other, /HG_NOT_FOUND/, "market_offer_answer", o, "accept", null, null);
  await nope("anon", /permission denied/, "market_offer_answer", o, "accept", null, null);
  await nope(buyer, /HG_THEIR_TURN/, "market_offer_answer", o, "accept", null, null);
  await nope(seller, /HG_BAD_KIND/, "market_offer_answer", o, "rubbish", null, null);
  const counter = await answer(seller, o, "counter", 450000);
  await nope(seller, /HG_THEIR_TURN/, "market_offer_answer", counter, "accept", null, null);
  await nope(buyer, /HG_NOT_YOURS/, "market_offer_answer", counter, "take_back", null, null);
  const order = await answer(buyer, counter, "accept");
  assert((await row("tradingpost_orders", order)).amount_cents === 450000 && (await row("listings", id)).status === "pending", "deal");
  await nope(seller, /HG_ANSWERED/, "market_offer_answer", counter, "decline", null, null);
  await flag("market_offers", false);
  await nope(other, /HG_OFF/, "market_offer_make", id, 1000, "", null);
});
await check("an expired offer can't be accepted", async () => {
  const [seller, buyer] = [await member(), await member()];
  const o = await offer(buyer, await ad(seller));
  await q("update horsegpt.market_offers set expires_at = now() - interval '1 minute' where id = $1", [o]);
  await nope(seller, /HG_EXPIRED/, "market_offer_answer", o, "accept", null, null);
});
await check("blocked: the seller can't accept an offer from a buyer who has since blocked them", async () => {
  const [seller, buyer] = [await member(), await member()];
  const id = await ad(seller);
  const o = await offer(buyer, id);
  await block(buyer, seller);
  await nope(seller, /HG_/, "market_offer_answer", o, "accept", null, null);
});
await check("an offer can't be accepted while the ad is hidden by reports", async () => {
  const [seller, buyer] = [await member(), await member()];
  const id = await ad(seller);
  const o = await offer(buyer, id);
  await q("update horsegpt.listings set held_at = now() where id = $1", [id]);
  await nope(seller, /HG_/, "market_offer_answer", o, "accept", null, null);
});
await check("under 18: offer waits for the right parent; no direct buying or countering", async () => {
  const { parent, teen } = await family();
  const [seller, stranger] = [await member(), await member()];
  const id = await ad(seller);
  await nope(teen, /HG_COUNTER_MINOR/, "market_buy", id, null);
  const o = await offer(teen, id);
  assert((await call(seller, listSql, [id])).length === 0, "seller doesn't see it yet");
  await nope(seller, /HG_NOT_FOUND/, "market_offer_answer", o, "accept", null, null);
  for (const who of [teen, seller, stranger, "anon"]) await nope(who, /HG_NOT_PARENT|permission denied/, "market_offer_parent", o, true);
  await run(parent, "market_offer_parent", o, true);
  await nope(parent, /HG_ANSWERED/, "market_offer_parent", o, false);
  await nope(teen, /HG_COUNTER_MINOR/, "market_offer_answer", await answer(seller, o, "counter", 450000), "accept", null, null);
});
await check("a parent can't say yes to an offer that already ran out", async () => {
  const { parent, teen } = await family();
  const o = await offer(teen, await ad(await member()));
  await q("update horsegpt.market_offers set expires_at = now() - interval '1 minute' where id = $1", [o]);
  await nope(parent, /HG_EXPIRED|HG_ANSWERED/, "market_offer_parent", o, true);
});
await check("two buyers, one ad: the second is refused; internal deal functions are closed to members", async () => {
  const { seller, buyer, listing, id } = await deal();
  const second = await member();
  await nope(second, /HG_NOT_FOUND|HG_TAKEN/, "market_buy", listing, null);
  await nope(seller, /HG_/, "market_buy", listing, null);
  await nope("anon", /permission denied/, "market_buy", listing, null);
  await nope(buyer, /permission denied/, "market_deal_open", listing, second, 1, "ad", null, null, null, null);
  await nope(seller, /permission denied/, "market_deal_sold", id);
  await nope(seller, /permission denied/, "market_deal_reopen", listing, "active");
  await nope(seller, /permission denied/, "market_refund_done", id);
  assert((await q("select 1 from horsegpt.tradingpost_orders where listing_uuid = $1", [listing])).length === 1, "one deal");
});
await check("two buyers at the same moment on two connections: one deal, and nothing is left behind", async () => {
  const before = await rowCounts();
  const seller = await member();
  const buyers = [await member(), await member()];
  const id = await ad(seller);
  await db.query("commit");
  const { default: pg } = await import("pg");
  const conns = await Promise.all(buyers.map(async (b) => {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    await c.query("begin");
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: b, role: "authenticated" })]);
    await c.query("set local role authenticated");
    return c;
  }));
  const tries = await Promise.allSettled(conns.map(async (c) => {
    try { await c.query("select horsegpt.market_buy($1, null)", [id]); await c.query("commit"); }
    catch (e) { await c.query("rollback"); throw e; }
    finally { await c.end(); }
  }));
  assert(tries.filter((t) => t.status === "fulfilled").length === 1, "exactly one wins");
  // This trial had to be saved for real, so it is taken out again: a later test file on the same database must not meet its people or emails.
  await asOwner();
  await db.query("begin");
  await wipe([seller, ...buyers], id);
  const after = await rowCounts();
  const left = Object.keys(after).filter((t) => after[t] !== before[t]);
  await db.query("commit");
  assert(left.length === 0, `rows left in ${left.join(", ")}`);
});
await check("special price: seller only, lower only, savers only, runs out", async () => {
  const [seller, saver, other] = [await member(), await member(), await member()];
  const id = await ad(seller);
  await save(saver, id);
  await nope(other, /HG_NOT_YOURS/, "market_special_send", id, 100);
  await nope("anon", /permission denied/, "market_special_send", id, 100);
  await nope(seller, /HG_BAD_OFFER/, "market_special_send", id, 600000);
  assert((await run(seller, "market_special_send", id, 300000)) === 1, "one told");
  await nope(seller, /HG_TOO_SOON/, "market_special_send", id, 200000);
  const s = (await q("select id from horsegpt.market_saver_prices"))[0].id;
  assert((await call(other, "select * from horsegpt.market_saver_prices")).length === 0, "others don't see it");
  await nope(other, /HG_EXPIRED/, "market_buy", id, s);
  await q("update horsegpt.market_saver_prices set expires_at = now()");
  await nope(saver, /HG_EXPIRED/, "market_buy", id, s);
  await q("update horsegpt.market_saver_prices set expires_at = now() + interval '1 day'");
  assert((await row("tradingpost_orders", await run(saver, "market_buy", id, s))).amount_cents === 300000, "special paid");
});
await check("deal steps to done: each side its own step; sold, other offers closed, nothing after", async () => {
  const [seller, buyer, late] = [await member(), await member(), await member()];
  const id = await ad(seller);
  const o = await offer(late, id);
  const d = await run(buyer, "market_buy", id, null);
  await nope(late, /HG_NOT_FOUND/, "market_deal_step", d, "got_item");
  await nope("anon", /permission denied/, "market_deal_step", d, "got_item");
  await nope(buyer, /HG_BAD_STEP/, "market_deal_step", d, "got_money");
  await nope(seller, /HG_BAD_STEP/, "market_deal_step", d, "got_item");
  await run(seller, "market_deal_step", d, "got_money");
  assert((await run(buyer, "market_deal_step", d, "got_item")) === "done", "done");
  assert((await row("listings", id)).status === "sold" && (await row("market_offers", o)).status === "declined", "sold");
  await nope(seller, /HG_FINISHED/, "market_deal_step", d, "handed");
  await nope(buyer, /HG_FINISHED/, "market_deal_cancel", d, "no");
});
await check("cancel: a party with a reason, not after money moved; the ad goes back up", async () => {
  const { seller, buyer, listing, id } = await deal();
  await nope(await member(), /HG_NOT_FOUND/, "market_deal_cancel", id, "x");
  await nope("anon", /permission denied/, "market_deal_cancel", id, "x");
  await nope(buyer, /HG_REASON/, "market_deal_cancel", id, " ");
  await run(seller, "market_deal_step", id, "got_money");
  assert((await run(seller, "market_deal_cancel", id, "x")) === "asked", "only asks once the money moved");
  assert((await row("tradingpost_orders", id)).cancelled_at === null, "still on");
  await run(await staff(), "market_deal_cancel", id, "staff");
  assert((await row("listings", listing)).status === "active", "up again");
});
await check("problems: in_market_deal, say, move, list, close, deals list", async () => {
  const { seller, buyer, id } = await deal();
  const [other, boss] = [await member(), await staff()];
  assert((await run(buyer, "in_market_deal", id)) && !(await run(other, "in_market_deal", id)), "in deal");
  await nope("anon", /permission denied/, "in_market_deal", id);
  await nope(buyer, /HG_NOT_OPEN/, "market_case_say", id, "hi", false);
  await nope(other, /HG_NOT_FOUND/, "market_case_say", id, "hi", true);
  await nope("anon", /permission denied/, "market_case_say", id, "hi", true);
  await nope(boss, /HG_PARTY_ONLY/, "market_case_say", id, "hi", true);
  await run(buyer, "market_case_say", id, "Not as said", true);
  await nope(seller, /HG_FROZEN/, "market_deal_step", id, "got_money");
  await nope(seller, /HG_NOT_YOURS/, "market_case_move", id, true);
  await nope(seller, /HG_TOO_SOON/, "market_case_move", id, false);
  await nope(other, /HG_NOT_FOUND/, "market_case_move", id, true);
  await nope("anon", /permission denied/, "market_case_move", id, true);
  const notes = "select * from horsegpt.market_case_list($1)";
  assert((await call(seller, notes, [id])).length === 1 && (await call(other, notes, [id])).length === 0, "notes");
  await no("anon", /permission denied/, notes, [id]);
  const list = "select * from horsegpt.market_deals_list($1, $2)";
  assert((await call(buyer, list, [id, false])).length === 1 && (await call(other, list, [id, false])).length === 0, "deal list");
  assert((await call(seller, list, [null, true])).length === 0, "cases are staff only");
  await no("anon", /permission denied/, list, [null, false]);
  for (const who of [buyer, "anon"]) await nope(who, /HG_ADMIN_ONLY|permission denied/, "market_case_close", id, "ok");
  await run(boss, "market_case_close", id, "Talked to both");
  assert(!(await row("tradingpost_orders", id)).problem_at, "closed");
});
await check("card money: record, settle, fee, refund; only the server records, only staff refund", async () => {
  const { seller, buyer, id } = await deal();
  const boss = await staff();
  for (const who of [buyer, seller, "anon"]) {
    await nope(who, /permission denied/, "record_market_payment", "cs_test_a1", id, buyer, 500000, "usd", "pi_1");
    await nope(who, /permission denied/, "refund_market_payment", "pi_1");
    await nope(who, /permission denied/, "market_fee_bps", id);
    await nope(who, /permission denied/, "lane4_settle_marketplace_sale", id);
  }
  assert((await service("record_market_payment", "cs_test_x", id, seller, 500000, "usd", "pi_x")) === "off", "card payment starts off");
  await flag("market_card_pay", true);
  assert((await service("record_market_payment", "cs_test_x", id, seller, 500000, "usd", "pi_x")) === "no_order", "wrong payer");
  assert((await service("record_market_payment", "cs_test_a1", id, buyer, 500000, "usd", "pi_1")) === "paid", "paid");
  assert((await service("record_market_payment", "cs_test_a1", id, buyer, 500000, "usd", "pi_1")) === "duplicate", "once");
  assert((await service("record_market_payment", "cs_test_a2", id, buyer, 500000, "usd", "pi_2")) === "extra", "second is extra");
  await setting("marketplace_fee_bps", 100);
  assert((await service("market_fee_bps", id)) === 100, "fee");
  for (const who of [buyer, "anon"]) await nope(who, /HG_ADMIN_ONLY|permission denied/, "tradingpost_refund", id, "x");
  await nope(boss, /HG_REASON/, "tradingpost_refund", id, "");
  assert((await run(boss, "tradingpost_refund", id, "broken")) === "send", "card goes back");
  await q("select 1");
  await mustFail("select horsegpt.lane4_settle_marketplace_sale($1)", [id], /HG_REFUNDING/);
  await mustFail("update horsegpt.tradingpost_orders set released_at = now() where id = $1", [id], /HG_REFUNDING/);
  assert((await service("refund_market_payment", "pi_1")) === 1, "refunded");
  assert((await row("tradingpost_orders", id)).status === "refunded", "order refunded");
  await nope(boss, /HG_NOT_PAID/, "tradingpost_refund", id, "again");
});
await check("lane4_settle_marketplace_sale settles a paid deal once and marks the ad sold", async () => {
  const { buyer, listing, id } = await deal();
  await q("select 1");
  await mustFail("select horsegpt.lane4_settle_marketplace_sale($1)", [id], /HG_NOT_PAID/);
  await flag("market_card_pay", true);
  await service("record_market_payment", "cs_test_s1", id, buyer, 500000, "usd", "pi_s");
  await mustFail("select horsegpt.lane4_settle_marketplace_sale($1)", [id], /HG_NOT_RELEASED/);
  await q("update horsegpt.tradingpost_orders set released_at = now() where id = $1", [id]);
  await service("lane4_settle_marketplace_sale", id);
  assert((await service("lane4_settle_marketplace_sale", id)).idempotent, "once");
  assert((await row("listings", listing)).status === "sold", "sold");
});
await check("an ad the seller puts back up after a finished sale can be bought again", async () => {
  const { seller, buyer, listing, id } = await deal();
  await run(seller, "market_deal_step", id, "got_money");
  await run(buyer, "market_deal_step", id, "got_item");
  await q("select 1");
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: seller, role: "authenticated" })]);
  await db.query("set local role authenticated");
  await db.query("update horsegpt.listings set status = 'active' where id = $1", [listing]);
  const next = await member();
  await run(next, "market_buy", listing, null);
});

await finish();

// What a function hides must not be readable from the table, and one member's saved rubbish must not stop the minute job.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_private.mjs
import { check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { ad, assert, call, deal, enter, family, flag, lines, member, offer, one, product, q, run, service, shop, staff, told } from "./harness/market-helpers.mjs";

// Until members can read the table at all (the last check here), a refused read hides it too.
async function offersSeen(seller) {
  const list = await call(seller, "select id from horsegpt.market_offers_list(null)");
  await db.query("savepoint seen");
  const table = await call(seller, "select id from horsegpt.market_offers").catch(async (e) => {
    if (!/permission denied/.test(e.message)) throw e;
    await db.query("rollback to savepoint seen");
    return [];
  });
  return [...table, ...list];
}
await check("an offer too low stays unseen by the seller, table and list", async () => {
  const seller = await member();
  const id = await ad(seller);
  await run(seller, "listing_private_save", id, { min_offer_cents: 450000 });
  await offer(await member(), id, 1000);
  assert((await offersSeen(seller)).length === 0, "seller sees it");
});
await check("a teen's offer the parent refused is never shown to the seller", async () => {
  const { parent, teen } = await family();
  const seller = await member();
  const o = await offer(teen, await ad(seller), 400000);
  await run(parent, "market_offer_parent", o, false);
  assert((await offersSeen(seller)).length === 0, "seller sees the refused offer");
});
await check("a teen's offer that ran out waiting for the parent is never shown to the seller", async () => {
  const { teen } = await family();
  const seller = await member();
  const o = await offer(teen, await ad(seller));
  await q("update horsegpt.market_offers set expires_at = now() - interval '1 minute' where id = $1", [o]);
  await service("market_minute_run");
  assert((await offersSeen(seller)).length === 0, "seller sees it");
});
await check("a teen's order the parent refused never reaches the shop", async () => {
  const { parent, teen } = await family();
  const owner = await member();
  const s = await shop(owner);
  const p = await product(owner, s);
  const id = await run(teen, "shop_order_place", s, lines([p.size, 1]), { ship: true, ship_to: "1 Sample Road, Sampletown UT" });
  await run(parent, "shop_order_parent", id, false);
  assert((await call(owner, "select buyer_id, ship_to from horsegpt.shop_orders where id = $1", [id])).length === 0, "shop reads the refused order and the address");
});
await check("a hidden sold price can't be read from the listings table", async () => {
  const seller = await member();
  const id = await ad(seller);
  await q("update horsegpt.listings set status = 'sold', sold_cents = 123400, hide_sold_price = true where id = $1", [id]);
  const viewer = await member();
  const seen = await call(viewer, "select sold_cents from horsegpt.listings where id = $1", [id]);
  assert(seen.length === 1 && seen[0].sold_cents === null, "the hidden price is in the table");
});
await check("a point on the map is never closer than the town", async () => {
  const seller = await member();
  const id = await ad(seller);
  await q("update horsegpt.listings set lat = 40.123456, lng = -111.654321 where id = $1", [id]);
  const [at] = await call(await member(), "select lat, lng from horsegpt.listings where id = $1", [id]);
  assert(at.lat === 40.1 && at.lng === -111.7, `kept ${at.lat}, ${at.lng}`);
});
await check("the seller of a card deal can't read the buyer's payment ids", async () => {
  const { seller, buyer, id } = await deal();
  await flag("market_card_pay", true);
  await service("record_market_payment", "cs_test_p1", id, buyer, 500000, "usd", "pi_secret");
  await enter(seller);
  await mustFail("select stripe_session_id, payment_intent from horsegpt.market_payments", [], /permission denied/);
});
await check("which staff member wrote a case note stays hidden", async () => {
  const { buyer, id } = await deal();
  const boss = await staff();
  await run(buyer, "market_case_say", id, "Problem", true);
  await run(boss, "market_case_say", id, "Looking", false);
  const seen = await call(buyer, "select by_user from horsegpt.market_case_notes where staff").catch(() => []);
  assert(!seen.some((n) => n.by_user === boss), "the table names the staff member");
});
await check("the seller's lowest offer, first reply and notes stay with the seller", async () => {
  const seller = await member();
  const id = await ad(seller);
  await run(seller, "listing_private_save", id, { min_offer_cents: 1, auto_reply: "r", note: "n" });
  assert((await call(await member(), "select * from horsegpt.listing_private")).length === 0, "leak");
});
await check("a member can't ask market_ad_fits who another member privately follows", async () => {
  const [spy, victim, target] = [await member(), await member(), await member()];
  await q("insert into horsegpt.follows (follower, target_kind, target_id, is_private) values ($1, 'member', $2, true)", [victim, target]);
  await enter(spy);
  const said = await db.query("select horsegpt.market_ad_fits(jsonb_populate_record(null::horsegpt.listings, $1), '{\"following\":\"true\",\"q\":\"\"}', $2) f", [{ seller_id: target }, victim])
    .then((r) => r.rows[0].f, () => false);
  assert(said !== true, "answered yes: the private follow is leaked");
});

const RUBBISH = ["x", "abc", "1e999", "999999999999999999999", [["x"]], { a: 1 }, null, true, "x\\", "Q\\", "%", "_"];
const KEYS = ["kind", "q", "sex", "color", "discipline", "sire", "state", "condition", "minPrice", "maxPrice", "minAge", "maxAge", "minHeight", "maxHeight", "video", "records", "dropped", "following", "miles", "lat", "lng", "group", "breed"];
/** One member saves a bad search; another saves a plain one. A new ad comes in and the job runs. */
async function jobSurvives(kind, filters) {
  const [bad, good, seller] = [await member(), await member(), await member()];
  const save = async (who, f) => {
    if (kind === "want") return run(who, "want_save", null, { title: "Looking", filters: f });
    await enter(who);
    await db.query("insert into horsegpt.listing_alerts (label, filters, how_often) values ('s', $1, 'now')", [f]);
  };
  await db.query("savepoint bad");
  try { await save(bad, filters); } catch (e) {
    if (!/check constraint/.test(e.message)) throw e; // refused at the door is as good
    await db.query("rollback to savepoint bad");
  }
  await save(good, {});
  const table = kind === "want" ? "market_wants" : "listing_alerts";
  await q(`update horsegpt.${table} set created_at = now() - interval '1 hour'`);
  await ad(seller);
  await service("market_minute_run");
  assert((await told(good, "ad_match")) === 1, "the other member was not told");
}
const all = (v) => Object.fromEntries(KEYS.filter((k) => k !== "breed").map((k) => [k, v]));
for (const kind of ["alert", "want"]) {
  for (const value of RUBBISH) {
    await check(`minute job survives: ${kind}, every filter ${JSON.stringify(value)}`, () => jobSurvives(kind, all(value)));
    await check(`minute job survives: ${kind}, breed ${JSON.stringify(value)}`, () => jobSurvives(kind, { breed: value }));
  }
  await check(`minute job survives: ${kind}, huge nested numbers`, () => jobSurvives(kind, all([[999999999999]])));
  await check(`minute job survives: ${kind}, extreme map numbers`, () => jobSurvives(kind, { miles: "999999999999", lat: "999999999999", lng: "-999999999999" }));
}
await check("one bad wanted ad doesn't break the wanted list for sellers", async () => {
  const [bad, seller] = [await member(), await member()];
  await ad(seller);
  await run(bad, "want_save", null, { title: "Looking", filters: { breed: "Q\\" } });
  await call(seller, "select * from horsegpt.wants_find('{}')");
});
await check("basket lines and product sizes with rubbish only fail their own call", async () => {
  const [owner, buyer] = [await member(), await member()];
  const s = await shop(owner);
  const p = await product(owner, s);
  await enter(buyer);
  for (const bad of ['"x"', '{"a":1}', '[["x"]]', '[{"variant":"abc","qty":1}]', `[{"variant":"${p.size}","qty":"abc"}]`]) await mustFail("select horsegpt.shop_order_place($1, $2, '{}')", [s, bad]);
  await enter(owner);
  await mustFail("select horsegpt.shop_product_save($1, null, $2)", [s, { title: "Bad", variants: [["x"]] }]);
  await service("market_minute_run");
});
await check("a buyer can read their own offer from the market_offers table", async () => {
  const buyer = await member();
  await offer(buyer, await ad(await member()));
  assert((await call(buyer, "select id from horsegpt.market_offers")).length === 1, "own offer");
});

await finish();

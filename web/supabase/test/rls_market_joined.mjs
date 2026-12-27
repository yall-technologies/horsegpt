// The Marketplace beside the apps before it (20261226210900): records an owner keeps private, putting two copies of a horse together, and Download my data.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_joined.mjs
import { check, finish } from "./harness/rls-harness.mjs";
import { ad, assert, call, deal, enter, family, member, offer, one, product, q, run, save, shop, val, lines } from "./harness/market-helpers.mjs";

const horse = async (uid) => { await enter(uid); return val("insert into horsegpt.animals (name, visibility) values ('Sample Dusty Echo', 'members') returning id"); };
const mine = (uid) => run(uid, "my_data_export");
const same = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}`);

await check("a health record the owner keeps to themselves isn't shown to buyers of the horse's ad", async () => {
  const [seller, buyer] = [await member(), await member()];
  const id = await horse(seller);
  await enter(seller);
  await val("insert into horsegpt.care_records (animal_id, area_code, kind, title, occurred_on) values ($1, 'vaccines', 'vaccine', 'Spring shots', current_date) returning id", [id]);
  await val("insert into horsegpt.care_records (animal_id, area_code, kind, title, occurred_on, only_me) values ($1, 'health', 'illness', 'Kept private', current_date, true) returning id", [id]);
  const listing = await ad(seller);
  await q("update horsegpt.listings set animal_id = $2, share_records = true where id = $1", [listing, id]);
  const seen = async () => (await call(buyer, "select title from horsegpt.listing_shared_records($1)", [listing])).map((r) => r.title);
  same(await seen(), ["Spring shots"], "a buyer sees");
  await q("update horsegpt.listings set held_at = now() where id = $1", [listing]);
  same(await seen(), [], "nothing while the ad is held");
});

await check("a copy of a horse in a sale or on a sale paper stays as it is", async () => {
  const [me, other] = [await member(), await member()];
  const say = async (table, row) => {
    const [kept, copy] = [await horse(me), await horse(me)];
    await q(row, [copy, me, other]);
    await enter(me);
    const said = await val("select horsegpt.horse_merge($1, $2)", [kept, copy]).then(() => "went in", (e) => e.message);
    assert(said.includes(`HG_BUSY: ${table}`), `${table}: ${said}`);
  };
  await say("dealpapers", "insert into horsegpt.dealpapers (horse_uuid, owner_id, counterparty_id, kind) values ($1, $2, $3, 'bill_of_sale')");
});
await check("the same for a deal", async () => {
  const [me, other] = [await member(), await member()];
  const [kept, copy] = [await horse(me), await horse(me)];
  await q("insert into horsegpt.tradingpost_orders (horse_uuid, seller_id, buyer_id, amount_cents, idempotency_key) values ($1, $2, $3, 100, gen_random_uuid()::text)", [copy, me, other]);
  await enter(me);
  const said = await val("select horsegpt.horse_merge($1, $2)", [kept, copy]).then(() => "went in", (e) => e.message);
  assert(said.includes("HG_BUSY: tradingpost_orders"), said);
});

await check("Download my data: my side of a sale, not the other side's words or numbers", async () => {
  const d = await deal();
  const stranger = await member();
  const second = await ad(d.seller);
  await run(d.seller, "listing_private_save", second, { min_offer: 450000, note: "Sell by June" });
  await save(d.buyer, second);
  await offer(d.buyer, second, 460000, "Cash today");
  await run(stranger, "report_ad", second, "fake", "Looks copied");
  const [s, b, none] = [await mine(d.seller), await mine(d.buyer), await mine(stranger)];
  same([s.ads.length, b.ads.length, none.ads.length], [2, 0, 0], "ads");
  same([s.deals.length, b.deals.length, none.deals.length], [1, 1, 0], "deals");
  same([s.sale_papers.length, b.sale_papers.length, none.sale_papers.length], [1, 1, 0], "papers");
  same([b.ads_saved.length, s.ads_saved.length], [1, 0], "saved");
  same([b.offers.length, s.offers.length, none.offers.length], [1, 1, 0], "offers");
  assert(b.offers[0].note === "Cash today" && !("note" in s.offers[0]), "a note belongs to the one who wrote it");
  assert(!("too_low" in b.offers[0]) && !JSON.stringify(b).includes("450000") && JSON.stringify(s).includes("Sell by June"), "the lowest price is only in the seller's own");
  assert(none.ads_reported.length === 1 && !JSON.stringify(s).includes("Looks copied"), "the seller never sees a report");
  for (const x of [s, b]) assert(![d.seller, d.buyer].some((id) => JSON.stringify([x.deals, x.offers, x.sale_papers]).includes(id)), "another person shows by name, not by id");
});

await check("Download my data: a shop has its orders, the buyer has theirs, and a child's order shows only once a parent said yes", async () => {
  const [owner, buyer] = [await member(), await member()];
  const { parent, teen } = await family();
  const id = await shop(owner);
  const p = await product(owner, id);
  await run(buyer, "shop_order_place", id, lines([p.size, 1]), { pickup: true, note: "Leave it at the gate" });
  const waiting = await run(teen, "shop_order_place", id, lines([p.size, 2]), { pickup: true });
  let s = (await mine(owner)).shops[0];
  same([s.products.length, s.products[0].sizes.length, s.orders.length], [1, 1, 1], "the shop's own");
  same([s.orders[0].items.length, "note" in s.orders[0]], [1, false], "an order in the shop");
  const b = (await mine(buyer)).shop_orders_placed;
  same([b.length, b[0].shop, b[0].note], [1, "Sample Tack", "Leave it at the gate"], "the buyer's own");
  same((await mine(teen)).shop_orders_placed.length, 1, "the child's own");
  await run(parent, "shop_order_parent", (await one("select id from horsegpt.shop_orders where buyer_id = $1", [teen])).id, true);
  s = (await mine(owner)).shops[0];
  assert(waiting && s.orders.length === 2, "after the yes");
});

await finish();

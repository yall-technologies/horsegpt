// CounterTop, selling (20261227020200): tax, stock by place, the register, and orders charged to a house account.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_counter_selling.mjs
import { check, finish } from "./harness/rls-harness.mjs";
import { assert, call, family, flag, lines, member, nope, one, product, q, row, run, shop } from "./harness/market-helpers.mjs";
import { account, at, key, order, owed, sell, stock, store } from "./harness/counter-helpers.mjs";

await check("Only the store changes its setup, items, places and counts", async () => {
  const w = await store();
  const place = await run(w.owner, "store_place_save", w.shop, null, "Hay barn", false);
  for (const who of [w.buyer, "anon"]) {
    const refused = /HG_NOT_YOURS|permission denied/;
    await nope(who, refused, "store_setup_save", w.shop, { tax_percent: "0" });
    await nope(who, refused, "store_item_save", w.id, { taxable: false });
    await nope(who, refused, "store_place_save", w.shop, null, "Mine", false);
    await nope(who, refused, "store_stock_count", w.size, place, 5);
    await nope(who, refused, "store_stock_in", w.size, place, 5);
    await nope(who, refused, "store_stock_move", w.size, null, place, 1);
  }
  await nope(w.owner, /HG_BAD_TAX/, "store_setup_save", w.shop, { tax_percent: "21" });
  await nope(w.owner, /HG_BAD_DAYS/, "store_setup_save", w.shop, { statement_day: "29" });
  await nope(w.owner, /HG_BAD_NUMBER/, "store_item_save", w.id, { cost_cents: "-1" });
  await run(w.owner, "store_item_save", w.id, { cost_cents: "900", vendor: "Sample Mill" });
  assert((await call(w.owner, "select * from horsegpt.store_items")).length === 1, "the store reads its costs");
  assert((await call(w.buyer, "select * from horsegpt.store_items")).length === 0, "a buyer never sees what it cost");
  for (const t of ["store_places", "store_place_stock", "store_routes"]) assert((await call(w.buyer, `select * from horsegpt.${t}`)).length === 0, `${t} is the store's`);
  await nope(w.owner, /permission denied/, "store_size_lock", w.size, null);
});

await check("Stock by place: counting, receiving and moving keep one total", async () => {
  const w = await store();
  const barn = await run(w.owner, "store_place_save", w.shop, null, "Hay barn", false);
  await run(w.owner, "store_stock_move", w.size, null, barn, 20);
  assert((await stock(w.size)) === 50 && (await at(barn, w.size)) === 20, "a move keeps the total");
  await nope(w.owner, /HG_SOLD_OUT/, "store_stock_move", w.size, null, barn, 31);
  await nope(w.owner, /HG_PICK_ONE/, "store_stock_move", w.size, barn, barn, 1);
  await run(w.owner, "store_stock_in", w.size, barn, 5);
  assert((await stock(w.size)) === 55 && (await at(barn, w.size)) === 25, "a delivery adds to both");
  await run(w.owner, "store_stock_count", w.size, barn, 10);
  assert((await stock(w.size)) === 40, "a count at the barn moves the total by the difference");
  await run(w.owner, "store_stock_count", w.size, null, 7);
  assert((await stock(w.size)) === 17, "a count at the main store leaves the barn alone");
  const id = await sell(w, 3, { place: barn });
  assert((await stock(w.size)) === 14 && (await at(barn, w.size)) === 7, "a sale comes off its place");
  await run(w.owner, "shop_booth_undo", id);
  assert((await stock(w.size)) === 17 && (await at(barn, w.size)) === 10, "an undone sale goes back there");
  await run(w.owner, "store_place_save", w.shop, barn, "Hay barn", true);
  assert((await stock(w.size)) === 17 && (await at(barn, w.size)) === 0, "closing a place keeps the total");
  const other = await store();
  await nope(w.owner, /HG_NOT_FOUND/, "store_stock_in", w.size, await run(other.owner, "store_place_save", other.shop, null, "Theirs", false), 1);
});

await check("The register: the till's tax is kept, once per key, and a silly tax is cut down", async () => {
  const w = await store();
  const k = key();
  const id = await sell(w, 2, { key: k, tax_cents: "290" });
  assert((await sell(w, 2, { key: k, tax_cents: "290" })) === id, "the same key is one sale");
  const o = await row("shop_orders", id);
  assert(o.items_cents === 4000 && o.tax_cents === 290 && o.total_cents === 4290 && o.paid, "items, tax and total");
  assert((await row("shop_orders", await sell(w, 1, { tax_cents: "999999" }))).tax_cents === 400, "never over 20 percent");
  assert((await row("shop_orders", await sell(w, 1, { tax_cents: "-5" }))).tax_cents === 0, "never under zero");
  const free = await row("shop_orders", await sell(w, 1, { tax_cents: "145", exempt: "Farm or ranch use" }));
  assert(free.tax_cents === 0 && free.exempt_reason === "Farm or ranch use", "a tax-free sale keeps its reason");
  const [n] = await call(w.owner, "select * from horsegpt.store_numbers($1, current_date - 1, current_date + 1)", [w.shop]);
  assert(Number(n.tax_cents) === 690 && Number(n.taxfree_cents) === 2000 && n.reasons[0].reason === "Farm or ranch use", "the tax totals");
  const [none] = await call(w.buyer, "select * from horsegpt.store_numbers($1, current_date - 1, current_date + 1)", [w.shop]);
  assert(none.sales === 0 && Number(none.tax_cents) === 0, "a buyer reads nothing");
});

await check("Member orders carry tax, and a shop with no setup sells as before", async () => {
  const w = await store();
  const quote = (p = {}) => call(w.buyer, "select * from horsegpt.store_quote($1, $2, $3)", [w.shop, lines([w.size, 2]), p]);
  assert((await quote())[0].tax_cents === 290, "7.25 percent of 40 dollars");
  await run(w.owner, "shop_code_save", w.shop, { code: "HALF", percent_off: "50" });
  assert((await quote({ code: "half" }))[0].tax_cents === 145, "tax after the discount");
  await run(w.owner, "store_item_save", w.id, { taxable: false });
  assert((await quote())[0].tax_cents === 0, "an untaxed product");
  await run(w.owner, "store_item_save", w.id, { taxable: true });
  await nope(w.buyer, /HG_PRICE_MOVED/, "shop_order_place", w.shop, lines([w.size, 2]), { seen_cents: 4000 });
  const o = await row("shop_orders", await order(w, 2, { seen_cents: 4290 }));
  const deal = await row("tradingpost_orders", o.deal_id);
  assert(o.total_cents === 4290 && Number(deal.amount_cents) === 4290 && !o.paid, "the deal is for the full amount");
  const owner = await member();
  const s = await shop(owner);
  const p = await product(owner, s, { price_cents: 2500 });
  const plain = await row("shop_orders", await run(w.buyer, "shop_order_place", s, lines([p.size, 1]), { ship: true, ship_to: "1 Sample Road, Sampletown UT" }));
  assert(plain.tax_cents === 0 && plain.total_cents === 3300, "no setup, no tax");
});

await check("A house account order: charged, stopped at the limit, called off", async () => {
  const w = await store();
  await nope(w.buyer, /HG_NO_ACCOUNT/, "shop_order_place", w.shop, lines([w.size, 1]), { account: true });
  const a = await account(w, { limit_cents: "5000" });
  const id = await order(w, 2, { account: true });
  const o = await row("shop_orders", id);
  assert(o.deal_id === null && o.account_id === a && !o.paid && (await owed(a)) === 4290, "charged, with no deal");
  await nope(w.buyer, /HG_OVER_LIMIT/, "shop_order_place", w.shop, lines([w.size, 1]), { account: true });
  const stranger = await member();
  await nope(stranger, /HG_NO_ACCOUNT/, "shop_order_place", w.shop, lines([w.size, 1]), { account: true });
  await nope(stranger, /HG_NOT_FOUND/, "store_order_cancel", id);
  await run(w.buyer, "store_order_cancel", id);
  assert((await owed(a)) === 0 && (await stock(w.size)) === 50, "called off: nothing owed, stock back");
  const next = await order(w, 1, { account: true });
  await run(w.owner, "shop_order_move", next, "ready", null, null);
  await nope(w.buyer, /HG_BAD_STEP/, "store_order_cancel", next);
  await nope(w.buyer, /HG_NOT_YOURS/, "store_order_done", next);
  await run(w.owner, "store_order_done", next);
  assert((await row("shop_orders", next)).status === "done" && (await owed(a)) === 2145, "finished, still owed");
  await account(w, { id: a, closed: true });
  await nope(w.buyer, /HG_NO_ACCOUNT/, "shop_order_place", w.shop, lines([w.size, 1]), { account: true });
});

await check("The register on an account: a sale past the limit is kept and marked, and an undo takes the charge off", async () => {
  const w = await store();
  const a = await account(w, { limit_cents: "1000" });
  const id = await sell(w, 1, { account: a, how: "cash" });
  const e = await one("select * from horsegpt.store_entries where order_id = $1", [id]);
  assert(Number(e.cents) === 2000 && e.over_limit && !(await row("shop_orders", id)).paid, "kept and marked");
  await run(w.owner, "shop_booth_undo", id);
  assert((await owed(a)) === 0, "undone");
  const other = await store();
  await nope(w.owner, /HG_NO_ACCOUNT/, "shop_booth_sale", w.shop, key(), lines([w.size, 1]), { account: await account(other) });
});

await check("Under 18: no house account, and a parent still says yes to an order", async () => {
  const w = await store();
  const { teen } = await family();
  await run(teen, "store_pick", w.shop, true);
  await nope(w.owner, /HG_ADULTS_ONLY/, "store_account_save", w.shop, null, { name: "Kid account", member_id: teen });
  const id = await run(teen, "shop_order_place", w.shop, lines([w.size, 1]), {});
  assert((await row("shop_orders", id)).status === "waiting_parent", "waits for the parent");
});

await check("Switched off: nothing new, everything saved stays", async () => {
  const w = await store();
  const a = await account(w);
  await sell(w, 1, { account: a });
  await flag("app_countertop", false);
  await nope(w.owner, /HG_OFF/, "store_account_save", w.shop, a, { name: "Sample Ranch" });
  await nope(w.buyer, /HG_OFF/, "store_pick", w.shop, true);
  assert((await q("select 1 from horsegpt.store_entries where account_id = $1", [a])).length === 1, "still saved");
  await flag("app_countertop", true);
  await flag("store_member_orders", false);
  await nope(w.buyer, /HG_OFF/, "shop_order_place", w.shop, lines([w.size, 1]), {});
  await flag("store_member_orders", true);
});
await finish();

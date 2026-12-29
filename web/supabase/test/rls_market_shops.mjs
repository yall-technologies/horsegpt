// Shops (20261226210300): products, codes, orders, stock, booth sales, reminders, parents.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_market_shops.mjs
import { check, db, finish } from "./harness/rls-harness.mjs";
import { assert, block, call, family, flag, lines, member, no, nope, one, product, q, row, run, service, shop } from "./harness/market-helpers.mjs";

async function setup(opts) {
  const owner = await member();
  const buyer = await member();
  const s = await shop(owner);
  const p = await product(owner, s, opts);
  return { owner, buyer, shop: s, ...p };
}
const stock = async (size) => (await row("shop_variants", size)).stock;
const basket = "select * from horsegpt.shop_basket($1, $2, $3, $4)";
const booth = (w, key, n, p = {}) => run(w.owner, "shop_booth_sale", w.shop, key, lines([w.size, n]), p);
await check("shop_save, shop_product_save, shop_stock_set, shop_code_save and who owns what", async () => {
  const w = await setup();
  const { teen } = await family();
  await nope(teen, /HG_ADULTS_ONLY/, "shop_save", { name: "Kid shop", pickup: true });
  await nope("anon", /permission denied/, "shop_save", { name: "No" });
  await nope(w.buyer, /HG_NOT_YOURS/, "shop_save", { id: w.shop, name: "Taken", pickup: true });
  await nope(w.buyer, /HG_PICK_ONE/, "shop_save", { name: "No way to get it" });
  assert((await run(w.owner, "shop_is_mine", w.shop)) && !(await run(w.buyer, "shop_is_mine", w.shop)), "mine");
  assert(await run(w.buyer, "can_see_shop", w.shop), "open shop seen");
  for (const who of [w.buyer, "anon"]) {
    await nope(who, /HG_NOT_YOURS|permission denied/, "shop_product_save", w.shop, w.id, { title: "Mine now" });
    await nope(who, /HG_NOT_YOURS|permission denied/, "shop_stock_set", w.size, 99);
    await nope(who, /HG_NOT_YOURS|permission denied/, "shop_code_save", w.shop, { code: "FREE", percent_off: "100" });
  }
  await nope(w.owner, /HG_NO_PRICE/, "shop_product_save", w.shop, null, { title: "Bad", variants: [{ price_cents: "abc" }] });
  await nope(w.owner, /HG_NO_PRICE/, "shop_product_save", w.shop, null, { title: "Bad", variants: [{ price_cents: 1, stock: -1 }] });
  await nope(w.owner, /HG_BAD_KIND/, "shop_stock_set", w.size, -1);
  await run(w.owner, "shop_stock_set", w.size, 7);
  assert((await stock(w.size)) === 7, "stock set");
  await nope(w.owner, /HG_BAD_OFFER/, "shop_code_save", w.shop, { code: "BOTH", percent_off: "1", cents_off: "1" });
  await block(w.owner, w.buyer);
  assert(!(await run(w.buyer, "can_see_shop", w.shop)), "blocked");
  await nope(w.buyer, /HG_NOT_FOUND/, "shop_order_place", w.shop, lines([w.size, 1]), {});
  await nope("anon", /permission denied/, "can_see_shop", w.shop);
  await nope("anon", /permission denied/, "shop_is_mine", w.shop);
});
await check("shop_basket prices from the shop's numbers: totals can't be set, a code never goes under zero", async () => {
  const w = await setup();
  await run(w.owner, "shop_code_save", w.shop, { code: "BIG", cents_off: "999999" });
  const [b] = await call(w.buyer, basket, [w.shop, JSON.stringify([{ variant: w.size, qty: 2, price_cents: 1 }]), "big", true]);
  assert(b.items_cents === 5000 && b.off_cents === 5000 && b.total_cents === 800, JSON.stringify(b));
  for (const bad of [[], [{ variant: w.size, qty: -1 }], [{ variant: w.size, qty: "1.5" }], [{ variant: w.size, qty: [[1]] }]]) await no(w.buyer, /HG_EMPTY/, basket, [w.shop, JSON.stringify(bad), "", false]);
  await no(w.buyer, /HG_BAD_CODE/, basket, [w.shop, lines([w.size, 1]), "NOPE", false]);
  await no("anon", /permission denied/, basket, [w.shop, lines([w.size, 1]), "", false]);
  const id = await run(w.buyer, "shop_order_place", w.shop, lines([w.size, 1]), { total_cents: 1, items_cents: 1 });
  assert((await row("shop_orders", id)).total_cents === 2500, "total from the shop");
});
await check("orders: stock is taken, two can't take the last one, internal steps closed to members", async () => {
  const w = await setup({ stock: 1 });
  const second = await member();
  await nope(w.owner, /HG_OWN_LISTING/, "shop_order_place", w.shop, lines([w.size, 1]), {});
  await nope("anon", /permission denied/, "shop_order_place", w.shop, lines([w.size, 1]), {});
  await nope(w.buyer, /HG_OFF/, "shop_order_place", w.shop, lines([w.size, 1]), { card: true });
  const id = await run(w.buyer, "shop_order_place", w.shop, lines([w.size, 1]), {});
  await nope(second, /HG_SOLD_OUT/, "shop_order_place", w.shop, lines([w.size, 1]), {});
  assert((await stock(w.size)) === 0, "none left, not under");
  for (const who of [w.buyer, w.owner, "anon"]) {
    await nope(who, /permission denied/, "shop_take_stock", id, false);
    await nope(who, /permission denied/, "shop_put_back", id);
    await nope(who, /permission denied/, "shop_add_lines", id, lines([w.size, 1]));
    await nope(who, /permission denied/, "shop_order_start", id);
  }
  assert((await run(w.buyer, "can_see_shop_order", id)) && !(await run(second, "can_see_shop_order", id)), "who sees it");
  await nope("anon", /permission denied/, "can_see_shop_order", id);
  const list = "select * from horsegpt.shop_orders_list($1)";
  assert((await call(w.buyer, list, [null])).length === 1 && (await call(w.owner, list, [w.shop])).length === 1 && (await call(second, list, [w.shop])).length === 0, "lists");
  await no("anon", /permission denied/, list, [null]);
  for (const who of [w.buyer, "anon"]) await nope(who, /HG_NOT_YOURS|permission denied/, "shop_order_move", id, "ready", "", "");
  await nope(w.owner, /HG_BAD_STEP/, "shop_order_move", id, "sent", "", "");
  await run(w.owner, "shop_order_move", id, "ready", "", "");
  const d = (await row("shop_orders", id)).deal_id;
  await run(w.buyer, "market_deal_cancel", d, "changed my mind");
  assert((await row("shop_orders", id)).status === "cancelled" && (await stock(w.size)) === 1, "shop_follow_deal put it back");
});
await check("under 18: an order waits for the right parent", async () => {
  const w = await setup();
  const { parent, teen } = await family();
  const id = await run(teen, "shop_order_place", w.shop, lines([w.size, 1]), {});
  assert((await stock(w.size)) === 5 && !(await run(w.owner, "can_see_shop_order", id)), "waits");
  const wait = "select * from horsegpt.market_parent_waiting()";
  assert((await call(parent, wait)).length === 1 && (await call(w.buyer, wait)).length === 0, "parent's list");
  await no("anon", /permission denied/, wait);
  for (const who of [teen, w.owner, w.buyer, "anon"]) await nope(who, /HG_NOT_PARENT|permission denied/, "shop_order_parent", id, true);
  await run(parent, "shop_order_parent", id, true);
  assert((await stock(w.size)) === 4, "stock taken at yes");
  await nope(parent, /HG_ANSWERED/, "shop_order_parent", id, false);
});
await check("a parent's yes is refused once the shop has closed", async () => {
  const w = await setup();
  const { parent, teen } = await family();
  const id = await run(teen, "shop_order_place", w.shop, lines([w.size, 1]), {});
  await q("update horsegpt.shops set open = false where id = $1", [w.shop]);
  await nope(parent, /HG_/, "shop_order_parent", id, true);
});
await check("booth: owner only, one sale for one key, undo, never under zero", async () => {
  const w = await setup({ stock: 3 });
  for (const who of [w.buyer, "anon"]) await nope(who, /HG_NOT_YOURS|permission denied/, "shop_booth_sale", w.shop, "key-00001", lines([w.size, 1]), {});
  await nope(w.owner, /HG_BAD_KIND/, "shop_booth_sale", w.shop, "x", lines([w.size, 1]), {});
  const a = await booth(w, "key-00001", 2, { total_cents: 1 });
  assert((await booth(w, "key-00001", 2)) === a && (await stock(w.size)) === 1, "once");
  assert((await row("shop_orders", a)).total_cents === 5000, "total from the shop");
  for (const who of [w.buyer, "anon"]) await nope(who, /HG_NOT_FOUND|permission denied/, "shop_booth_undo", a);
  await run(w.owner, "shop_booth_undo", a);
  assert((await stock(w.size)) === 3, "put back");
  await nope(w.owner, /HG_NOT_FOUND/, "shop_booth_undo", a);
  await booth(w, "key-00002", 5);
  assert((await stock(w.size)) === 0, "clamped");
  await flag("market_booth", false);
  await nope(w.owner, /HG_OFF/, "shop_booth_sale", w.shop, "key-00003", lines([w.size, 1]), {});
});
await check("undoing an oversold booth sale gives back only what was taken", async () => {
  const w = await setup({ stock: 1 });
  const a = await booth(w, "key-00009", 5);
  await run(w.owner, "shop_booth_undo", a);
  assert((await stock(w.size)) === 1, `stock is ${await stock(w.size)} after 1 was on the shelf`);
});
await check("shop_find, shop_numbers, shop_reorder_set, shop_reminders_run", async () => {
  const w = await setup();
  const find = "select * from horsegpt.shop_find('{}')";
  assert((await call(w.buyer, find)).length === 1, "found");
  await no("anon", /permission denied/, find);
  await booth(w, "key-00001", 1);
  const nums = "select * from horsegpt.shop_numbers($1, 30)";
  assert(Number((await call(w.owner, nums, [w.shop]))[0].booth_cents) === 2500, "numbers");
  assert((await call(w.buyer, nums, [w.shop]))[0].orders === 0, "nothing for others");
  await no("anon", /permission denied/, nums, [w.shop]);
  await nope(w.buyer, /HG_NOT_FOUND/, "shop_reorder_set", w.id, 9999);
  await nope("anon", /permission denied/, "shop_reorder_set", w.id, 7);
  await run(w.buyer, "shop_reorder_set", w.id, 7);
  await q("update horsegpt.shop_reorders set next_on = current_date");
  for (const who of [w.buyer, "anon"]) await nope(who, /permission denied/, "shop_reminders_run");
  assert((await service("shop_reminders_run")) === 1, "reminded");
  await run(w.buyer, "shop_reorder_set", w.id, 0);
  assert((await q("select 1 from horsegpt.shop_reorders")).length === 0, "off");
});

await finish();

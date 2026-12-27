// CounterTop, orders (20261227020400 and 020500): special orders, delivery days, My store, repeat orders, barn links and the timed part.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_counter_orders.mjs
import { asOwner, check, finish } from "./harness/rls-harness.mjs";
import { assert, block, call, family, flag, lines, member, nope, one, q, row, run, service, told } from "./harness/market-helpers.mjs";
import { account, day, order, owed, stock, store } from "./harness/counter-helpers.mjs";

const special = (w, p = {}) => run(w.owner, "store_special_save", w.shop, null, { buyer: "Pat Sample", what: "Sample saddle pad", price_cents: "10000", qty: "1", deposit_cents: "4000", deposit_how: "cash", ...p });
const zone = (w, p = {}) => run(w.owner, "store_zone_save", w.shop, null, { name: "In town", fee_cents: "1000", min_cents: "3000", ...p });
const ADDRESS = "1 Sample Road, Sampletown UT";

await check("Special order: deposit, arrival, and a sale for the rest", async () => {
  const w = await store();
  await nope(w.buyer, /HG_NOT_YOURS/, "store_special_save", w.shop, null, { buyer: "Me", what: "Free things", price_cents: "0" });
  await nope(w.owner, /HG_BAD_DEPOSIT/, "store_special_save", w.shop, null, { buyer: "Pat", what: "Sample pad", price_cents: "100", deposit_cents: "101", deposit_how: "cash" });
  const a = await account(w);
  const id = await special(w, { account: a });
  assert((await call(w.buyer, "select * from horsegpt.store_my_specials($1)", [w.shop])).length === 1, "the member sees it");
  assert((await call(await member(), "select * from horsegpt.store_my_specials($1)", [w.shop])).length === 0, "a stranger doesn't");
  await run(w.owner, "store_special_step", id, "arrived", {});
  assert((await told(w.buyer, "store_special")) === 1, "told it is in");
  await nope(w.buyer, /HG_NOT_YOURS/, "store_special_step", id, "done", {});
  const sale = await row("shop_orders", await run(w.owner, "store_special_step", id, "done", { charge: true }));
  assert(sale.total_cents === 10725 && sale.deposit_cents === 4000 && (await owed(a)) === 6725, "charged what is left, with tax");
  await nope(w.owner, /HG_BAD_STEP/, "store_special_step", id, "cancelled", {});
  await run(w.owner, "shop_booth_undo", sale.id);
  assert((await row("store_specials", id)).status === "arrived" && (await owed(a)) === 0, "an undone sale puts it back");
  await run(w.owner, "store_special_step", id, "done", { how: "check" });
  assert((await owed(a)) === 0, "and it can be paid another way");
});

await check("Delivery areas: fee, smallest order, the days it goes", async () => {
  const w = await store();
  const dow = Number((await one("select extract(dow from current_date + 1)::int d")).d);
  const z = await zone(w, { days: [dow] });
  await nope(w.buyer, /HG_NOT_YOURS/, "store_zone_save", w.shop, null, { name: "Mine" });
  await nope(w.buyer, /HG_ZONE_MIN/, "shop_order_place", w.shop, lines([w.size, 1]), { zone: z, ship_to: ADDRESS });
  await nope(w.buyer, /HG_NO_ADDRESS/, "shop_order_place", w.shop, lines([w.size, 2]), { zone: z });
  await nope(w.buyer, /HG_BAD_DAY/, "shop_order_place", w.shop, lines([w.size, 2]), { zone: z, ship_to: ADDRESS, on_day: await day(2) });
  const o = await row("shop_orders", await order(w, 2, { zone: z, ship_to: ADDRESS, on_day: await day(1) }));
  assert(o.ship_cents === 1000 && o.total_cents === 5290 && !o.pickup, "the area's fee, then tax on the goods");
  const other = await store();
  await nope(w.buyer, /HG_NO_ZONE/, "shop_order_place", w.shop, lines([w.size, 2]), { zone: await zone(other), ship_to: ADDRESS });
});

await check("Delivery day: order of stops, the photo only the two sides see, a missed stop comes back", async () => {
  const w = await store();
  const z = await zone(w);
  await account(w);
  const today = await day();
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push(await order(w, 2, { zone: z, ship_to: ADDRESS, account: i > 0 }));
  await nope(w.buyer, /HG_NOT_YOURS/, "store_stop_add", w.shop, today, ids[0], null, null);
  const stops = [];
  for (const id of ids) stops.push(await run(w.owner, "store_stop_add", w.shop, today, id, 40.1, -111.6));
  const list = () => call(w.owner, "select * from horsegpt.store_day($1, $2)", [w.shop, today]);
  await run(w.owner, "store_stop_shift", stops[2], -1);
  assert((await list()).map((s) => s.id).join() === [stops[0], stops[2], stops[1]].join(), "one earlier");
  assert(Number(await run(w.owner, "store_day_go", w.shop, today)) === 3 && Number(await run(w.owner, "store_day_go", w.shop, today)) === 0, "told once");
  const proof = `${w.owner}/proof.jpg`;
  await nope(w.owner, /HG_LISTING_PHOTO/, "store_stop_done", stops[1], `${w.buyer}/proof.jpg`, null);
  await run(w.owner, "store_stop_done", stops[1], proof, "By the gate");
  assert((await row("shop_orders", ids[1])).status === "done", "an account order is finished");
  await run(w.owner, "store_stop_done", stops[0], null, null);
  const o = await row("shop_orders", ids[0]);
  assert(o.status === "sent" && (await row("tradingpost_orders", o.deal_id)).handed_at, "a paid-direct order waits for its deal");
  assert(await run(w.buyer, "listing_photo_visible", proof), "the buyer sees the photo");
  assert(!(await run(await member(), "listing_photo_visible", proof)), "nobody else does");
  await nope(w.owner, /HG_EMPTY/, "store_stop_missed", stops[2], "");
  await run(w.owner, "store_stop_missed", stops[2], "Gate was locked");
  assert((await call(w.owner, "select * from horsegpt.store_to_deliver($1)", [w.shop])).length === 1, "back in the pile");
  await run(w.owner, "store_stop_add", w.shop, await day(1), ids[2], null, null);
  assert((await list()).length === 2, "moved to another day");
  assert((await call(await member(), "select * from horsegpt.store_day($1, $2)", [w.shop, today])).length === 0, "a stranger sees no addresses");
  await run(w.owner, "store_order_cancel", ids[2]);
  assert(!(await row("store_stops", stops[2])), "calling it off takes it off the day");
});

await check("Under 18: linked parents read what the store wrote, in the same words, missed and delivered", async () => {
  const w = await store();
  const { parent, teen } = await family();
  const id = await order(w, 2, { zone: await zone(w), ship_to: ADDRESS });
  await asOwner();
  await q("update horsegpt.shop_orders set buyer_id = $2 where id = $1", [id, teen]);
  const stop = await run(w.owner, "store_stop_add", w.shop, await day(), id, null, null);
  const said = async (who, words) => (await q("select body from horsegpt.notifications where user_id = $1 and ref_id = $2 and strpos(body, $3) > 0", [who, id, words])).map((n) => n.body);
  const same = async (words, why) => {
    const [child, adult] = [await said(teen, words), await said(parent, words)];
    assert(child.length === 1 && adult.length === 1 && child[0] === adult[0], why);
  };
  await run(w.owner, "store_stop_missed", stop, "Call me on 555 0100");
  await same("Call me on 555 0100", "missed: the same words");
  await run(w.owner, "store_stop_done", stop, null, "Stacked by the door");
  await same("Stacked by the door", "delivered: the same words");
});

await check("Picking a store back and forth tells its owner once a person", async () => {
  const w = await store();
  const second = await store();
  for (let i = 0; i < 5; i++) for (const s of [second, w]) await run(w.buyer, "store_pick", s.shop, true);
  assert((await told(w.owner, "store_member")) === 1, "once at the first store");
  assert((await told(second.owner, "store_member")) === 2, "at the second: its own buyer and this one, once each");
});

await check("My store: the list shows who left themselves on it, and blocks hold", async () => {
  const w = await store();
  const looker = await member();
  const list = (who) => call(who, "select * from horsegpt.store_members_list($1)", [w.shop]);
  assert((await list(looker)).length === 1, "public by default");
  assert((await list(looker))[0].account_id === null, "no account shown");
  await run(w.buyer, "store_pick", w.shop, false);
  assert((await list(looker)).length === 0 && (await list(w.owner)).length === 1, "left out, but the store knows");
  await run(w.buyer, "store_pick", w.shop, true);
  await block(looker, w.buyer);
  assert((await list(looker)).length === 0, "a block hides them");
  await flag("store_members_shown", false);
  assert((await list(await member())).length === 0, "switched off");
  await flag("store_members_shown", true);
  await nope(w.owner, /HG_OWN_LISTING/, "store_pick", w.shop, true);
  assert((await call(looker, "select * from horsegpt.store_members")).length === 0, "the rows are closed");
  await run(w.buyer, "store_pick", null, null);
  assert((await list(w.owner)).length === 0, "and they can leave");
});

const repeat = async (w, p = {}) => run(w.buyer, "store_repeat_save", null, { shop: w.shop, name: "Weekly grain", lines: [{ variant: w.size, qty: 2 }], every_days: "7", next_on: await day(), ...p });
await check("Repeat orders: sent by hand at the price seen", async () => {
  const w = await store();
  await nope(w.buyer, /HG_GONE/, "store_repeat_save", null, { shop: w.shop, lines: [{ variant: w.shop, qty: 1 }], every_days: "7", next_on: await day() });
  await nope(w.buyer, /HG_NO_CAP/, "store_repeat_save", null, { shop: w.shop, lines: [{ variant: w.size, qty: 1 }], every_days: "7", next_on: await day(), auto: true });
  const id = await repeat(w);
  const stranger = await member();
  await nope(stranger, /HG_NOT_FOUND/, "store_repeat_send", id, 4290);
  await nope(stranger, /HG_NOT_FOUND/, "store_repeat_drop", id);
  assert((await call(w.owner, "select * from horsegpt.store_repeats")).length === 0, "the store doesn't read plans");
  assert(Number(await run(w.buyer, "store_repeat_price", id)) === 4290, "today's price");
  await nope(w.buyer, /HG_PRICE_MOVED/, "store_repeat_send", id, 100);
  await run(w.buyer, "store_repeat_send", id, 4290);
  assert((await one("select next_on - current_date d from horsegpt.store_repeats where id = $1", [id])).d === 7, "next week");
  await run(w.buyer, "store_repeat_drop", id);
});

await check("The timer: off by default; then it sends, stops at the cap, and only as that member", async () => {
  const w = await store();
  const a = await account(w);
  const hand = await repeat(w);
  const auto = await repeat(w, { auto: true, max_cents: "5000", account: true });
  const dear = await repeat(w, { auto: true, max_cents: "1000" });
  assert(Number(await service("store_run")) === 0, "off");
  await nope(w.buyer, /permission denied/, "store_run");
  await flag("store_timer", true);
  await q("update horsegpt.store_setup set statement_day = extract(day from current_date)::int where shop_id = $1 and extract(day from current_date) <= 28", [w.shop]);
  await service("store_run");
  assert((await row("store_repeats", hand)).told_on && !(await row("store_repeats", hand)).last_order_id, "by hand: only a nudge");
  const sent = await row("store_repeats", auto);
  assert((await row("shop_orders", sent.last_order_id)).buyer_id === w.buyer && !sent.paused, "sent as the member");
  const held = await row("store_repeats", dear);
  assert(held.paused && /HG_OVER_CAP/.test(held.problem) && !held.last_order_id, "over the cap: on hold");
  assert((await owed(a)) === 4290 && (await stock(w.size)) === 48, "charged once");
  await service("store_run");
  assert((await owed(a)) === 4290 && (await told(w.buyer, "store_repeat")) === 3, "a second run does nothing new");
  await flag("store_timer", false);
});

await check("The timer never sends for a blocked member, or to a closed store", async () => {
  const w = await store(), v = await store();
  const blocked = await repeat(w, { auto: true, max_cents: "5000" }), shut = await repeat(v, { auto: true, max_cents: "5000" });
  await q("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [w.owner, w.buyer]);
  await q("update horsegpt.shops set open = false where id = $1", [v.shop]);
  await flag("store_timer", true);
  await service("store_run");
  await flag("store_timer", false);
  for (const id of [blocked, shut]) { const r = await row("store_repeats", id); assert(r.paused && !r.last_order_id, "on hold, not sent"); }
  for (const f of ["shop_order_place_for", "store_quote_for"]) await nope(w.buyer, /permission denied/, f, w.owner, w.shop, lines([w.size, 1]), {});
});

await check("Statement day: the store is told once, and a person sends them", async () => {
  const w = await store();
  const a = await account(w);
  await order(w, 1, { account: true });
  await q("insert into horsegpt.store_setup (shop_id, statement_day) values ($1, least(extract(day from current_date)::int, 28)) on conflict (shop_id) do update set statement_day = excluded.statement_day", [w.shop]);
  if ((await one("select extract(day from current_date)::int d")).d > 28) return; // no store bills on the 29th to 31st
  await flag("store_timer", true);
  await service("store_run");
  await service("store_run");
  assert((await told(w.owner, "store_statement")) === 1, "the store is told once");
  assert((await call(w.buyer, "select * from horsegpt.store_statements($1)", [a])).length === 0, "nothing is billed until a person sends it");
  await flag("store_timer", false);
});

await check("Barn links: only for stock the member can change", async () => {
  const w = await store();
  await q("select 1");
  const item = (await one("insert into horsegpt.inventory_items (created_by, name, kind, on_hand, use_per_day) values ($1, 'Sweet feed', 'grain', 2, 1) returning id", [w.buyer])).id;
  await run(w.buyer, "store_link_save", item, w.size, 4);
  await nope(await member(), /HG_NOT_FOUND/, "store_link_save", item, w.size, 1);
  await nope(w.buyer, /HG_GONE/, "store_link_save", item, w.shop, 1);
  assert((await call(w.buyer, "select * from horsegpt.store_barn_links")).length === 1 && (await call(w.owner, "select * from horsegpt.store_barn_links")).length === 0, "the member's own");
  await run(w.buyer, "store_link_save", item, null, null);
});

await check("Under 18: orders never send themselves", async () => {
  const w = await store();
  const { teen } = await family();
  await nope(teen, /HG_ADULTS_ONLY/, "store_repeat_save", null, { shop: w.shop, lines: [{ variant: w.size, qty: 1 }], every_days: "7", next_on: await day(), auto: true, max_cents: "5000" });
});
await finish();

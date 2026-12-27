// Shared by CounterTop's database tests (20261227020000 to 020500). Made-up people and stores only.
import { asOwner } from "./rls-harness.mjs";
import { lines, member, one, product, q, run, shop } from "./market-helpers.mjs";

export const TAX = "7.25";
let n = 0;
export const key = () => `till-key-${Date.now()}-${n++}`;

/** A store with a business page, a tax rate and one product; and a member who picked it. */
export async function store(opts = {}) {
  const owner = await member();
  const buyer = await member();
  await asOwner();
  const page = (await one("insert into horsegpt.profiles (kind, name, slug, owner_id) values ('business', 'Sample Feed Store', 'sample-feed-' || gen_random_uuid(), $1) returning id", [owner])).id;
  const s = await shop(owner, { name: "Sample Feed", profile_id: page });
  await run(owner, "store_setup_save", s, { tax_percent: TAX, statement_day: null });
  const p = await product(owner, s, { title: "Sample sweet feed", price_cents: 2000, stock: 50, ...opts });
  await run(buyer, "store_pick", s, true);
  return { owner, buyer, page, shop: s, ...p };
}
export const account = (w, p = {}) => run(w.owner, "store_account_save", w.shop, p.id ?? null, { name: "Sample Ranch", member_id: w.buyer, ...p });
export const sell = (w, qty, p = {}, who = w.owner) => run(who, "shop_booth_sale", w.shop, p.key ?? key(), JSON.stringify([{ variant: w.size, qty, title: "Sample sweet feed", price_cents: 2000 }]), p);
export const order = (w, qty, p = {}) => run(w.buyer, "shop_order_place", w.shop, lines([w.size, qty]), p);
export const owed = async (a) => Number((await one("select horsegpt.store_owed($1) o", [a])).o);
export const stock = async (size) => (await one("select stock from horsegpt.shop_variants where id = $1", [size])).stock;
export const at = async (place, size) => (await one("select qty from horsegpt.store_place_stock where place_id = $1 and variant_id = $2", [place, size]))?.qty ?? 0;
export const day = async (add = 0) => (await one("select (current_date + $1::int)::text d", [add])).d;
export const rows = q;

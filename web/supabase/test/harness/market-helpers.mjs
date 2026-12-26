// Shared by the Marketplace's database tests (20261225210000 to 210400). Made-up people and ads only.
import { asOwner, db } from "./rls-harness.mjs";
import { birthDate, linkParent, member as signUp } from "./profiles_social-helpers.mjs";
import { enter, setting, val } from "./social-helpers.mjs";
import { ad as makeAd, member } from "./wave4-helpers.mjs";

export { enter, member, setting, val };
const PRICE = 500000; // $5,000: under the line where a seller's cell has to be confirmed

export const ad = (seller, set = {}) => makeAd(seller, { price_cents: PRICE, ...set });
export const call = async (uid, sql, args = []) => { await enter(uid); return (await db.query(sql, args)).rows; };
export const run = async (uid, fn, ...args) => { await enter(uid); return val(`select horsegpt.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")})`, args); };
export const find = async (uid, p = {}) => (await call(uid, "select * from horsegpt.market_find($1)", [p])).map((r) => r.id);
export const row = async (table, id) => { await asOwner(); return (await db.query(`select * from horsegpt.${table} where id = $1`, [id])).rows[0]; };
export const told = async (uid, kind) => { await asOwner(); return Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind like $2 || '%'", [uid, kind])); };
export const flag = async (key, on) => { await asOwner(); await db.query("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]); };
export const tick = async () => { await asOwner(); await db.query("select horsegpt.market_minute_run()"); };

export async function save(uid, listing) {
  await enter(uid);
  await db.query("insert into horsegpt.listing_saves (listing_id) values ($1)", [listing]);
  // One test is one transaction, where now() stands still: the save came before whatever happens next.
  await asOwner();
  await db.query("update horsegpt.listing_saves set created_at = now() - interval '1 hour' where listing_id = $1 and user_id = $2", [listing, uid]);
}
export async function staff() {
  const id = await member();
  await asOwner();
  await db.query("insert into horsegpt.admins (user_id) values ($1)", [id]);
  return id;
}
/** A parent and their 15 year old. */
export async function family() {
  const parent = await member();
  await asOwner();
  const teen = await signUp({ is_18_plus: false, birth_date: birthDate(15) });
  await linkParent(parent, teen);
  return { parent, teen };
}
export const shop = (owner, set = {}) => run(owner, "shop_save", { name: "Sample Tack", pickup: true, ships: true, ship_cents: 800, ...set });
/** A live product with one size. Gives back its size id, which is what a basket holds. */
export async function product(owner, shopId, { title = "Sample halter", price_cents = 2500, stock = 5 } = {}) {
  const id = await run(owner, "shop_product_save", shopId, null, { title, status: "live", variants: [{ label: "Horse", price_cents, stock }] });
  await asOwner();
  return { id, size: await val("select id from horsegpt.shop_variants where product_id = $1", [id]) };
}

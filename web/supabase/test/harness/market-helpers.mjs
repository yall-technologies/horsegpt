// Shared by the Marketplace's database tests (20261226210000 to 210400). Made-up people and ads only.
import { as, asOwner, db, mustFail } from "./rls-harness.mjs";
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
/** An ad the way staff leave it when they take it down. */
export async function takeDown(id) {
  await asOwner();
  await db.query("select set_config('horsegpt.allow_hide', 'on', true)");
  await db.query("update horsegpt.listings set status = 'withdrawn', hidden_at = now() where id = $1", [id]);
  await db.query("select set_config('horsegpt.allow_hide', 'off', true)");
}
/** A parent and their 15 year old. */
export async function family() {
  const parent = await member();
  await asOwner();
  const teen = await signUp({ is_18_plus: false, birth_date: birthDate(15) });
  await linkParent(parent, teen);
  return { parent, teen };
}
/** What the parent's page shows for this ad: the mark their yes has to carry. */
export const seenBy = async (parent, listing) => (await call(parent, "select seen from horsegpt.market_parent_waiting() where what = 'ad' and id = $1", [listing]))[0]?.seen ?? null;
export const parentYes = async (parent, listing) => run(parent, "listing_parent_answer", listing, true, await seenBy(parent, listing));
export const shop = (owner, set = {}) => run(owner, "shop_save", { name: "Sample Tack", pickup: true, ships: true, ship_cents: 800, ...set });
/** A live product with one size. Gives back its size id, which is what a basket holds. */
export async function product(owner, shopId, { title = "Sample halter", price_cents = 2500, stock = 5 } = {}) {
  const id = await run(owner, "shop_product_save", shopId, null, { title, status: "live", variants: [{ label: "Horse", price_cents, stock }] });
  await asOwner();
  return { id, size: await val("select id from horsegpt.shop_variants where product_id = $1", [id]) };
}

export const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
export const q = async (sql, args = []) => { await asOwner(); return (await db.query(sql, args)).rows; };
export const one = async (sql, args = []) => (await q(sql, args))[0];
/** The call must be refused. who: a member id, "anon" for signed out. */
export async function no(who, pattern, sql, args = []) {
  if (who === "anon") { await asOwner(); await as("anon", null); } else await enter(who);
  await mustFail(sql, args, pattern);
}
export const fnSql = (fn, args) => `select horsegpt.${fn}(${args.map((_, i) => `$${i + 1}`).join(", ")})`;
export const nope = (who, pattern, fn, ...args) => no(who, pattern, fnSql(fn, args), args);
export const service = async (fn, ...args) => { await asOwner(); await as("service_role", null); return val(fnSql(fn, args), args); };
export const block = (a, b) => q("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [a, b]);
export const offer = (buyer, listing, cents = 400000, note = null, deposit = null) => run(buyer, "market_offer_make", listing, cents, note, deposit);
export const answer = (who, id, what, cents = null) => run(who, "market_offer_answer", id, what, cents, null);
/** A seller, a buyer and a deal at the asking price. */
export async function deal(set = {}) {
  const seller = await member();
  const buyer = await member();
  const listing = await ad(seller, set);
  const id = await run(buyer, "market_buy", listing, null);
  return { seller, buyer, listing, id };
}
export const lines = (...l) => JSON.stringify(l.map(([variant, qty]) => ({ variant, qty })));

/** How many rows every table holds. Left out: the event log, which refuses deletes by design. */
export async function rowCounts() {
  const tables = await q("select format('%I.%I', schemaname, tablename) t from pg_tables where schemaname in ('horsegpt', 'horsegpt_lockbox', 'core', 'auth') and tablename <> 'outbound_events' order by 1");
  const out = {};
  for (const { t } of tables) out[t] = Number((await one(`select count(*) n from ${t}`)).n);
  return out;
}
/** Takes out people and an ad a test had to save for good, with everything that hangs on them. */
export async function wipe(people, listing) {
  await q("delete from horsegpt.dealpapers where owner_id = any ($1::uuid[])", [people]);
  await q("delete from horsegpt.listing_photo_hashes where listing_id = $1 or owner_id = any ($2::uuid[])", [listing, people]);
  await q("delete from horsegpt.tradingpost_orders where listing_uuid = $1", [listing]);
  await q("delete from horsegpt.listings where id = $1", [listing]);
  const links = (await q("select id from horsegpt.invite_links where used_by = any ($1::uuid[]) or created_by = any ($1::uuid[])", [people])).map((r) => r.id);
  await q("delete from auth.users where id = any ($1::uuid[])", [people]);
  await q("delete from horsegpt.invite_links where id = any ($1::uuid[])", [links]);
  await q("delete from horsegpt.inviter_rollups where user_id = any ($1::uuid[])", [people]);
}

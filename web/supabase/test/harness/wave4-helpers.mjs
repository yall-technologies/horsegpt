// Shared seeding helpers for the wave4 database tests (rls_wave4_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as, asOwner } from "./rls-harness.mjs";
import { readPhoto } from "./read-photo.mjs";
import { holdCard } from "./hold-card.mjs";

export function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
export async function one(sql, params = []) {
  return (await db.query(sql, params)).rows[0];
}
export async function rows(sql, params = []) {
  return (await db.query(sql, params)).rows;
}
export async function count(sql, params = []) {
  return Number((await db.query(sql, params)).rows[0].n);
}
export async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
export async function member() {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const id = randomUUID();
  const meta = { invite_code: await makeInvite(email), first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  // Sellers in these tests have a confirmed cell, which a high-price ad needs.
  await db.query(`update auth.users set phone = $2, phone_confirmed_at = now() where id = $1`, [id, `1801${String(Math.floor(Math.random() * 9_000_000) + 1_000_000)}`]);
  return id;
}
// The label a member gets in the market: "Member " + the first 6 characters of their public handle (never the member number).
export async function memberNo(uid) {
  await asOwner();
  return (await one(`select upper(left(public_handle, 6)) h from horsegpt.accounts where user_id = $1`, [uid])).h;
}
// An ad as the seller. Active ads need a photo in the seller's own folder.
export async function ad(seller, extra = {}) {
  const f = { kind: "horse_sale", status: "active", title: "Sorrel mare", price_cents: 1500000, ...extra };
  const photos = f.photos ?? (f.status === "active" ? [{ path: `${seller}/${randomUUID()}.jpg`, alt: "side view" }] : []);
  await asOwner();
  for (const p of photos) await readPhoto(db, p.path);
  await as("authenticated", seller);
  const r = await one(
    `insert into horsegpt.listings (kind, status, title, price_cents, profile_id, breed, photos)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [f.kind, f.status, f.title, f.price_cents, f.profile_id ?? null, f.breed ?? "Quarter Horse", JSON.stringify(photos)]);
  return r.id;
}
// A live sale with one lot, as the host (who is also the seller of the ad).
export async function lot(host, { endsIn = "2 hours", opening = 100000, increment = 10000, reserve = null } = {}) {
  const listing = await ad(host, { title: "Lot horse", price_cents: null });
  await as("authenticated", host);
  const a = (await one(
    `insert into horsegpt.auctions (title, starts_at, ends_at, status)
     values ('Fall online sale', now() - interval '1 hour', now() + interval '1 day', 'live') returning id`)).id;
  const l = (await one(
    `insert into horsegpt.auction_lots (auction_id, listing_id, lot_no, opening_cents, increment_cents, ends_at)
     values ($1, $2, 1, $3, $4, now() + $5::interval) returning id`, [a, listing, opening, increment, endsIn])).id;
  if (reserve !== null) await db.query(`select horsegpt.auction_lot_set_reserve($1, $2)`, [l, reserve]);
  return { auction: a, lot: l, listing };
}
export async function bid(uid, lotId, amount, max = null) {
  await asOwner();
  await holdCard(db, uid, lotId);
  await as("authenticated", uid);
  return one(`select * from horsegpt.place_bid($1, $2, $3)`, [lotId, amount, max]);
}
export async function setPrices(v) {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = $1::jsonb where key = 'featured_ad_prices'`, [JSON.stringify(v)]);
}
// ---------------------------------------------------------------------------
// stallions and breedings
// ---------------------------------------------------------------------------
export async function stallion(owner, accepting = true) {
  await as("authenticated", owner);
  const id = (await one(`insert into horsegpt.animals (name, sex, visibility) values ($1, 'stallion', 'members') returning id`,
    [`STUD ${randomUUID().slice(0, 6)}`])).id;
  await db.query(`insert into horsegpt.stallion_details (animal_id, fee_cents, methods, booking_contact, accepting_bookings, station_name)
    values ($1, 250000, '{fresh_cooled,frozen}', 'Call Jane 555-0100 jane@example.test', $2, 'Valley Station')`, [id, accepting]);
  return id;
}

// What the seller sign-up tests share: a made-up Stripe, sellers in each state, and parents who come and go.
import assert from "node:assert/strict";
import { evt } from "./billing_admin-helpers.mjs";
import { linkParent } from "./profiles_social-helpers.mjs";
import { asOwner, db } from "./rls-harness.mjs";
import { family, flag, member, one, q } from "./market-helpers.mjs";
import { openSignUp, sellerNotice, stripeHas } from "./stripe-doors.mjs";

export const LINK = "https://connect.stripe.test/setup/one";
let n = 0;
export const newId = () => `acct_madeup${String((n += 1)).padStart(8, "0")}`;
export const CLEARED = { charges_enabled: true, payouts_enabled: true, details_submitted: true, capabilities: { card_payments: "active", transfers: "active" }, requirements: { currently_due: [], past_due: [], disabled_reason: null } };
export const rowFor = (uid) => one("select * from horsegpt.pay_accounts where owner_id = $1 and kind = 'seller'", [uid]);
export const cleared = async (uid) => (await one("select horsegpt.seller_cleared($1) c", [uid])).c;

/** A made-up Stripe that opens accounts and links, and remembers what it was sent. The same key gives the same account back. */
export function madeUpStripe() {
  const sent = { accounts: [], links: [] }, byKey = new Map();
  stripeHas("/accounts", (p, key) => {
    sent.accounts.push(p);
    if (!byKey.has(key)) { const id = newId(); byKey.set(key, id); says(id, { metadata: p.metadata }); }
    return { id: byKey.get(key) };
  });
  stripeHas("/account_links", (p) => { sent.links.push(p); return { url: LINK }; });
  return sent;
}
const notes = new Map();
/** What Stripe answers about an account from now on. The note on it stays, as at Stripe. */
export function says(id, about) {
  if (about.metadata) notes.set(id, about.metadata);
  stripeHas(`/accounts/${id}`, { id, metadata: notes.get(id), ...about });
}
export const changed = (id) => sellerNotice(evt("account.updated", { id }), id);
/** The owner's two answers, and the parts a later file builds, so the switch can go on. Tests only: undone with the rest of the check. */
export async function answered({ costs = "horsegpt", wait = "none" } = {}) {
  await q("create or replace function horsegpt.seller_parts_missing() returns text[] language sql immutable set search_path = '' as $$ select '{}'::text[] $$");
  await q("update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'seller_costs_paid_by'", [costs]);
  await q("update horsegpt.system_settings set value = to_jsonb($1::text) where key = 'seller_creator_wait'", [wait]);
}
export async function on(answers) { await answered(answers); await flag("seller_signup", true); return madeUpStripe(); }
/** Refused even for the owner of the database. */
export async function refusedForAll(pattern, sql, args) {
  await asOwner();
  await db.query("savepoint owner");
  await assert.rejects(db.query(sql, args), pattern);
  await db.query("rollback to savepoint owner");
}
const linkOf = "(select link_id from horsegpt_lockbox.links where user_id = $%)";
/** Ends one parent's link to a child. */
export const unlink = (teen, parent) => q(`update horsegpt_lockbox.guardian_links set ended_at = now() where minor_link = ${linkOf.replace("%", 1)} and guardian_link = ${linkOf.replace("%", 2)}`, [teen, parent]);
/** One more parent for a child. */
export async function anotherParent(teen) { const uid = await member(); await asOwner(); await linkParent(uid, teen); return uid; }
/** Stripe clears the account a seller has now. */
export async function stripeClears(uid) {
  const { stripe_account_id: id } = await rowFor(uid);
  says(id, CLEARED);
  assert.equal((await changed(id)).status, 200);
  return id;
}
/** A teen whose first parent signed up and was cleared. */
export async function teenCleared() {
  const f = await family();
  await openSignUp(f.parent, { child: f.teen });
  const id = await stripeClears(f.teen);
  assert.equal(await cleared(f.teen), true);
  return { ...f, id };
}
/** The seller's 18th birthday was yesterday. The old age group stays, as it does until the nightly job. */
export async function turns18(uid) {
  await q("set local session_replication_role = replica");
  await q("update horsegpt.accounts set adult_on = current_date - 1 where user_id = $1", [uid]);
  await q("set local session_replication_role = origin");
}
/** A seller Stripe has cleared. */
export async function clearedSeller() {
  const uid = await member();
  await openSignUp(uid);
  const { stripe_account_id: id } = await rowFor(uid);
  says(id, CLEARED);
  assert.equal((await changed(id)).status, 200);
  return { uid, id };
}

// Shared seeding helpers for the horses_results database tests (rls_horses_results_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as, asOwner } from "./rls-harness.mjs";

export const q = async (sql, params = []) => (await db.query(sql, params)).rows;
export const one = async (sql, params = []) => (await db.query(sql, params)).rows[0];
export const n = async (sql, params = []) => Number((await db.query(sql, params)).rows[0].n);
export function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
export async function makeInvite(email) {
  const r = await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
// All setup helpers run as the table owner and return to the owner role.
export async function member() {
  await asOwner();
  const email = `${randomUUID()}@example.test`;
  const id = randomUUID();
  const meta = { invite_code: await makeInvite(email), first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
export async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}
export async function producer() {
  const id = await member();
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Test Barrel Co', 'approved')`, [id]);
  return id;
}
export async function horse(owner, opts = {}) {
  await as("authenticated", owner);
  const r = await one(
    `insert into horsegpt.animals (name, visibility, sex) values ($1, $2, $3) returning id`,
    [opts.name || "Dash " + randomUUID().slice(0, 6), opts.visibility || "members", opts.sex || null]);
  await asOwner();
  return r.id;
}
export async function riderPage(owner, opts = {}) {
  await as("authenticated", owner);
  const slug = opts.minor ? `rider-${randomUUID().replace(/-/g, "").slice(0, 10)}` : `rider-page-${randomUUID().slice(0, 8)}`;
  const r = await one(
    `insert into horsegpt.profiles (kind, slug, name, is_minor, visibility) values ('rider', $1, $2, $3, $4) returning id`,
    [slug, opts.minor ? "J. D." : opts.name || "Pat Rider", !!opts.minor, opts.visibility || "members"]);
  await asOwner();
  return r.id;
}
// An event owned by a producer, published, with one open class.
export async function event(owner, opts = {}) {
  await as("authenticated", owner);
  const e = await one(
    `insert into horsegpt.events (name, slug, starts_on, status, kind, state, lat, lng, entries_close_at)
     values ($1, $2, $3, $4, 'jackpot', 'TX', 32.7, -97.3, $5) returning id`,
    [opts.name || "Winter Jackpot", `ev-${randomUUID().slice(0, 8)}`, opts.starts_on || "2027-01-09", opts.status || "published",
     opts.close || null]);
  const c = await one(
    `insert into horsegpt.classes (event_id, name, discipline, kind, division_count, entry_fee_cents, office_fee_cents,
       show_on_horsegpt, let_ai_use, max_horses_per_rider)
     values ($1, 'Open 4D', 'barrels', '4d', 4, 10000, 2000, $2, $3, $4) returning id`,
    [e.id, opts.show !== false, opts.ai !== false, opts.maxHorses || null]);
  await asOwner();
  return { event: e.id, cls: c.id };
}
export async function enter(uid, ev, extra = {}) {
  await as("authenticated", uid);
  const r = await one(
    `insert into horsegpt.entries (event_id, class_id, animal_id, rider_profile_id, rider_name, horse_name)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [ev.event, ev.cls, extra.animal || null, extra.rider || null, extra.riderName || "Rider " + uid.slice(0, 4), extra.horseName || "Horse"]);
  await asOwner();
  return r.id;
}
// app_runs left this list in StatBook (Dec 19): visitors read Public runs only (rls_results_1.mjs proves which rows).
export const NEW_TABLES = ["horse_links", "animal_ties", "animal_transfers", "animal_photos", "animal_parentage", "pedigree_notes",
  "horse_revisions", "data_fixes", "stallion_details", "breedings", "planned_crosses", "bloodline_watches", "programs",
  "program_deadlines", "program_enrollments", "data_sources", "suppressions", "sale_results", "sale_notes",
  "producer_applications", "events", "event_staff", "classes", "class_divisions", "event_extras", "entries", "entry_extras",
  "stall_bookings", "event_schedule", "event_updates", "event_sponsors", "volunteer_shifts", "event_rsvps", "event_sanctions",
  "office_ledger", "result_column_maps", "result_uploads", "result_upload_rows", "results", "result_payouts", "standings",
  "rider_claims", "watches", "show_day_plans", "share_links"];

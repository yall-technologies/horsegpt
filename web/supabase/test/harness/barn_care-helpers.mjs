// Shared seeding helpers for the barn_care database tests (rls_barn_care_*.mjs).
import { randomUUID } from "node:crypto";
import { db, as } from "./rls-harness.mjs";

export async function asOwner() {
  await db.query("reset role");
}
export async function makeInvite(email) {
  const r = await db.query(
    `insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  return r.rows[0].code;
}
export async function signUp(code, email, extra = {}) {
  const id = randomUUID();
  const meta = { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "TX", is_18_plus: true, ...extra };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return id;
}
export async function member() {
  const email = `${randomUUID()}@example.test`;
  return { id: await signUp(await makeInvite(email), email), email };
}
export const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
export const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
export const cnt = async (sql, p = []) => Number((await db.query(sql, p)).rows[0].n);
export function eq(got, want, msg) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}
export function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}
// Invite `who` (by email) as `inviter`, then accept as `who`.
export async function join(inviter, who, o) {
  await as("authenticated", inviter.id);
  const inv = await one(
    `select * from horsegpt.care_invite_create(p_email => $1, p_role => $2, p_barn => $3, p_animal => $4,
       p_can_see_health => $5, p_can_see_money => $6, p_can_edit => $7, p_all_horses => $8, p_horse_ids => $9::uuid[])`,
    [who.email, o.role, o.barn ?? null, o.animal ?? null, o.health ?? true, o.money ?? false, o.edit ?? false, o.all ?? true, o.horses ?? []]);
  await as("authenticated", who.id);
  await db.query(`select horsegpt.care_invite_accept($1)`, [inv.code]);
  return inv;
}
// A barn (Cedar Draw, private) owned by O with horse Dash (private). M manager, S staff (edit), N staff without the
// health switch, C client with own horse Rio at the barn, V vet invited to Dash only, X a stranger, AD an admin.
export async function world() {
  await asOwner();
  await db.query("update horsegpt.feature_flags set enabled = true where key = 'app_barn_manager'");
  const [O, M, S, N, C, V, X, AD] = [await member(), await member(), await member(), await member(), await member(),
    await member(), await member(), await member()];
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [AD.id]);
  await as("authenticated", O.id);
  const barn = (await one(`insert into horsegpt.profiles (kind, slug, name, visibility) values ('farm', $1, 'Cedar Draw', 'private') returning id`,
    ["cedar-" + randomUUID().slice(0, 8)])).id;
  const dash = (await one(`insert into horsegpt.animals (name, barn_name, farm_id, visibility, sex) values ('SAMPLE BRISK ARROW', 'Dash', $1, 'private', 'gelding') returning id`, [barn])).id;
  await join(O, M, { role: "manager", barn, edit: true });
  await join(O, S, { role: "staff", barn, edit: true });
  await join(O, N, { role: "staff", barn, edit: true, health: false });
  await join(O, C, { role: "client", barn });
  await as("authenticated", C.id);
  const rio = (await one(`insert into horsegpt.animals (name, barn_name, visibility) values ('RIO GRANDE JET', 'Rio', 'private') returning id`)).id;
  await db.query(`insert into horsegpt.barn_horses (barn_id, animal_id, client_user_id, billpayer_user_id) values ($1, $2, $3, $3)`, [barn, rio, C.id]);
  await join(O, V, { role: "vet", animal: dash, health: true, edit: true });
  return { O, M, S, N, C, V, X, AD, barn, dash, rio };
}
export const ALL_TABLES = ["management_areas", "care_record_kinds", "area_helpers", "helper_rules", "barn_members", "care_invites",
  "barn_horses", "horse_shares", "providers", "provider_horses", "care_records", "barn_places", "place_assignments",
  "turnout_groups", "medication_plans", "feed_plans", "feed_items", "feed_ticks", "inventory_items", "equipment", "trips",
  "checklists", "checklist_ticks", "time_entries", "training_logs", "video_comments", "booking_slots", "bookings",
  "expenses", "expense_splits", "board_plans", "client_invoices", "invoice_lines", "client_contracts", "sales_leads",
  "barn_messages", "haul_posts", "outbreak_alerts", "calendar_events", "calendar_occurrences", "event_reminders",
  "care_notifications", "care_notification_prefs", "calendar_feeds", "care_helper_asks"];

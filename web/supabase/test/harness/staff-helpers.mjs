// Shared pieces for the Admin and Support access tests (rls_staff_*.mjs).
import { as, db } from "./rls-harness.mjs";
export { admin, member, one } from "./billing_admin-helpers.mjs";
export const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
export function expect(cond, msg) { if (!cond) throw new Error(msg); }
/** The timed job's key, the way the live door hands it over: with its role in the claims. */
export async function asService() {
  await as("service_role", null);
  await db.query(`select set_config('request.jwt.claims', '{"role":"service_role"}', true)`);
}
/** Makes a member under 18; the account guard is set aside, as the sign-up steps do. */
export async function makeMinor(id) {
  await db.query("reset role"); await db.query("set local session_replication_role = replica");
  await db.query(`update horsegpt.accounts set is_18_plus = false, adult_on = current_date + 900 where user_id = $1`, [id]);
  await db.query("set local session_replication_role = origin");
}
/** An AI instruction as it is now with some words after it, so every {{place}} the app fills in is still there. */
export async function promptWith(key, words) {
  await db.query("reset role");
  return `${(await rows(`select body from horsegpt.prompts where key = $1 and active`, [key]))[0].body} ${words}`;
}
export const WHY = "Trying it in a test, on purpose";
/** Every function the change files open to signed-in people whose name says it is for staff. */
export const staffFunctions = () => rows(`select p.oid::regprocedure::text sig, p.proname name, (select string_agg('null::' || format_type(t, null), ', ' order by n) from unnest(p.proargtypes::oid[]) with ordinality a(t, n)) args
  from pg_proc p where p.pronamespace = 'horsegpt'::regnamespace and p.proname = any ($1)`, [[
  "admin_rules", "admin_rule_set", "admin_rule_history", "admin_rule_put_back", "admin_rules_since", "admin_rules_back_to", "admin_rule_plan", "admin_rule_decide", "admin_rule_plans",
  "admin_switch_audience", "admin_switch_audiences", "admin_desk", "admin_desk_set", "admin_sort_rules", "admin_sort_rule_save", "admin_reply_save", "admin_desk_numbers",
  "admin_suggestion_answer", "admin_help_save", "admin_staff_save", "admin_staff_remove", "admin_notes", "admin_note_add", "admin_note_remove", "admin_member_look", "admin_looks",
  "admin_second_looks_done", "admin_legal_list", "admin_legal_set", "admin_words", "admin_word_set", "admin_watch_now", "admin_history", "admin_history_export",
  "admin_sources", "admin_source_set", "svc_rule_plans_run", "svc_support_quiet_close"]]);

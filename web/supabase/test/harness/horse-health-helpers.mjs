// Shared by the Horse Health access tests: who is asking, what Admin set, and a record to ask about.
import { as, db } from "./rls-harness.mjs";
import { asOwner, cnt, one } from "./barn_care-helpers.mjs";

export const enter = async (who) => { await asOwner(); await as("authenticated", who.id); };
export const server = async () => { await asOwner(); await as("service_role", null); };
export const setting = async (key, value) => { await asOwner(); await db.query("update horsegpt.system_settings set value = $2::jsonb where key = $1", [key, JSON.stringify(value)]); };
export const flag = async (key, on) => { await asOwner(); await db.query("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]); };
export const add = async (horse, kind, area, extra = {}) => (await one(
  "select horsegpt.care_record_add(p_animal => $1, p_area => $2, p_kind => $3, p_occurred_on => $4, p_details => $5, p_title => $6, p_next_due_on => $7, p_expires_on => $8, p_remind_minutes => '{60}') as r",
  [horse, area, kind, extra.on ?? "2026-10-01", extra.details ?? {}, extra.title ?? kind, extra.due ?? null, extra.expires ?? null])).r;
export const sees = (id) => cnt("select count(*) n from horsegpt.care_records where id = $1", [id]);
export const audience = async (w, group, who) => { await enter(w.O); await db.query("select horsegpt.horse_set_field_audience($1, $2, $3)", [w.dash, group, who]); };
// A change the app itself never makes this way: the checks on it are set aside for one line.
export const force = async (sql, args) => { await asOwner(); await db.query("set local session_replication_role = replica"); await db.query(sql, args); await db.query("set local session_replication_role = origin"); };

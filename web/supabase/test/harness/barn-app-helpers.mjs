// Shared pieces for the barn manager's database tests (rls_barn_app_*.mjs): a barn with a location, areas and one of everything.
import { as, db } from "./rls-harness.mjs";
import { one, world } from "./barn_care-helpers.mjs";

/** Adds one row as a member and gives back its id. */
export async function add(who, table, values) {
  await as("authenticated", who.id);
  const cols = Object.keys(values);
  const r = await one(`insert into horsegpt.${table} (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning id`, Object.values(values));
  return r.id;
}
export async function ranch() {
  await db.query("reset role");
  await db.query("update horsegpt.feature_flags set enabled = true where key = 'app_barn_manager'");
  const w = await world();
  const site = await add(w.O, "barn_sites", { barn_id: w.barn, name: "Home place", lat: 32.2, lng: -98.2 });
  const far = await add(w.O, "barn_sites", { barn_id: w.barn, name: "Second place", kind_key: "second" });
  const stall = await add(w.O, "barn_places", { barn_id: w.barn, kind: "stall", name: "Stall 1", site_id: site });
  const arena = await add(w.O, "barn_places", { barn_id: w.barn, kind: "arena", name: "Arena", site_id: site, bookable: true });
  const field = await add(w.O, "barn_places", { barn_id: w.barn, kind: "other", kind_key: "hay_field", name: "East field", site_id: far });
  return { ...w, site, far, stall, arena, field };
}
export async function chore(who, w, values = {}, details = null) {
  const id = await add(who, "calendar_events", { barn_id: w.barn, area_code: "barn", kind: "chore", title: "Clean stalls", starts_at: "2026-12-26T14:00:00Z", tz: "UTC", visibility: "shared", ...values });
  if (details) await add(who, "chore_details", { barn_id: w.barn, event_id: id, ...details });
  return id;
}
export const AT = "2026-12-26T14:00:00Z";
export const call = async (who, sql, params = []) => { await as("authenticated", who.id); return (await db.query(sql, params)).rows; };
export async function setSwitch(key, on) {
  await db.query("reset role");
  await db.query("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
}

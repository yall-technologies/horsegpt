import "server-only";
import { supabaseService } from "@core/supabase/service";

// Barn settings live in system_settings. They are not in the shared settings list, so this folder reads them.
const NUMBERS = {
  barn_photos_max: { min: 1, max: 30 },
  barn_history_days: { min: 7, max: 3650 },
  barn_checklist_steps_max: { min: 5, max: 200 },
  barn_kiosk_tries: { min: 3, max: 20 },
  barn_kiosk_pause_minutes: { min: 1, max: 120 },
  barn_screen_code_minutes: { min: 5, max: 120 },
  barn_screen_days: { min: 1, max: 730 },
  barn_screen_refresh_seconds: { min: 15, max: 600 },
  barn_screens_waiting_max: { min: 10, max: 5000 },
  barn_screens_per_visitor: { min: 1, max: 100 },
  barn_link_again_days: { min: 1, max: 365 },
  barn_asks_a_day: { min: 1, max: 500 },
  barn_fence_feet: { min: 100, max: 26400 },
  barn_overtime_hours: { min: 1, max: 168 },
  barn_break_hours: { min: 1, max: 24 },
  barn_heat_f: { min: 70, max: 130 },
  barn_cold_f: { min: -40, max: 50 },
  barn_wind_mph: { min: 10, max: 100 },
  barn_rain_percent: { min: 10, max: 100 },
  barn_expiry_days: { min: 1, max: 365 },
  barn_service_days: { min: 1, max: 180 },
  barn_booking_minutes: { min: 15, max: 480 },
  barn_booking_hours_max: { min: 0, max: 24 },
  barn_kid_points: { min: 0, max: 100 },
  barn_rows_max: { min: 100, max: 10000 },
  barn_search_max: { min: 5, max: 100 },
  barn_late_hours: { min: 1, max: 336 },
} as const;

const TEXTS = [
  "barn_area_kinds", "barn_site_kinds", "barn_pin_kinds", "barn_pin_emergency", "barn_role_titles",
  "barn_duty_kinds", "barn_checklist_kinds", "barn_feed_units", "barn_equipment_kinds", "barn_request_kinds",
  "barn_field_jobs", "barn_operation_types",
] as const;

export type BarnNumber = keyof typeof NUMBERS;
export type BarnText = (typeof TEXTS)[number];

export class BarnSettingMissing extends Error {}

async function readKeys(keys: readonly string[]): Promise<Map<string, unknown>> {
  const sb = supabaseService();
  if (!sb) throw new BarnSettingMissing("settings: no server key");
  const { data, error } = await sb.from("system_settings").select("key, value").in("key", [...keys]);
  if (error) throw new BarnSettingMissing(`settings: ${error.message}`);
  return new Map((data ?? []).map((r) => [r.key as string, r.value]));
}

/** Bounds-checked read of Barn number settings. A missing row or a value outside its bounds stops the caller. */
export async function barnNumbers<K extends BarnNumber>(keys: readonly K[]): Promise<Record<K, number>> {
  const values = await readKeys(keys);
  const out = {} as Record<K, number>;
  for (const k of keys) {
    const v = values.get(k);
    const spec = NUMBERS[k];
    if (typeof v !== "number") throw new BarnSettingMissing(`setting ${k} is missing`);
    if (v < spec.min || v > spec.max) throw new BarnSettingMissing(`setting ${k} is outside its bounds`);
    out[k] = v;
  }
  return out;
}

/** One Barn text setting. Empty when Admin cleared it; a missing row stops the caller. */
export async function barnText(key: BarnText): Promise<string> {
  const v = (await readKeys([key])).get(key);
  if (v === null) return "";
  if (typeof v !== "string") throw new BarnSettingMissing(`setting ${key} is missing`);
  return v;
}

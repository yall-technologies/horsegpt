import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { DAYSHEET_SETTING_KEYS, mergeDaysheetRules, type DaysheetRules } from "../config/daysheet-defaults";

/** Live DaySheet rules from system_settings. A missing table, missing row or failed read keeps the typed defaults. */
export async function loadDaysheetRules(): Promise<DaysheetRules> {
  try {
    const sb = supabaseService() ?? (await supabaseServer());
    const { data, error } = await sb.from("system_settings").select("key, value").in("key", DAYSHEET_SETTING_KEYS);
    if (error) return mergeDaysheetRules([]);
    return mergeDaysheetRules((data ?? []) as { key: string; value: unknown }[]);
  } catch {
    return mergeDaysheetRules([]);
  }
}

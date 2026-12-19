import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { SettingRow } from "../domain/setting-row";

const COLS = "key,value,description,owner_only,updated_at,value_kind,min_value,max_value,max_length,nullable,label,category,unit";

/** Every setting with its rule. Only admins can read the table (row security); others get an empty list. */
export async function listSettings(): Promise<{ rows: SettingRow[]; error: string | null }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.schema("horsegpt").from("system_settings").select(COLS).order("key");
  if (error) return { rows: [], error: error.code === "42703" ? "The settings change file isn't applied yet." : "Settings couldn't load." };
  return { rows: (data ?? []) as SettingRow[], error: null };
}

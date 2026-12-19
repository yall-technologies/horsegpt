import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { SwitchRow } from "../domain/switch-row";

/** Every switch with its state. Admins only (row rules); others get an empty list. */
export async function listSwitches(): Promise<{ rows: SwitchRow[]; error: string | null }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.schema("horsegpt").from("feature_flags")
    .select("key, enabled, touches_money, description, changed_at, note").order("key");
  if (error) return { rows: [], error: "Switches couldn't load." };
  return { rows: (data ?? []) as SwitchRow[], error: null };
}

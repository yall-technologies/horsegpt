import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type PartnerKey = { id: string; label: string; enabled: boolean; daily_used: number; created_at: string };

/** Every partner key, never its secret. The database lets only admins read other people's. */
export async function listPartnerKeys() {
  const sb = await supabaseServer();
  return loadRows<PartnerKey>(sb.from("public_api_keys").select("id, label, enabled, daily_used, created_at").order("created_at", { ascending: false }));
}

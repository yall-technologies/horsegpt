import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { HealthRow } from "../domain/health-words";

export type OpenAlert = { id: string; message: string; created_at: string };

// The My Horses health card: every measurement (my_horses_health) and the open My Horses alerts.
export async function myHorsesHealth(): Promise<{ rows: HealthRow[]; alerts: OpenAlert[]; error: boolean }> {
  const sb = await supabaseServer();
  const [h, a] = await Promise.all([
    sb.rpc("my_horses_health"),
    sb.from("admin_alerts").select("id,message,created_at").like("period_key", "my_horses.%").is("ack_at", null).order("created_at", { ascending: false }),
  ]);
  return { rows: (h.data ?? []) as HealthRow[], alerts: (a.data ?? []) as OpenAlert[], error: Boolean(h.error) };
}

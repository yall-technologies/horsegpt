import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const SHOWN = 50;
export type AlertRow = { id: string; kind: string; message: string; created_at: string };

/** Alerts no admin has handled yet, newest first. */
export async function listOpenAlerts() {
  const sb = await supabaseServer();
  return loadRows<AlertRow>(sb.from("admin_alerts").select("id, kind, message, created_at").is("ack_at", null)
    .order("created_at", { ascending: false }).limit(SHOWN));
}

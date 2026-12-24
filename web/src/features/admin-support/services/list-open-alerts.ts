import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type OpenAlert = { id: string; kind: string; message: string; created_at: string };
const MOST = 50;

/** What the app noticed by itself and nobody has marked done, newest first. */
export async function listOpenAlerts(): Promise<Loaded<OpenAlert>> {
  const sb = await supabaseServer();
  return loadRows<OpenAlert>(sb.from("admin_alerts").select("id,kind,message,created_at").is("ack_at", null).order("created_at", { ascending: false }).limit(MOST));
}

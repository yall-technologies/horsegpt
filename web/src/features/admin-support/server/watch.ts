import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type WatchRow = { rule_key: string; label: string; amount: number; threshold: number; enabled: boolean; href: string };
export type AlertRow = { id: string; period_key: string; message: string; created_at: string; ack_at: string | null };
export type ReportRow = { report_day: string; body: unknown; created_at: string };

const OPEN_MAX = 100;
const SEEN_MAX = 30;
const REPORT_DAYS = 90;
const ALERT_COLS = "id,period_key,message,created_at,ack_at";

export async function watchNow() {
  const sb = await supabaseServer();
  return loadRows<WatchRow>(sb.rpc("admin_watch_now"));
}

export async function alertLists() {
  const sb = await supabaseServer();
  const [open, seen] = await Promise.all([
    loadRows<AlertRow>(sb.from("admin_alerts").select(ALERT_COLS).is("ack_at", null).order("created_at", { ascending: false }).limit(OPEN_MAX)),
    loadRows<AlertRow>(sb.from("admin_alerts").select(ALERT_COLS).not("ack_at", "is", null).order("created_at", { ascending: false }).limit(SEEN_MAX)),
  ]);
  return { open, seen };
}

export async function unseenAlerts(): Promise<{ n: number; ok: boolean }> {
  const sb = await supabaseServer();
  const { count, error } = await sb.from("admin_alerts").select("id", { count: "exact", head: true }).is("ack_at", null);
  return { n: count ?? 0, ok: !error };
}

export async function eveningReports() {
  const sb = await supabaseServer();
  return loadRows<ReportRow>(sb.from("evening_reports").select("report_day,body,created_at").order("report_day", { ascending: false }).limit(REPORT_DAYS));
}

import "server-only";
import { supabaseServer, getMe } from "@core/supabase/server";

export type ExportRow = { id: string; display_name: string; follow_state: string };

export async function loadExportRows(): Promise<ExportRow[]> {
  const me = await getMe();
  if (!me) return [];
  const sb = await supabaseServer();
  const { data } = await sb.from("crm_audience_view").select("id, display_name, follow_state").eq("business_id", me.userId);
  return (data ?? []) as ExportRow[];
}

import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { Claim, Correction, ReviewRun, Rows } from "./statbook-read";

// Admin Studio reads (W23, W24, W51): every StatBook setting, switch, list, source and visibility default, and the
// queues waiting on an admin. Row rules let only admins read the queues; writes go through logged functions.
export type Setting = { key: string; value: unknown; label: string | null; min_value: number | null; max_value: number | null; unit: string | null };
export type Switch = { key: string; enabled: boolean; description: string | null };
export type ListRow = { list_key: string; item_key: string; label: string; sort: number; enabled: boolean };
export type DefaultRow = { key: string; label: string; default_audience: string };
export type Source = { results_key: string; name: string; released: boolean; killed: boolean };

async function rows<T>(q: PromiseLike<{ data: unknown; error: unknown }>): Promise<Rows<T>> {
  const { data, error } = await q;
  return { ok: !error, rows: (data ?? []) as T[] };
}

export async function studio(limit: number) {
  const sb = await supabaseServer();
  const [settings, switches, lists, defaults, sources, runs, claims, fixes] = await Promise.all([
    rows<Setting>(sb.from("system_settings").select("key,value,label,min_value,max_value,unit").like("key", "results\\_%").order("key")),
    rows<Switch>(sb.from("feature_flags").select("key,enabled,description").or("key.like.results_%,key.eq.visitors_results,key.eq.app_results_standings,key.like.ai_tool_%").order("key")),
    rows<ListRow>(sb.from("results_lists").select("list_key,item_key,label,sort,enabled").order("list_key").order("sort")),
    rows<DefaultRow>(sb.from("result_audience_defaults").select("key,label,default_audience").order("key")),
    rows<Source>(sb.rpc("results_sources" as never)),
    rows<ReviewRun>(sb.from("app_runs").select("id,event_name,class_name,run_on,time_text,place,rider_name,horse_name,verification,owner_id").eq("verification", "pending").limit(limit)),
    rows<Claim>(sb.from("rider_record_claims").select("id,source,ref,rider_name,status,reason,created_at,member_id").eq("status", "pending").limit(limit)),
    rows<Correction>(sb.from("result_corrections").select("id,source,ref,association,what,status,deadline,created_at").in("status", ["open", "sent"]).limit(limit)),
  ]);
  return { settings, switches, lists, defaults, sources, runs, claims, fixes };
}

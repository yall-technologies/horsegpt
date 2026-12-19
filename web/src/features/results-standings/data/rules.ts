import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";

// StatBook's live rules (W8, W9): every number, switch, list and source switch comes from the database, edited in
// Admin Studio and logged. Code keeps no copy of a value. Read once per request.
export type ListItem = { item_key: string; label: string; extra: Record<string, unknown> | null; sort: number };
export type SourceRow = { results_key: string; name: string; released: boolean; killed: boolean; ai_allowed: boolean;
  updated_at: string; changed_at: string | null; latest_on: string | null; stale: boolean | null; age_minutes: number | null };
export type Rules = {
  setting: (key: string) => number | null;
  on: (key: string) => boolean;
  list: (key: string) => ListItem[];
  sources: SourceRow[];
  sourceLive: (key: string) => boolean;
};

export const resultsRules = cache(async (): Promise<Rules> => {
  const sb = await supabaseServer();
  const [s, w, l, src] = await Promise.all([
    sb.rpc("results_settings" as never), sb.rpc("results_switches" as never),
    sb.from("results_lists").select("list_key,item_key,label,extra,sort").eq("enabled", true).order("sort"),
    sb.rpc("results_sources" as never),
  ]);
  const settings = new Map(((s.data ?? []) as { key: string; value: unknown }[]).map((r) => [r.key, typeof r.value === "number" ? r.value : null]));
  const switches = new Map(((w.data ?? []) as { key: string; enabled: boolean }[]).map((r) => [r.key, r.enabled]));
  const lists = new Map<string, ListItem[]>();
  for (const r of (l.data ?? []) as (ListItem & { list_key: string })[]) lists.set(r.list_key, [...(lists.get(r.list_key) ?? []), r]);
  const sources = (src.data ?? []) as SourceRow[];
  // A switch that can't be read counts as off: nothing new shows until the database answers.
  return {
    setting: (k) => settings.get(k) ?? null,
    on: (k) => switches.get("app_results_standings") !== false && switches.get(k) === true,
    list: (k) => lists.get(k) ?? [],
    sources,
    sourceLive: (k) => { const r = sources.find((x) => x.results_key === k); return !r || (r.released && !r.killed); },
  };
});

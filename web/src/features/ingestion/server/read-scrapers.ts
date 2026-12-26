import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PAGE = 100;

export async function listScrapers() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; label: string; enabled: boolean; last_exit: string }>(
    sb.from("ingest_scrapers").select("id, label, enabled, last_exit").limit(PAGE),
  );
}

/** When each import last did anything, by import id. One that never ran is missing. */
export async function lastRuns() {
  const sb = await supabaseServer();
  const res = await loadRows<{ scraper_id: string; fetched_at: string }>(
    sb.from("ingest_runs").select("scraper_id, fetched_at").order("fetched_at", { ascending: false }).limit(PAGE),
  );
  const last = new Map<string, string>();
  for (const r of res.rows) if (!last.has(r.scraper_id)) last.set(r.scraper_id, r.fetched_at);
  return last;
}

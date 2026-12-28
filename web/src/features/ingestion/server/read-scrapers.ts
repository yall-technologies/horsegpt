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

/** When each import last did anything, by import id: null when it never ran. Null as a whole when that couldn't be read. */
export async function lastRuns(): Promise<Map<string, string | null> | null> {
  const sb = await supabaseServer();
  const res = await loadRows<{ id: string; ingest_runs: { fetched_at: string }[] }>(
    sb.from("ingest_scrapers").select("id, ingest_runs(fetched_at)").order("fetched_at", { referencedTable: "ingest_runs", ascending: false }).limit(1, { referencedTable: "ingest_runs" }).limit(PAGE),
  );
  return res.state === "ok" ? new Map(res.rows.map((r) => [r.id, r.ingest_runs[0]?.fetched_at ?? null])) : null;
}

import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PAGE = 100;

export async function listScrapers() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; label: string; enabled: boolean; last_exit: string; ingest_runs?: { fetched_at: string }[] }>(
    sb.from("ingest_scrapers").select("id, label, enabled, last_exit, ingest_runs(fetched_at)")
      .order("fetched_at", { referencedTable: "ingest_runs", ascending: false }).limit(1, { referencedTable: "ingest_runs" }).limit(PAGE),
  );
}

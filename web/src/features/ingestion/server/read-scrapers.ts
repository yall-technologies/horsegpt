import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import { IMPORTS } from "../config/limits";

export type ImportJob = { id: string; slug: string; label: string; enabled: boolean; rate_per_minute: number; timeout_ms: number; last_exit: string };
export type ImportRun = { id: string; scraper_id: string; source_url: string | null; fetched_at: string; exit_gate: string; status: string };

export async function listScrapers() {
  const sb = await supabaseServer();
  return loadRows<ImportJob>(
    sb.from("ingest_scrapers").select("id, slug, label, enabled, rate_per_minute, timeout_ms, last_exit").order("label").limit(IMPORTS.jobs),
  );
}

/** The newest runs of every import, newest first. */
export async function recentRuns() {
  const sb = await supabaseServer();
  return loadRows<ImportRun>(
    sb.from("ingest_runs").select("id, scraper_id, source_url, fetched_at, exit_gate, status").order("fetched_at", { ascending: false }).limit(IMPORTS.runsRead),
  );
}

/** How many rule-book pages are waiting to be looked at, or null when that could not be read. */
export async function duePages(): Promise<number | null> {
  const sb = await supabaseServer();
  const { count, error } = await sb.from("rulebook_watch_pages").select("url", { count: "exact", head: true })
    .eq("active", true).lte("next_check", new Date().toISOString());
  return error ? null : count ?? 0;
}

import "server-only";
import { loadRows } from "@core/data/safe";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseServer } from "@core/supabase/server";

export type SourceRow = {
  kind: "puller" | "source"; id: string; name: string; running: boolean; minutes_between: number | null; a_minute: number | null;
  shown: boolean | null; ai_reads: boolean | null; last_result: string | null; last_run: string | null; note: string | null;
};

export async function adminSources() {
  const sb = await supabaseServer();
  const [list, allStopped] = await Promise.all([loadRows<SourceRow>(sb.rpc("admin_sources")), readLiveFlag("scraper_kill")]);
  return { ...list, allStopped };
}

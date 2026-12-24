import "server-only";
import { shortCached } from "@core/data/user-cache";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import type { OffSource } from "./serve-records";

const KEEP_MS = 15_000; // a switch must reach every server within a minute
const NO_COLUMN = "42703";
let last: OffSource[] | null = null;

/** The sources an admin switched off. If the list can't be read, the last known list still holds. */
export async function offSources(): Promise<OffSource[]> {
  try {
    last = await shortCached("off-sources", KEEP_MS, async () => {
      const sb = supabaseService() ?? await supabaseServer();
      const { data, error } = await sb.from("data_sources").select("match_hosts, match_labels, match_refs, match_reads").eq("killed", true);
      if (error?.code === NO_COLUMN) return []; // the database change for this isn't live yet
      if (error) throw new Error(error.message);
      return (data ?? []).map((s) => ({ hosts: s.match_hosts ?? [], labels: s.match_labels ?? [], refs: s.match_refs ?? [], reads: s.match_reads ?? [] }));
    });
  } catch (e) {
    if (!last) throw e;
  }
  return last;
}

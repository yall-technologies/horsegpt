import "server-only";
import { rpc } from "@/lib/registry";
import type { supabaseService } from "@core/supabase/service";

// Timed job step (W44): ask the results database for each source's latest event date and event count, then record them;
// a change marks the source updated now. Rider-added runs are counted in this database. Returns the sources that changed.
type Latest = { src: string; latest: string | null; events: number | string };

export async function recordFreshness(svc: NonNullable<ReturnType<typeof supabaseService>>): Promise<number> {
  let changed = 0;
  try {
    const rows = await rpc<Latest[]>("horsegpt_source_latest", {});
    for (const r of rows) {
      const { data } = await svc.rpc("results_source_seen" as never, { p_key: r.src, p_latest: r.latest, p_rows: Number(r.events) } as never);
      if (data === true) changed += 1;
    }
  } catch {
    // The results database didn't answer: nothing is marked updated, so the stale badge and alert stay honest.
  }
  const local = await svc.rpc("results_sources_local_seen" as never);
  return changed + Number(local.data ?? 0);
}

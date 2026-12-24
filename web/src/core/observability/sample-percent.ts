import "server-only";
import { shortCached } from "@core/data/user-cache";
import { supabaseService } from "@core/supabase/service";

const KEEP_MS = 60_000;

/** The Admin setting "Visits measured". Measures nothing when it can't be read. */
export async function samplePercent(): Promise<number> {
  return shortCached("signals:sample", KEEP_MS, async () => {
    const sb = supabaseService();
    if (!sb) return 0;
    const { data } = await sb.from("system_settings").select("value").eq("key", "signals_sample_percent").maybeSingle();
    return Number(data?.value) || 0;
  }).catch(() => 0);
}

import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { PastAlarm } from "../domain/watches-types";
import { PAST_SHOWN } from "../domain/list-sizes";

export async function loadPastAlarms(breedingId: string): Promise<PastAlarm[]> {
  const sb = await supabaseServer();
  return (await loadRows<PastAlarm>(sb.from("foal_alarms").select("id,source,raised_at,ended_at,ended_as,note").eq("breeding_id", breedingId).not("ended_at", "is", null).order("raised_at", { ascending: false }).limit(PAST_SHOWN))).rows;
}

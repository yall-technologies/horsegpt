import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { KeptCoggins } from "../domain/coggins-record";

/** This horse's Coggins records, oldest first. Null when they couldn't be read, so nothing is called missing. */
export async function cogginsRecords(horseId: string, testDate?: string): Promise<KeptCoggins[] | null> {
  const sb = await supabaseServer();
  const all = sb.from("care_records").select("id,occurred_on,details").eq("animal_id", horseId).eq("kind", "coggins").order("created_at");
  const { data, error } = await (testDate ? all.eq("occurred_on", testDate) : all);
  if (error) { console.error("[uploads] Coggins records:", error.message); return null; }
  return (data as { id: string; occurred_on: string; details: { result?: unknown } | null }[])
    .map((r) => ({ id: r.id, date: r.occurred_on, result: typeof r.details?.result === "string" ? r.details.result : null }));
}

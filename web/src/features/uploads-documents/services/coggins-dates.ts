import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** The test dates of this horse's Coggins records. Null when they couldn't be read, so nothing is called missing. */
export async function cogginsDates(horseId: string): Promise<string[] | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("care_records").select("occurred_on").eq("animal_id", horseId).eq("kind", "coggins");
  if (error) { console.error("[uploads] Coggins records:", error.message); return null; }
  return (data as { occurred_on: string }[]).map((r) => r.occurred_on);
}

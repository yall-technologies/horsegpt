import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { CogginsResult } from "../domain/coggins-scan";

/** Writes the result into these records and leaves the rest of each as it is. False when one of them wasn't changed. */
export async function setCogginsResult(ids: readonly string[], result: CogginsResult): Promise<boolean> {
  const sb = await supabaseServer();
  for (const id of ids) {
    const had = await sb.from("care_records").select("details").eq("id", id).maybeSingle();
    if (had.error || !had.data) return false;
    const { data, error } = await sb.from("care_records").update({ details: { ...(had.data.details as object), result } }).eq("id", id).select("id");
    if (error) console.error("[uploads] Coggins result:", error.message);
    if (error || !data.length) return false; // no row back: this member may look but not change
  }
  return true;
}

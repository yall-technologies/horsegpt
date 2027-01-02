import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { readFrom, type CheckRow } from "../domain/vet-calls";

const KINDS = ["measurement", "lameness_check", "digital_pulse"], ROWS = 1000;

/** The vitals, laminitis checks and foot checks saved lately for these horses, newest first. */
export async function checkRows(animalIds: string[], today: string) {
  if (!animalIds.length) return { rows: [] as CheckRow[], failed: false };
  const sb = await supabaseServer();
  const read = await loadRows<CheckRow>(sb.from("care_records").select("id,animal_id,kind,occurred_on,details,created_at").eq("area_code", "health").in("animal_id", animalIds).in("kind", KINDS)
    .gte("occurred_on", readFrom(today)).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(ROWS));
  return { rows: read.rows, failed: read.state !== "ok" };
}

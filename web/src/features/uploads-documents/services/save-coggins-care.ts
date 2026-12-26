import "server-only";
import { addCareRecord } from "@/lib/data/care";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { supabaseServer } from "@core/supabase/server";
import { checkCoggins } from "../domain/coggins-scan";

/** none: not a Coggins. made: its record and reminder are there. missing: it is one, but no record could be made. */
export type CogginsCare = "none" | "made" | "missing";

/** A checked Coggins from the reading queue gets the same dated care record as one from Scan a Coggins, so its reminder is made too. */
export async function saveCogginsCare(uploadId: string, animalId: string): Promise<CogginsCare> {
  const sb = await supabaseServer();
  const [paper, facts] = await Promise.all([
    sb.from("uploads").select("kind_detected,file_path").eq("id", uploadId).maybeSingle(),
    sb.from("facts").select("field,value").eq("upload_id", uploadId).eq("subject_kind", "animal").eq("subject_id", animalId).like("field", "care.%"),
  ]);
  if (paper.error || facts.error) { console.error("[uploads] Coggins record:", (paper.error ?? facts.error)?.message); return "missing"; }
  if (paper.data?.kind_detected !== "coggins") return "none";
  const line = new Map((facts.data as { field: string; value: string }[]).map((f) => [f.field, f.value]));
  const of = (field: string) => line.get(field)?.trim() ?? "";
  const c = checkCoggins({ testDate: of("care.test_date"), expiresOn: of("care.expires_on"), result: of("care.result") }, todayIn(await getTz()));
  if (!c.ok) return "missing";
  const had = await sb.from("care_records").select("id").eq("animal_id", animalId).eq("kind", "coggins").eq("occurred_on", c.testDate).limit(1);
  if (had.error) { console.error("[uploads] Coggins record:", had.error.message); return "missing"; }
  if (had.data.length) return "made";
  const details = Object.fromEntries(Object.entries({
    from: "paper_queue", expires_on: c.expiresOn, result: c.result, lab: of("care.lab"), accession_no: of("care.accession_no"),
    givenBy: of("care.vet_name"), file_path: paper.data.file_path as string | null,
  }).filter(([, v]) => v));
  const saved = await addCareRecord({ animalId, area: "travel", kind: "coggins", title: "Coggins test", date: c.testDate, details, nextDueOn: c.expiresOn });
  if (!saved.ok) return "missing";
  // The record keeps the paper's own good-until date, so trips and the show gate read the same one.
  const { error } = await sb.from("care_records").update({ expires_on: c.expiresOn }).eq("id", saved.id);
  if (error) console.error("[uploads] Coggins good until:", error.message);
  return "made";
}

import "server-only";
import { addCareRecord } from "@/lib/data/care";
import { supabaseServer } from "@core/supabase/server";
import { recordToFill } from "../domain/coggins-record";
import { cogginsPaper } from "./coggins-paper";
import { cogginsRecords } from "./coggins-records";
import { setCogginsResult } from "./set-coggins-result";

/** none: not a Coggins. made: its record and reminder are there. missing: it is one, but no record could be made. */
export type CogginsCare = "none" | "made" | "missing";

/** A checked Coggins from the reading queue gets the same dated care record as one from Scan a Coggins, so its reminder is made too. */
export async function saveCogginsCare(uploadId: string, animalId: string): Promise<CogginsCare> {
  const paper = await cogginsPaper(uploadId, animalId);
  if (paper === "none") return "none";
  if (!paper?.checked.ok) return "missing";
  const c = paper.checked;
  const kept = await cogginsRecords(animalId, c.testDate);
  if (!kept) return "missing";
  if (kept.length) {
    // The day has its record. A result it lacks is filled in; another result is left for the member to settle on the horse page.
    const id = recordToFill(kept, c.result);
    if (id && !(await setCogginsResult([id], c.result))) console.error("[uploads] Coggins result: not filled in");
    return "made";
  }
  const details = Object.fromEntries(Object.entries({
    from: "paper_queue", expires_on: c.expiresOn, result: c.result, lab: paper.of("care.lab"), accession_no: paper.of("care.accession_no"),
    givenBy: paper.of("care.vet_name"), file_path: paper.filePath,
  }).filter(([, v]) => v));
  const saved = await addCareRecord({ animalId, area: "travel", kind: "coggins", title: "Coggins test", date: c.testDate, details, nextDueOn: c.expiresOn });
  if (!saved.ok) return "missing";
  // The record keeps the paper's own good-until date, so trips and the show gate read the same one.
  const { error } = await (await supabaseServer()).from("care_records").update({ expires_on: c.expiresOn }).eq("id", saved.id);
  if (error) console.error("[uploads] Coggins good until:", error.message);
  return "made";
}

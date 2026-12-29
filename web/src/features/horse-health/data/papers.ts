import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { cogginsAnswer } from "@features/uploads-documents";
import { cogginsEndDate } from "@/lib/vaccines";
import { newestPapers, type HealthPaper } from "../domain/papers";
import { recordPaths } from "../domain/record-paths";

type Raw = { id: string; animal_id: string; kind: string; occurred_on: string; expires_on: string | null; next_due_on: string | null; details: Record<string, unknown> | null; file_paths: string[] | null };
const KINDS = ["coggins", "health_certificate", "equine_passport"], ROWS = 1000;
const text = (v: unknown) => (typeof v === "string" && v ? v : null);
const toPaper = (r: Raw): HealthPaper => ({
  id: r.id, animalId: r.animal_id, kind: r.kind === "equine_passport" ? "passport" : (r.kind as "coggins" | "health_certificate"), date: r.occurred_on,
  expiresOn: r.kind === "coggins" ? cogginsEndDate(r.expires_on, r.next_due_on) : r.expires_on,
  ...(r.kind === "coggins" ? { answer: cogginsAnswer(r.details?.result) } : {}),
  result: text(r.details?.result), lab: text(r.details?.lab), number: text(r.details?.accession_no), filePaths: recordPaths(r.file_paths, r.details),
});

/** The newest Coggins, health certificate and passport for each of these horses. */
export async function papersFor(animalIds: string[]) {
  if (!animalIds.length) return { byHorse: newestPapers([]), failed: false };
  const sb = await supabaseServer();
  const read = await loadRows<Raw>(sb.from("care_records").select("id,animal_id,kind,occurred_on,expires_on,next_due_on,details,file_paths").in("animal_id", animalIds).in("kind", KINDS)
    .order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(ROWS));
  return { byHorse: newestPapers(read.rows.map(toPaper)), failed: read.state === "error" };
}

import "server-only";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import { KEPT_FILTER, isKept, isUnsure, type PaperFile, type PaperLine } from "../domain/paper-lines";
import { NO_HORSE_NEEDED } from "../domain/paper-records";
import { type Result, fail, ok } from "../domain/uploads-data-shared";

/** The lines read from one upload's files that still wait for the member's check, file by file. */
export async function paperLines(uploadId: string): Promise<Result<PaperFile[]>> {
  const sb = await supabaseServer();
  const files = await sb.from("uploads").select("id,file_name,kind_detected,kind_hint").or(`batch_id.eq.${uploadId},id.eq.${uploadId}`).eq("status", "needs_review").order("created_at");
  if (files.error) return fail(files.error, "The lines read from your papers");
  const rows = (files.data ?? []) as { id: string; file_name: string | null; kind_detected: string | null; kind_hint: string | null }[];
  if (!rows.length) return ok([]);
  const [lines, { paper_line_sure_percent: sure }] = await Promise.all([sb.from("upload_fields").select("id,upload_id,grp,field,label,value,confidence,quote")
    .in("upload_id", rows.map((r) => r.id)).eq("decision", "pending").or(KEPT_FILTER).order("seq"), liveNumbers(["paper_line_sure_percent"])]);
  if (lines.error) return fail(lines.error, "The lines read from your papers");
  const read = (lines.data ?? []) as (Omit<PaperLine, "unsure"> & { confidence: number | null })[];
  const all = read.map(({ confidence, ...l }): PaperLine => ({ ...l, unsure: isUnsure(confidence, sure) }));
  return ok(rows.map((r) => {
    const kind = r.kind_detected ?? r.kind_hint ?? "unknown";
    return { uploadId: r.id, name: r.file_name ?? "File", kind, needsHorse: !NO_HORSE_NEEDED.has(kind), lines: all.filter((l) => l.upload_id === r.id && isKept(kind, l.field)) };
  }).filter((f) => f.lines.length));
}

import "server-only";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { checkCoggins, type CheckedCoggins } from "../domain/coggins-scan";
import { cogginsLinesFor } from "./coggins-lines-for";

type Paper = { filePath: string | null; of: (field: string) => string; checked: CheckedCoggins };

/** The checked lines of one Coggins paper on one horse. "none": not a Coggins. Null: it couldn't be read. */
export async function cogginsPaper(uploadId: string, animalId: string): Promise<Paper | "none" | null> {
  const sb = await supabaseServer();
  const [paper, facts] = await Promise.all([
    sb.from("uploads").select("kind_detected,file_path").eq("id", uploadId).maybeSingle(),
    sb.from("facts").select("field,value").eq("upload_id", uploadId).eq("subject_kind", "animal").eq("subject_id", animalId).like("field", "care.%"),
  ]);
  if (paper.error || facts.error) { console.error("[uploads] Coggins paper:", (paper.error ?? facts.error)?.message); return null; }
  if (paper.data?.kind_detected !== "coggins") return "none";
  const line = new Map((facts.data as { field: string; value: string }[]).map((f) => [f.field, f.value]));
  const path = typeof paper.data.file_path === "string" ? paper.data.file_path : "";
  if (!line.size && path) {
    const svc = supabaseService();
    const again = svc ? await cogginsLinesFor(svc, path, "") : null;
    for (const f of again ?? []) if (f.value) line.set(f.field, f.value);
  }
  const of = (field: string) => line.get(field)?.trim() ?? "";
  const checked = checkCoggins({ testDate: of("care.test_date"), expiresOn: of("care.expires_on"), result: of("care.result") }, todayIn(await getTz()));
  return { filePath: paper.data.file_path as string | null, of, checked };
}
